import csv
import io
import json
import time
import urllib.request
from datetime import datetime, timedelta, timezone

import boto3
import pandas as pd
import yfinance as yf

BUCKET = "stockterrain-datalake-2101b815"
TICKERS_KEY = "config/tickers.csv"
BINANCE_URL = "https://data-api.binance.vision/api/v3/klines"


def load_tickers():
    """Ticker list from S3: ticker, name, asset_class, source, source_symbol."""
    body = boto3.client('s3').get_object(Bucket=BUCKET, Key=TICKERS_KEY)['Body'].read()
    return list(csv.DictReader(io.StringIO(body.decode('utf-8'))))


def binance_close(symbol, day, retries=3):
    """Daily close (UTC day) for a Binance symbol, or None."""
    start = int(datetime(day.year, day.month, day.day, tzinfo=timezone.utc).timestamp() * 1000)
    url = f"{BINANCE_URL}?symbol={symbol}&interval=1d&startTime={start}&limit=1"
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(url, timeout=10) as r:
                rows = json.load(r)
            if rows and rows[0][0] == start:
                return float(rows[0][4])
            return None
        except Exception as e:
            print(f"Binance {symbol} attempt {attempt + 1} failed: {e}")
            time.sleep(2 ** attempt)
    return None


def yfinance_closes(symbols, day):
    """{symbol: close} for the given day from yfinance; missing symbols are left out."""
    if not symbols:
        return {}
    data = yf.download(symbols, start=day - timedelta(days=7), end=day + timedelta(days=1),
                       interval="1d", progress=False)['Close']
    if isinstance(data, pd.Series):
        data = data.to_frame(symbols[0])
    data.index = pd.to_datetime(data.index).normalize()
    row = data.reindex([pd.Timestamp(day)]).iloc[0]
    return {s: float(v) for s, v in row.items() if pd.notna(v)}


def build_rows(day, tickers):
    """One row per ticker: date, ticker, price, source."""
    prices = {}  # ticker -> (price, source)

    for t in tickers:
        if t['source'] == 'binance':
            price = binance_close(t['source_symbol'], day)
            if price is not None:
                prices[t['ticker']] = (price, 'binance')

    # Yahoo tickers, plus any Binance ticker that failed (fallback by its Yahoo symbol)
    yahoo = {}
    for t in tickers:
        if t['ticker'] in prices:
            continue
        if t['source'] == 'binance':
            print(f"Binance missing {t['ticker']}, falling back to yfinance")
            yahoo[t['ticker']] = t['ticker']
        else:
            yahoo[t['source_symbol']] = t['ticker']
    for symbol, price in yfinance_closes(list(yahoo), day).items():
        prices[yahoo[symbol]] = (price, 'yahoo')

    rows = [{"date": day.strftime('%Y-%m-%d'), "ticker": t, "price": p, "source": s}
            for t, (p, s) in sorted(prices.items())]
    return pd.DataFrame(rows, columns=["date", "ticker", "price", "source"])


def upload(day, df):
    filename = f"prices_{day.strftime('%Y-%m-%d')}.csv"
    local_path = f"/tmp/{filename}"
    df.to_csv(local_path, index=False)
    boto3.client('s3').upload_file(local_path, BUCKET, f"prices/{filename}")
    print(f"Uploaded {filename}")


def sync_data(day=None):
    day = day or (datetime.now(timezone.utc) - timedelta(days=1)).date()
    df = build_rows(day, load_tickers())
    print(df.to_string())
    upload(day, df)


def lambda_handler(event, context):
    try:
        sync_data()
        return {"statusCode": 200, "body": "Success"}
    except Exception as e:
        print(f"Error: {str(e)}")
        return {"statusCode": 500, "body": str(e)}


if __name__ == "__main__":
    # Manual backfill of a single day, e.g. python scraper.py 2026-03-16
    import sys
    sync_data(datetime.strptime(sys.argv[1], "%Y-%m-%d").date())

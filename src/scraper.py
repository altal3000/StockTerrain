import json
import time
import urllib.request
from datetime import datetime, timedelta, timezone

import boto3
import pandas as pd
import yfinance as yf

BUCKET = "stockterrain-datalake-2101b815"

# Stocks, indices, metals -> yfinance
YF_TICKERS = {
    '^GSPC': 'S&P_500', '^NDX': 'Nasdaq_100', '^FTSE': 'FTSE_100',
    'GC=F': 'Gold', 'SI=F': 'Silver', 'HG=F': 'Copper'
}

# Crypto -> Binance (CSV column name -> Binance symbol)
BINANCE_TICKERS = {'BTC-USD': 'BTCUSDT', 'ETH-USD': 'ETHUSDT', 'SOL-USD': 'SOLUSDT'}
BINANCE_URL = "https://data-api.binance.vision/api/v3/klines"

COLUMNS = ['BTC-USD', 'ETH-USD', 'GC=F', 'HG=F', 'SI=F', 'SOL-USD', '^FTSE', '^GSPC', '^NDX']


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


def yfinance_closes(tickers, day):
    """Closes for the given day from yfinance; missing tickers are NaN."""
    data = yf.download(tickers, start=day - timedelta(days=7), end=day + timedelta(days=1),
                       interval="1d", progress=False)['Close']
    if isinstance(data, pd.Series):
        data = data.to_frame(tickers[0])
    data.index = pd.to_datetime(data.index).normalize()
    return data.reindex([pd.Timestamp(day)]).iloc[0]


def build_row(day):
    row = pd.Series(index=COLUMNS, dtype="float64")

    for col, value in yfinance_closes(list(YF_TICKERS), day).items():
        row[col] = value

    missing = []
    for col, symbol in BINANCE_TICKERS.items():
        row[col] = binance_close(symbol, day)
        if row[col] is None or pd.isna(row[col]):
            missing.append(col)

    # Fallback: crypto from yfinance if Binance had nothing
    if missing:
        print(f"Binance missing {missing}, falling back to yfinance")
        for col, value in yfinance_closes(missing, day).items():
            row[col] = value

    df = pd.DataFrame([row], index=pd.Index([pd.Timestamp(day)], name="Date"))
    df.attrs["from_yahoo"] = missing  # crypto that fell back to yfinance
    return df


def to_long(day, df):
    """One row per ticker: date, ticker, price, source."""
    row = df.iloc[0]
    rows = [
        {"date": day.strftime('%Y-%m-%d'), "ticker": t, "price": row[t],
         "source": "binance" if t in BINANCE_TICKERS and t not in df.attrs.get("from_yahoo", []) else "yahoo"}
        for t in COLUMNS if pd.notna(row[t])
    ]
    return pd.DataFrame(rows, columns=["date", "ticker", "price", "source"])


def upload(day, df):
    date_str = day.strftime('%Y-%m-%d')
    filename = f"prices_{date_str}.csv"
    local_path = f"/tmp/{filename}"
    to_long(day, df).to_csv(local_path, index=False)
    boto3.client('s3').upload_file(local_path, BUCKET, f"prices/{filename}")
    print(f"Uploaded {filename}")


def sync_data(day=None):
    day = day or (datetime.now(timezone.utc) - timedelta(days=1)).date()
    df = build_row(day)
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

"""Daily scraper: checks the last few days for every ticker, repairs gaps,
loads full history for new tickers, then signals once that processing can start."""
import csv
import functools
import io
import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

import boto3
import pandas as pd
import yfinance as yf

BUCKET = "stockterrain-datalake-2101b815"
TICKERS_KEY = "config/tickers.csv"
PRICES_PREFIX = "prices/"
MARKER_KEY = "markers/scrape_complete.json"   # one upload per run starts processing
BINANCE_URL = "https://data-api.binance.vision/api/v3/klines"
TREASURY_URL = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
                "daily-treasury-rates.csv/{year}/all?type=daily_treasury_yield_curve&field_tdr_date_value={year}&_format=csv")
BUNDESBANK_URL = "https://api.statistiken.bundesbank.de/rest/data/{series}?format=csv&lang=en&startPeriod={start}&endPeriod={end}"
BOE_URL = ("https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes"
           "&Datefrom={start}&Dateto={end}&SeriesCodes={series}&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N")
MOF_HISTORY_URL = "https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/historical/jgbcme_all.csv"
MOF_CURRENT_URL = "https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/jgbcme.csv"
# Bank of England full nominal curve (all maturities): this month, and the archive for history
BOE_CURVE_LATEST_URL = "https://www.bankofengland.co.uk/-/media/boe/files/statistics/yield-curves/latest-yield-curve-data.zip"
BOE_CURVE_ARCHIVE_URL = "https://www.bankofengland.co.uk/-/media/boe/files/statistics/yield-curves/glcnominalddata.zip"
HTTP_HEADERS = {"User-Agent": "Mozilla/5.0"}   # some official sites refuse requests without one
OFFICIAL_SOURCES = ("treasury", "bundesbank", "boe", "boe_curve", "mof")
DERIVED = "derived"                   # computed in processing (e.g. a yield spread), nothing to fetch
LOOKBACK_DAYS = 10                    # days re-checked on every run
HISTORY_START = date(2023, 2, 27)     # where history starts for new tickers
COLUMNS = ["date", "ticker", "price", "source"]

s3 = boto3.client('s3')


# ---------- S3 ----------

def load_tickers():
    body = s3.get_object(Bucket=BUCKET, Key=TICKERS_KEY)['Body'].read()
    return list(csv.DictReader(io.StringIO(body.decode('utf-8'))))


def price_key(day):
    return f"{PRICES_PREFIX}prices_{day.isoformat()}.csv"


def read_day(day):
    """Stored prices for one day as {ticker: (price, source)}; empty if no file."""
    try:
        body = s3.get_object(Bucket=BUCKET, Key=price_key(day))['Body'].read()
    except s3.exceptions.NoSuchKey:
        return {}
    df = pd.read_csv(io.BytesIO(body))
    return {r.ticker: (float(r.price), r.source) for r in df.itertuples()}


def read_days(days):
    with ThreadPoolExecutor(max_workers=32) as pool:
        return dict(zip(days, pool.map(read_day, days)))


def write_day(day, prices):
    rows = [{"date": day.isoformat(), "ticker": t, "price": p, "source": s}
            for t, (p, s) in sorted(prices.items())]
    body = pd.DataFrame(rows, columns=COLUMNS).to_csv(index=False)
    s3.put_object(Bucket=BUCKET, Key=price_key(day), Body=body.encode('utf-8'))


# ---------- Sources ----------

def binance_closes(symbol, start, end, retries=3):
    """{day: close} from Binance for start..end (UTC days)."""
    out, t = {}, int(datetime(start.year, start.month, start.day, tzinfo=timezone.utc).timestamp() * 1000)
    while True:
        url = f"{BINANCE_URL}?symbol={symbol}&interval=1d&startTime={t}&limit=1000"
        for attempt in range(retries):
            try:
                with urllib.request.urlopen(url, timeout=10) as r:
                    rows = json.load(r)
                break
            except Exception as e:
                print(f"Binance {symbol} attempt {attempt + 1} failed: {e}")
                time.sleep(2 ** attempt)
        else:
            return out
        for k in rows:
            day = datetime.fromtimestamp(k[0] / 1000, tz=timezone.utc).date()
            if day <= end:
                out[day] = float(k[4])
        if len(rows) < 1000 or not rows or day >= end:
            return out
        t = rows[-1][0] + 1


def yahoo_closes(symbols, start, end, retries=3):
    """{symbol: {day: close}} from yfinance for start..end; retries symbols that come back empty."""
    out, todo = {}, list(symbols)
    for attempt in range(retries):
        if not todo:
            break
        try:
            data = yf.download(todo, start=start, end=end + timedelta(days=1),
                               interval="1d", progress=False, auto_adjust=False)['Close']
            if isinstance(data, pd.Series):
                data = data.to_frame(todo[0])
            data.index = pd.to_datetime(data.index).normalize()
            for s in data.columns:
                series = data[s].dropna()
                if len(series):
                    out[s] = {d.date(): float(v) for d, v in series.items() if d.date() <= end}
        except Exception as e:
            print(f"Yahoo attempt {attempt + 1} failed: {e}")
        todo = [s for s in todo if s not in out]
        if todo:
            print(f"Yahoo empty for {todo}, retrying")
            time.sleep(2 ** attempt)
    return out


# ---------- Official yield sources (central banks, treasuries) ----------

def http_bytes(url, retries=3):
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HTTP_HEADERS)
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception as e:
            print(f"Download attempt {attempt + 1} failed for {url[:80]}: {e}")
            time.sleep(2 ** attempt)
    return None


def http_text(url, retries=3):
    data = http_bytes(url, retries)
    return data.decode("utf-8", "replace") if data is not None else None


def to_float(v):
    try:
        return float(v.strip().strip('"'))
    except (ValueError, AttributeError):
        return None   # empty, "-", "." = no value that day


def treasury_closes(column, start, end):
    """US Treasury daily par yield curve, one CSV per year; column e.g. '10 Yr'."""
    out = {}
    for year in range(start.year, end.year + 1):
        text = http_text(TREASURY_URL.format(year=year))
        for row in csv.DictReader(io.StringIO(text or "")):
            day, v = datetime.strptime(row["Date"], "%m/%d/%Y").date(), to_float(row.get(column))
            if start <= day <= end and v is not None:
                out[day] = v
    return out


def bundesbank_closes(series, start, end):
    """Deutsche Bundesbank time series (e.g. German 10-year yield), CSV with date,value lines."""
    text = http_text(BUNDESBANK_URL.format(series=series, start=start, end=end)) or ""
    out = {}
    for line in text.splitlines():
        parts = line.split(",")
        try:
            day = date.fromisoformat(parts[0].strip('"'))
        except ValueError:
            continue   # header lines
        v = to_float(parts[1]) if len(parts) > 1 else None
        if start <= day <= end and v is not None:
            out[day] = v
    return out


def boe_closes(series, start, end):
    """Bank of England statistical database (e.g. UK 10-year gilt yield), lines like '03 Jan 2023,3.71'."""
    fmt = lambda d: d.strftime("%d/%b/%Y")
    text = http_text(BOE_URL.format(series=series, start=fmt(start), end=fmt(end))) or ""
    out = {}
    for line in text.splitlines()[1:]:
        parts = line.split(",")
        try:
            day = datetime.strptime(parts[0].strip(), "%d %b %Y").date()
        except ValueError:
            continue
        v = to_float(parts[1]) if len(parts) > 1 else None
        if start <= day <= end and v is not None:
            out[day] = v
    return out


def mof_closes(column, start, end):
    """Japan Ministry of Finance JGB yields (e.g. '10Y'): full history file plus the current month."""
    month_start = date.today().replace(day=1)
    texts = [http_text(MOF_CURRENT_URL)] + ([http_text(MOF_HISTORY_URL)] if start < month_start else [])
    out = {}
    for text in texts:
        col = None
        for line in (text or "").splitlines():
            parts = line.split(",")
            if parts[0] == "Date":
                col = parts.index(column) if column in parts else None
                continue
            try:
                y, m, d = map(int, parts[0].split("/"))
                day = date(y, m, d)
            except ValueError:
                continue
            v = to_float(parts[col]) if col is not None and col < len(parts) else None
            if start <= day <= end and v is not None:
                out[day] = v
    return out


XLSX_NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
           "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}


def boe_spot_curve(xlsx_bytes, sheet="4. spot curve"):
    """{day: {years: yield}} from a Bank of England yield curve workbook.
    Reads the Excel file directly (it is a zip of XML), so no extra library is needed."""
    z = zipfile.ZipFile(io.BytesIO(xlsx_bytes))
    workbook = ET.fromstring(z.read("xl/workbook.xml"))
    rid = next(s.get(f"{{{XLSX_NS['r']}}}id") for s in workbook.find("m:sheets", XLSX_NS) if s.get("name") == sheet)
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    target = next(r.get("Target") for r in rels if r.get("Id") == rid).lstrip("/")
    maturities, out = None, {}
    for _, row in ET.iterparse(z.open(target if target.startswith("xl/") else "xl/" + target)):
        if row.tag != f"{{{XLSX_NS['m']}}}row":
            continue
        cells = {}
        for c in row.findall("m:c", XLSX_NS):
            v = c.find("m:v", XLSX_NS)
            if v is not None and c.get("t") is None:   # numbers only; text cells are labels
                cells[re.match(r"[A-Z]+", c.get("r")).group()] = float(v.text)
        row.clear()
        if maturities is None:   # header row of maturities: 0.5, 1.0, 1.5 ... years
            if cells.get("B") == 0.5 and cells.get("C") == 1.0:
                maturities = {col: v for col, v in cells.items() if col != "A"}
            continue
        if "A" in cells:         # data row: Excel date, then one yield per maturity
            day = date(1899, 12, 30) + timedelta(days=int(cells["A"]))
            out[day] = {maturities[col]: v for col, v in cells.items() if col in maturities}
    return out


@functools.lru_cache(maxsize=None)
def boe_curves(archive_from_year=None):
    """UK curves from the current-month file, plus archive files from a given year (downloaded once per run)."""
    curves = {}
    urls = [BOE_CURVE_LATEST_URL] + ([BOE_CURVE_ARCHIVE_URL] if archive_from_year else [])
    for url in urls:
        data = http_bytes(url)
        if data is None:
            continue
        z = zipfile.ZipFile(io.BytesIO(data))
        for name in z.namelist():
            # nominal daily files only, e.g. "GLC Nominal daily data_2025 to present.xlsx"
            if "Nominal daily" not in name:
                continue
            years = re.findall(r"(\d{4}|present)", name)
            last_year = 9999 if not years or years[-1] == "present" else int(years[-1])
            if archive_from_year and url == BOE_CURVE_ARCHIVE_URL and last_year < archive_from_year:
                continue
            curves.update(boe_spot_curve(z.read(name)))
    return curves


def boe_curve_closes(years, start, end):
    """UK gilt yield for one maturity in years (e.g. '2', '30') from the Bank of England curve files."""
    month_start = date.today().replace(day=1)
    curves = boe_curves(start.year if start < month_start else None)
    maturity = float(years)
    return {d: c[maturity] for d, c in curves.items() if start <= d <= end and maturity in c}


OFFICIAL_FETCHERS = {"treasury": treasury_closes, "bundesbank": bundesbank_closes,
                     "boe": boe_closes, "boe_curve": boe_curve_closes, "mof": mof_closes}


def fetch(tickers, start, end):
    """{ticker: {day: (price, source)}}; official yields, Binance (Yahoo as fallback), Yahoo."""
    result = {}
    for t in tickers:
        if t['source'] in OFFICIAL_SOURCES:
            closes = OFFICIAL_FETCHERS[t['source']](t['source_symbol'], start, end)
            if closes:
                result[t['ticker']] = {d: (p, t['source']) for d, p in closes.items()}
            else:
                print(f"{t['source']} returned nothing for {t['ticker']}")

    for t in tickers:
        if t['source'] == 'binance':
            closes = binance_closes(t['source_symbol'], start, end)
            if closes:
                result[t['ticker']] = {d: (p, 'binance') for d, p in closes.items()}

    yahoo = {}  # yahoo symbol -> ticker
    for t in tickers:
        if t['ticker'] in result or t['source'] in OFFICIAL_SOURCES:
            continue
        if t['source'] == 'binance':
            print(f"Binance empty for {t['ticker']}, falling back to Yahoo")
            yahoo[t['ticker']] = t['ticker']
        else:
            yahoo[t['source_symbol']] = t['ticker']
    for symbol, closes in yahoo_closes(list(yahoo), start, end).items():
        result[yahoo[symbol]] = {d: (p, 'yahoo') for d, p in closes.items()}
    return result


# ---------- Repair ----------

def same(a, b):
    return abs(a - b) <= 1e-9 * max(abs(a), abs(b), 1)


def merge(stored, fetched, start, end):
    """Days whose content changes: missing prices are filled, revised prices updated."""
    changed = {}
    for day in pd.date_range(start, end).date:
        current = dict(stored.get(day, {}))
        updated = dict(current)
        for ticker, closes in fetched.items():
            if day in closes:
                new_price, src = closes[day]
                old = current.get(ticker)
                if old is None or not same(old[0], new_price):
                    updated[ticker] = (new_price, src)
        if updated and updated != current:
            changed[day] = updated
    return changed


def sync_data(end=None):
    end = end or (datetime.now(timezone.utc) - timedelta(days=1)).date()
    start = end - timedelta(days=LOOKBACK_DAYS - 1)
    tickers = [t for t in load_tickers() if t['source'] != DERIVED]

    recent = read_days(list(pd.date_range(start, end).date))
    seen = {t for prices in recent.values() for t in prices}
    new = [t for t in tickers if t['ticker'] not in seen]
    known = [t for t in tickers if t['ticker'] in seen]

    changed = merge(recent, fetch(known, start, end), start, end)

    if new:
        # New tickers (or ones missing for the whole lookback): load full history
        print(f"Loading history for {[t['ticker'] for t in new]}")
        days = list(pd.date_range(HISTORY_START, end).date)
        stored = read_days(days)
        for day, prices in changed.items():   # keep repairs from above
            stored[day] = prices
        changed.update(merge(stored, fetch(new, HISTORY_START, end), HISTORY_START, end))

    with ThreadPoolExecutor(max_workers=32) as pool:
        list(pool.map(lambda kv: write_day(*kv), changed.items()))
    print(f"Wrote {len(changed)} day(s): {sorted(d.isoformat() for d in changed)[-15:]}")

    missing = [t['ticker'] for t in tickers if t['ticker'] not in recent.get(end, {})
               and t['ticker'] not in changed.get(end, {})]
    if missing:
        print(f"No price for {end} (market closed or still missing): {missing}")

    s3.put_object(Bucket=BUCKET, Key=MARKER_KEY, Body=json.dumps({
        "run_at": datetime.now(timezone.utc).isoformat(),
        "end_date": end.isoformat(),
        "days_written": len(changed),
    }).encode('utf-8'))
    return len(changed)


def lambda_handler(event, context):
    try:
        written = sync_data()
        return {"statusCode": 200, "body": f"Success, {written} day(s) written"}
    except Exception as e:
        print(f"Error: {str(e)}")
        return {"statusCode": 500, "body": str(e)}


if __name__ == "__main__":
    # Manual run, optionally ending on a given day, e.g. python scraper.py 2026-12-03
    import sys
    sync_data(datetime.strptime(sys.argv[1], "%Y-%m-%d").date() if len(sys.argv) > 1 else None)

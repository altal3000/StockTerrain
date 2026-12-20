"""Fetch the results of past calendar events from free official sources.

Reads the events in web/content/events.csv that have already happened (last 60 days) and, for each
one still without a result, asks the official source: central bank statements and data services,
national statistics offices. Results are kept in s3://<bucket>/serving/event_results.json, so each
one is fetched once and stays after it drops out of a source's news feed.

A source that fails or has not published yet is skipped: that event simply has no result until a
later run finds it.

Run locally without AWS:  python export/event_results.py --local web/data/event_results.json
"""

import csv
import io
import json
import os
import re
import sys
import urllib.request
from datetime import date, datetime, timedelta, timezone
from fractions import Fraction
from html import unescape
from pathlib import Path

BUCKET = "stockterrain-datalake-2101b815"
KEY = "serving/event_results.json"
EVENTS = Path(__file__).resolve().parent.parent / "web" / "content" / "events.csv"
LOOKBACK_DAYS = 60
UA = {"User-Agent": "Mozilla/5.0 (StockTerrain event results)"}


# ---------- helpers ----------

def get(url, data=None, headers=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def text_of(html_bytes):
    t = re.sub(r"<[^>]+>", " ", html_bytes.decode("utf-8", "replace"))
    return re.sub(r"\s+", " ", unescape(t))


def rss_items(xml_bytes):
    """(title, link, date) of each item in an RSS feed."""
    s = xml_bytes.decode("utf-8", "replace")
    out = []
    for item in re.findall(r"<item[^>]*>(.*?)</item>", s, re.S):
        def tag(name):
            m = re.search(rf"<{name}>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</{name}>", item, re.S)
            return unescape(m.group(1).strip()) if m else ""
        when = tag("pubDate") or tag("dc:date")
        m = re.search(r"(\d{1,2}) (\w{3}) (\d{4})", when)  # "Wed, 9 Dec 2026 19:00:00 GMT"
        if m:
            d = datetime.strptime(" ".join(m.groups()), "%d %b %Y").date()
        else:
            d = date.fromisoformat(when[:10]) if re.match(r"\d{4}-\d\d-\d\d", when) else None
        out.append((tag("title"), tag("link"), d))
    return out


def prev_month(d):
    """The month a release on date d reports: the month before (YYYY, M)."""
    first = d.replace(day=1) - timedelta(days=1)
    return first.year, first.month


def prev_quarter(d):
    q = (d.month - 1) // 3  # quarters before d's quarter in its year
    return (d.year, q) if q else (d.year - 1, 4)


def pct(v, signed=False):
    return f"{v:+.1f}%" if signed else f"{v:.1f}%"


def rate_move(before, after, level=None):
    """'1.50% (+0.25)', '4.00% (held)'; level: how to show the new rate, if not as one figure."""
    level = level or f"{after:.2f}%"
    change = after - before
    return f"{level} (held)" if abs(change) < 1e-9 else f"{level} ({change:+.2f})".replace("-", "−")


def frac(s):
    """'4-1/4' -> 4.25, '3' -> 3.0"""
    whole, _, part = s.partition("-")
    return float(whole) + (float(Fraction(part)) if part else 0.0)


# ---------- sources ----------

def fed_decision(d):
    """FOMC statement of that day, from the Fed's monetary policy feed."""
    for title, link, when in rss_items(get("https://www.federalreserve.gov/feeds/press_monetary.xml")):
        if when == d and "FOMC statement" in title:
            t = text_of(get(link))
            m = re.search(r"decided to (raise|lower|maintain) the target range for the federal funds rate"
                          r"(?: by [^ ]+ percentage point)? (?:at|to) ([\d\-/]+) to ([\d\-/]+) percent", t)
            if not m:
                return None
            lo, hi = frac(m.group(2)), frac(m.group(3))
            step = re.search(r"federal funds rate by ([\d/]+) percentage point", t)
            change = float(Fraction(step.group(1))) if step else 0.0
            change = -change if m.group(1) == "lower" else change
            return rate_move(hi - change, hi, f"{lo:.2f}–{hi:.2f}%")
    return None


_bls_cache = {}


def bls(series):
    """Monthly values of BLS series (free API, no key): {(year, month): value}."""
    if not _bls_cache:
        y = date.today().year
        data = json.loads(get("https://api.bls.gov/publicAPI/v1/timeseries/data/",
                              {"seriesid": ["CUUR0000SA0", "CES0000000001"], "startyear": str(y - 2), "endyear": str(y)},
                              {"Content-Type": "application/json"}))
        if data.get("status") != "REQUEST_SUCCEEDED":
            raise RuntimeError(data.get("message"))
        for s in data["Results"]["series"]:
            _bls_cache[s["seriesID"]] = {(int(o["year"]), int(o["period"][1:])): float(o["value"])
                                         for o in s["data"]
                                         if o["period"].startswith("M") and o["period"] != "M13"
                                         and re.fullmatch(r"[\d.]+", o["value"])}  # "-": not collected that month
    return _bls_cache[series]


def us_cpi(d):
    y, m = prev_month(d)
    idx = bls("CUUR0000SA0")
    if (y, m) in idx and (y - 1, m) in idx:
        return f"{pct((idx[(y, m)] / idx[(y - 1, m)] - 1) * 100)} a year"
    return None


def us_jobs(d):
    y, m = prev_month(d)
    py, pm = prev_month(date(y, m, 1))
    emp = bls("CES0000000001")  # thousands
    if (y, m) in emp and (py, pm) in emp:
        return f"{emp[(y, m)] - emp[(py, pm)]:+,.0f}k jobs".replace("-", "−")
    return None


def us_gdp(d):
    """BEA's GDP release of that day, from its news feed."""
    for title, link, when in rss_items(get("https://apps.bea.gov/rss/rss.xml")):
        if when == d and title.startswith("GDP"):
            link = link if link.startswith("http") else "https://" + link
            m = re.search(r"\(GDP\) (increased|decreased) at an annual rate of ([\d.]+) percent", text_of(get(link)))
            if m:
                v = float(m.group(2)) * (1 if m.group(1) == "increased" else -1)
                return f"{pct(v, signed=True)} annualised"
    return None


def ecb_decision(d):
    """Deposit facility rate before the meeting and once the decision applies (the Wednesday after)."""
    rows = list(csv.DictReader(io.StringIO(get(
        "https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV"
        f"?startPeriod={d - timedelta(days=10)}&format=csvdata").decode())))
    vals = {date.fromisoformat(r["TIME_PERIOD"]): float(r["OBS_VALUE"]) for r in rows if r["OBS_VALUE"]}
    before = [v for k, v in sorted(vals.items()) if k <= d]
    after = [v for k, v in sorted(vals.items()) if k >= d + timedelta(days=6)]
    if not before or not after:
        return None  # the new rate is not in force yet
    return rate_move(before[-1], after[0])


def euro_inflation(d):
    y, m = prev_month(d)
    j = json.loads(get("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/teicp000"
                       "?geo=EA&unit=PCH_M12&format=JSON"))
    i = j["dimension"]["time"]["category"]["index"].get(f"{y}-{m:02d}")
    v = j["value"].get(str(i)) if i is not None else None
    return f"{pct(v)} a year" if v is not None else None


def euro_gdp(d):
    y, q = prev_quarter(d)
    for geo in ("EA", "EA21", "EA20"):
        j = json.loads(get("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/namq_10_gdp"
                           f"?geo={geo}&unit=CLV_PCH_PRE&s_adj=SCA&na_item=B1GQ&format=JSON"))
        i = j.get("dimension", {}).get("time", {}).get("category", {}).get("index", {}).get(f"{y}-Q{q}")
        v = j.get("value", {}).get(str(i)) if i is not None else None
        if v is not None:
            return f"{pct(v, signed=True)} on quarter"
    return None


def boe_decision(d):
    """Bank Rate the day before and on the day (changes apply the same day)."""
    fmt = "%d/%b/%Y"
    raw = get("https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes"
              f"&Datefrom={(d - timedelta(days=10)).strftime(fmt)}&Dateto=now&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y").decode()
    vals = {}
    for line in raw.splitlines()[1:]:
        day, _, v = line.partition(",")
        try:
            vals[datetime.strptime(day.strip(), "%d %b %Y").date()] = float(v)
        except ValueError:
            pass
    before = [v for k, v in sorted(vals.items()) if k < d]
    on = [v for k, v in sorted(vals.items()) if k >= d]
    return rate_move(before[-1], on[0]) if before and on else None


def uk_cpi(d):
    y, m = prev_month(d)
    j = json.loads(get("https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/d7g7/mm23/data"))
    label = f"{y} {date(y, m, 1).strftime('%b').upper()}"
    v = next((float(x["value"]) for x in j["months"] if x["date"] == label), None)
    return f"{pct(v)} a year" if v is not None else None


def boj_decision(d):
    """The Bank of Japan's decision document of that day (a PDF), from its news feed."""
    from pypdf import PdfReader  # only this source needs it
    for title, link, when in rss_items(get("https://www.boj.or.jp/en/rss/whatsnew.xml")):
        if when != d or not link.endswith(".pdf") or title.startswith("(Reference)"):
            continue
        if "Guideline for Money Market Operations" not in title and "Statement on Monetary Policy" not in title:
            continue
        pdf = PdfReader(io.BytesIO(get(link.replace("http://", "https://"))))
        t = re.sub(r"\s+", " ", " ".join(p.extract_text() or "" for p in pdf.pages))
        m = re.search(r"call rate to remain at around ([\d.]+) percent", t)
        if not m:
            continue
        after = float(m.group(1))
        if "Change in the Guideline" not in title:
            return f"{after:.2f}% (held)"
        # before: the Bank's basic loan rate the day before, which it sets 0.25 point above the policy rate
        j = json.loads(get("https://www.stat-search.boj.or.jp/api/v1/getDataCode?format=json&lang=en&db=IR01"
                           f"&code=MADR1Z@D&startDate={(d - timedelta(days=10)):%Y%m}"))
        v = j["RESULTSET"][0]["VALUES"]
        prior = [x for k, x in zip(v["SURVEY_DATES"], v["VALUES"]) if str(k) < d.strftime("%Y%m%d") and x is not None]
        if not prior:
            return f"{after:.2f}%"
        return rate_move(round(float(prior[-1]) - 0.25, 2), after)
    return None


ESTAT = "https://api.e-stat.go.jp/rest/3.0/app/json/"
ESTAT_CPI_TABLE = "0004052037"  # Consumer Price Index, 2025 base (Statistics Bureau of Japan)


def japan_cpi(d):
    """Japan's official statistics service (e-Stat); needs a free application ID (ESTAT_APP_ID).
    The table's codes are looked up by name: whole of Japan, all items, change on a year earlier."""
    from urllib.parse import urlencode
    app_id = os.environ.get("ESTAT_APP_ID")
    if not app_id:
        return None
    y, m = prev_month(d)

    def call(name, **params):
        return json.loads(get(ESTAT + name + "?" + urlencode({"appId": app_id, "statsDataId": ESTAT_CPI_TABLE, **params})))

    meta = call("getMetaInfo")["GET_META_INFO"]["METADATA_INF"]["CLASS_INF"]["CLASS_OBJ"]
    classes = {c["@id"]: (c["CLASS"] if isinstance(c["CLASS"], list) else [c["CLASS"]]) for c in meta}

    def code(cls, *names):
        """The code of the first item in a class whose name is one of names (exactly), else containing names[0]."""
        items = classes.get(cls, [])
        for n in names:
            for it in items:
                if it["@name"] == n:
                    return it["@code"]
        return next((it["@code"] for it in items if names[0] in it["@name"]), None)

    wanted = {
        "cdTab": code("tab", "前年同月比", "前年同月比（%）"),
        "cdCat01": code("cat01", "総合", "0001 総合"),
        "cdArea": code("area", "全国", "00000 全国"),
        "cdTime": code("time", f"{y}年{m}月", f"{y}年{m:02d}月"),
    }
    if not all(wanted.values()):
        print(f"  e-Stat: codes not found {wanted}; classes:",
              {k: [it["@name"] for it in v[:6]] for k, v in classes.items()})
        return None
    data = call("getStatsData", **wanted)["GET_STATS_DATA"]
    values = data.get("STATISTICAL_DATA", {}).get("DATA_INF", {}).get("VALUE", [])
    values = values if isinstance(values, list) else [values]
    if len(values) != 1:
        print(f"  e-Stat: {len(values)} values for {wanted}: {values[:5]}; other classes:",
              {k: [it["@name"] for it in v[:4]] for k, v in classes.items() if k not in ("tab", "cat01", "area", "time")})
        return None
    return f"{pct(float(values[0]['$']))} a year"


def china_cpi(d):
    """The statistics bureau's CPI release, found on its English press release page."""
    base = "https://www.stats.gov.cn/english/PressRelease/"
    y, m = prev_month(d)
    month = date(y, m, 1).strftime("%B")
    page = get(base).decode("utf-8", "replace")
    link = re.search(rf'href="([^"]+)"[^>]*>[^<]*Consumer Price Index in {month} {y}', page)
    if not link:
        return None
    url = urllib.request.urljoin(base, link.group(1))
    found = re.search(r"Consumer Price Index \(CPI\) (increased|decreased|went up|went down|rose|fell) by ([\d.]+)% year on year",
                      text_of(get(url)))
    if not found:
        return None
    v = float(found.group(2)) * (-1 if found.group(1) in ("decreased", "went down", "fell") else 1)
    return f"{pct(v)} a year"


SOURCES = {
    ("US", "Fed rate decision"): fed_decision,
    ("US", "Inflation (CPI)"): us_cpi,
    ("US", "Jobs report"): us_jobs,
    ("US", "GDP (first estimate)"): us_gdp,
    ("Euro area", "ECB rate decision"): ecb_decision,
    ("Euro area", "Inflation (flash)"): euro_inflation,
    ("Euro area", "GDP (flash)"): euro_gdp,
    ("UK", "BoE rate decision"): boe_decision,
    ("UK", "Inflation (CPI)"): uk_cpi,
    ("Japan", "BoJ rate decision"): boj_decision,
    ("Japan", "Inflation (CPI)"): japan_cpi,
    ("China", "Inflation (CPI)"): china_cpi,
}


# ---------- main ----------

def past_events(today):
    rows = [l for l in EVENTS.read_text().splitlines() if l and not l.startswith("#")]
    start = today - timedelta(days=LOOKBACK_DAYS)
    return [r for r in csv.DictReader(rows) if start <= date.fromisoformat(r["date"]) <= today]


def main():
    local = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--local" else None
    if local:
        old = json.loads(Path(local).read_text()) if Path(local).exists() else {"results": []}
    else:
        import boto3
        s3 = boto3.client("s3")
        try:
            old = json.loads(s3.get_object(Bucket=BUCKET, Key=KEY)["Body"].read())
        except s3.exceptions.NoSuchKey:
            old = {"results": []}

    known = {(r["date"], r["region"], r["event"]): r for r in old["results"]}
    today = datetime.now(timezone.utc).date()
    results = []
    for e in past_events(today):
        k = (e["date"], e["region"], e["event"])
        if k in known:
            results.append(known[k])
            continue
        fetch = SOURCES.get((e["region"], e["event"]))
        try:
            result = fetch(date.fromisoformat(e["date"])) if fetch else None
        except Exception as err:  # one failing source must not stop the others
            print(f"  {e['date']} {e['region']} {e['event']}: source failed ({err})")
            result = None
        print(f"  {e['date']} {e['region']} {e['event']}: {result or '-'}")
        if result:
            results.append({**e, "result": result})

    results.sort(key=lambda r: r["date"], reverse=True)
    out = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "results": results}
    if local:
        Path(local).write_text(json.dumps(out, indent=1))
    else:
        s3.put_object(Bucket=BUCKET, Key=KEY, Body=json.dumps(out).encode(), ContentType="application/json")
    print(f"{len(results)} event result(s) saved")


if __name__ == "__main__":
    main()

"""Export the serving layer to JSON files for the website.

Writes to s3://<bucket>/serving/:
  overview.json          all assets with latest metrics and a one-month mini chart
  assets/<slug>.json     one file per asset with its full daily history
"""
import io
import json
import math
import os
import time
from datetime import datetime, timezone

import boto3
import pandas as pd

BUCKET = os.environ.get("DATA_BUCKET", "stockterrain-datalake-2101b815")
RESULTS = f"s3://{BUCKET}/athena_results/"
PREFIX = "serving/"
SPARK_MONTHS = 1   # mini charts: the last calendar month, the same window for every asset

athena = boto3.client("athena")
s3 = boto3.client("s3")


def query(sql):
    """Run an Athena query and return the result as a DataFrame."""
    qid = athena.start_query_execution(
        QueryString=sql, ResultConfiguration={"OutputLocation": RESULTS}
    )["QueryExecutionId"]
    while True:
        status = athena.get_query_execution(QueryExecutionId=qid)["QueryExecution"]["Status"]
        if status["State"] in ("SUCCEEDED", "FAILED", "CANCELLED"):
            break
        time.sleep(1)
    if status["State"] != "SUCCEEDED":
        raise RuntimeError(f"Athena query failed: {status.get('StateChangeReason')}")
    body = s3.get_object(Bucket=BUCKET, Key=f"athena_results/{qid}.csv")["Body"].read()
    return pd.read_csv(io.BytesIO(body))


def clean(value, digits=6):
    """JSON-friendly number: rounded, NaN -> None."""
    if value is None or (isinstance(value, float) and math.isnan(value)):
        return None
    return round(float(value), digits)


def spark_start(last_date):
    """First day of the mini chart: one calendar month before the last close."""
    return (pd.Timestamp(last_date) - pd.DateOffset(months=SPARK_MONTHS)).strftime("%Y-%m-%d")


def put_json(key, data):
    s3.put_object(
        Bucket=BUCKET, Key=PREFIX + key, ContentType="application/json",
        Body=json.dumps(data, separators=(",", ":")).encode("utf-8"),
    )


def main():
    generated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    overview = query("select * from analytics.srv_asset_overview order by asset_class, name")
    history = query("""
        select ticker as name, observation_date, price, daily_change, drawdown, mavg_50, mavg_200
        from analytics.fct_market_trends
        order by ticker, observation_date
    """)

    metrics = ["price", "daily_change", "mom", "ytd", "yoy", "vol_30d", "drawdown",
               "high_52w", "low_52w", "pct_from_high_52w", "mavg_50", "mavg_200"]
    assets = []
    for a in overview.itertuples():
        h = history[history["name"] == a.name]
        meta = {"slug": a.slug, "name": a.name, "symbol": a.symbol,
                "asset_class": a.asset_class, "region": a.region,
                "currency": None if pd.isna(a.currency) else a.currency, "last_date": a.last_date}

        put_json(f"assets/{a.slug}.json", {
            **meta,
            "generated_at": generated_at,
            "latest": {m: clean(getattr(a, m)) for m in metrics},
            # compact columns: date, price, daily change, drawdown, 50-day avg, 200-day avg
            "columns": ["date", "price", "change", "drawdown", "ma50", "ma200"],
            "rows": [[r.observation_date, clean(r.price), clean(r.daily_change), clean(r.drawdown),
                      clean(r.mavg_50), clean(r.mavg_200)] for r in h.itertuples()],
        })

        assets.append({
            **meta,
            **{m: clean(getattr(a, m)) for m in metrics},
            "spark": [clean(p) for p in h.loc[h["observation_date"] >= spark_start(a.last_date), "price"]],
        })

    put_json("overview.json", {"generated_at": generated_at, "assets": assets})

    # Remove files of assets that were renamed or dropped from the ticker list
    keep = {f"{PREFIX}assets/{a['slug']}.json" for a in assets}
    stale = [o["Key"] for o in s3.list_objects_v2(Bucket=BUCKET, Prefix=f"{PREFIX}assets/").get("Contents", [])
             if o["Key"] not in keep]
    for key in stale:
        s3.delete_object(Bucket=BUCKET, Key=key)
    if stale:
        print(f"Removed {len(stale)} stale file(s): {stale}")
    print(f"Exported overview.json and {len(assets)} asset files to s3://{BUCKET}/{PREFIX}")


if __name__ == "__main__":
    main()

# StockTerrain website

The public dashboard of the StockTerrain pipeline: **[stockterrain.vercel.app](https://stockterrain.vercel.app/)**

A static Next.js site (Tailwind CSS, shadcn/ui, Recharts). It has no server or database: every page is built ahead of time from JSON files.

## Where the data comes from
- `data/`: market data exported from the dbt models (`export/export.py` writes it to S3). Not stored in the repo; downloaded before each build.
- `content/events.csv`: the calendar of scheduled market events, maintained by hand.
- `data/event_results.json`: results of past events, fetched daily from official sources (`export/event_results.py`).

After each daily pipeline run, GitHub Actions downloads the data, builds the site, and deploys it to Vercel (see `.github/workflows/dbt_run.yml`).

## Run it locally
Needs Node.js and AWS access to the data bucket.

```bash
npm install
npm run data   # download the latest data from S3 into data/
npm run dev    # open http://localhost:3000
```

## Folders
- `app/`: pages (home, category pages, asset pages)
- `components/`: charts, tables, and layout pieces
- `lib/`: data loading, formatting, asset groups, and the events calendar

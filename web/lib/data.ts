import fs from "node:fs";
import path from "node:path";

// Files exported by the pipeline (export/export.py), copied into web/data/
const DATA_DIR = path.join(process.cwd(), "data");

export type Metrics = {
  price: number | null;
  daily_change: number | null;
  mom: number | null;
  ytd: number | null;
  yoy: number | null;
  vol_30d: number | null;
  drawdown: number | null;
  high_52w: number | null;
  low_52w: number | null;
  pct_from_high_52w: number | null;
  mavg_50: number | null;
  mavg_200: number | null;
};

export type AssetSummary = Metrics & {
  slug: string;
  name: string;
  symbol: string;
  asset_class: string;
  region: string;
  currency: string | null;
  last_date: string;
  spark: (number | null)[];
};

export type Overview = { generated_at: string; assets: AssetSummary[] };

export type HistoryRow = {
  date: string;
  price: number | null;
  change: number | null;
  drawdown: number | null;
  ma50: number | null;
  ma200: number | null;
};

export type AssetDetail = {
  slug: string;
  name: string;
  symbol: string;
  asset_class: string;
  region: string;
  currency: string | null;
  last_date: string;
  generated_at: string;
  latest: Metrics;
  history: HistoryRow[];
};

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), "utf8"));
}

export function getOverview(): Overview {
  return readJson<Overview>("overview.json");
}

export function getAsset(slug: string): AssetDetail {
  const raw = readJson<{
    columns: string[];
    rows: (string | number | null)[][];
  } & Omit<AssetDetail, "history">>(`assets/${slug}.json`);
  const { columns, rows, ...meta } = raw;
  const history = rows.map(
    (r) => Object.fromEntries(columns.map((c, i) => [c, r[i]])) as HistoryRow,
  );
  return { ...meta, history };
}

export { GROUPS, REGIONS, groupOf, byRegion } from "./groups";

// Reference date for the site: the close date most assets share (a normal market day).
// Using the most common date keeps weekend crypto closes from making everything else look stale.
export function referenceDate(assets: { last_date: string }[]): string {
  const counts = new Map<string, number>();
  for (const a of assets) counts.set(a.last_date, (counts.get(a.last_date) ?? 0) + 1);
  return [...counts].sort((x, y) => y[1] - x[1] || y[0].localeCompare(x[0]))[0][0];
}

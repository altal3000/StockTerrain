import { getAsset } from "@/lib/data";

// Line colours for comparison charts
export const LINE_COLORS = ["#2563eb", "#f59e0b", "#10b981", "#e11d48", "#8b5cf6", "#64748b"];

export type ComparePoint = { date: string } & Record<string, number | string | null>;
export type Period = "1W" | "1M" | "YTD" | "1Y";

function periodStart(period: Period, last: string): string {
  if (period === "YTD") return `${last.slice(0, 4)}-01-01`;
  const d = new Date(last + "T00:00:00Z");
  if (period === "1W") d.setUTCDate(d.getUTCDate() - 7);
  else if (period === "1M") d.setUTCMonth(d.getUTCMonth() - 1);
  else d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}

// Each asset on shared dates over the period. Values: change since the close before the period
// (so the end matches the asset's 1M / YTD / 1Y figure), or the level itself for yields.
// Days an asset did not trade carry its last close.
export function compareSeries(slugs: string[], asLevel: boolean, period: Period = "1M"): ComparePoint[] {
  const histories = slugs.map((s) => getAsset(s).history);
  const last = histories.map((h) => h.at(-1)!.date).sort().at(-1)!;
  const start = periodStart(period, last);

  const base = histories.map((h) => {
    const before = h.filter((r) => r.date < start && r.price !== null).at(-1);
    return before?.price ?? h.find((r) => r.date >= start)?.price ?? null;
  });
  const byDate = histories.map((h) => new Map(h.filter((r) => r.date >= start).map((r) => [r.date, r.price])));
  const dates = [...new Set(byDate.flatMap((m) => [...m.keys()]))].sort();
  const lastSeen: (number | null)[] = [...base];

  return dates.map((date) => {
    const point: ComparePoint = { date };
    slugs.forEach((slug, i) => {
      const p = byDate[i].get(date);
      if (p !== undefined && p !== null) lastSeen[i] = p;
      const v = lastSeen[i];
      point[slug] = v === null || base[i] === null ? null : asLevel ? v : v / base[i]! - 1;
    });
    return point;
  });
}

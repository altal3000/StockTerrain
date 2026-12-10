export function formatPrice(v: number | null, assetClass?: string): string {
  if (v === null) return "—";
  if (assetClass === "Yield") return `${v.toFixed(2)}%`;
  if (assetClass === "Spread") return `${v > 0 ? "+" : ""}${Math.round(v * 100)} bp`;
  const digits = assetClass === "Currency" ? 4 : Math.abs(v) < 10 ? 3 : 2;
  return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatPct(v: number | null, signed = true): string {
  if (v === null) return "—";
  const s = (v * 100).toFixed(Math.abs(v) < 0.1 ? 2 : 1);
  return signed && v > 0 ? `+${s}%` : `${s}%`;
}

export function changeColor(v: number | null): string {
  if (v === null || v === 0) return "text-muted-foreground";
  return v > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400";
}

export function formatDate(d: string): string {
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
}

// A change: percent for most assets, basis points (1 bp = 0.01 percentage point) for yields and spreads
export function formatChange(v: number | null, assetClass?: string, signed = true): string {
  if (assetClass !== "Yield" && assetClass !== "Spread") return formatPct(v, signed);
  if (v === null) return "—";
  const bp = Math.round(v * 100);
  return `${signed && bp > 0 ? "+" : ""}${bp} bp`;
}

// Short date for freshness marks, e.g. "2 Dec"
export function shortDate(d: string): string {
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

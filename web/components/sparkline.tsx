// Tiny inline chart of the last 30 closes (no library needed)
export function Sparkline({ values, width = 96, height = 28, fluid = false }:
  { values: (number | null)[]; width?: number; height?: number; fluid?: boolean }) {
  const v = values.filter((x): x is number => x !== null);
  if (v.length < 2) return null;
  const min = Math.min(...v), max = Math.max(...v), range = max - min || 1;
  const points = v
    .map((y, i) => `${(i / (v.length - 1)) * width},${height - 2 - ((y - min) / range) * (height - 4)}`)
    .join(" ");
  const up = v[v.length - 1] >= v[0];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"
      width={fluid ? "100%" : width} height={height} className="overflow-visible">
      <polyline points={points} fill="none" strokeWidth={1.5} vectorEffect="non-scaling-stroke"
        className={up ? "stroke-emerald-600 dark:stroke-emerald-400" : "stroke-red-600 dark:stroke-red-400"} />
    </svg>
  );
}

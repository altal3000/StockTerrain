// Small area chart of the last 30 closes, stretched to the card width.
// Colour shows direction over the period (green up, red down, grey when neutral);
// the dotted line marks the starting value.
export function AreaSpark({ values, height = 96, neutral = false }:
  { values: (number | null)[]; height?: number; neutral?: boolean }) {
  const v = values.filter((x): x is number => x !== null);
  if (v.length < 2) return null;
  const w = 300, min = Math.min(...v), max = Math.max(...v), range = max - min || 1;
  const y = (p: number) => height - 4 - ((p - min) / range) * (height - 8);
  const line = v.map((p, i) => `${(i / (v.length - 1)) * w},${y(p)}`).join(" ");
  const base = y(v[0]);
  const tone = neutral ? "slate" : v.at(-1)! >= v[0] ? "emerald" : "red";
  const stroke = { slate: "stroke-slate-500 dark:stroke-slate-400", emerald: "stroke-emerald-600 dark:stroke-emerald-400", red: "stroke-red-600 dark:stroke-red-400" }[tone];
  const fill = { slate: "fill-slate-100 dark:fill-slate-800", emerald: "fill-emerald-50 dark:fill-emerald-950", red: "fill-red-50 dark:fill-red-950" }[tone];
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" width="100%" height={height}>
      <polygon points={`0,${base} ${line} ${w},${base}`} className={fill} />
      <line x1={0} x2={w} y1={base} y2={base} strokeDasharray="3 3" strokeWidth={1}
        vectorEffect="non-scaling-stroke" className="stroke-slate-400" />
      <polyline points={line} fill="none" strokeWidth={1.5} vectorEffect="non-scaling-stroke" className={stroke} />
    </svg>
  );
}

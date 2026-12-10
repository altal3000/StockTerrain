"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, type ChartConfig } from "@/components/ui/chart";
import type { ComparePoint } from "@/lib/compare";

const tickDate = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

// One line per asset over the last month: change since the start, or the level for yields
export function CompareChart({ data, series, asLevel }: {
  data: ComparePoint[]; series: { slug: string; name: string; color: string }[]; asLevel: boolean;
}) {
  const config = Object.fromEntries(series.map((s) => [s.slug, { label: s.name, color: s.color }])) satisfies ChartConfig;
  const fmt = (v: number) => (asLevel ? `${v.toFixed(2)}%` : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`);
  return (
    <ChartContainer config={config} className="h-full min-h-40 w-full">
      <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickFormatter={tickDate} minTickGap={40} tickLine={false} axisLine={false} fontSize={11} />
        <YAxis domain={["auto", "auto"]} tickFormatter={fmt} width={48} tickLine={false} axisLine={false} fontSize={11} />
        {!asLevel && <ReferenceLine y={0} strokeDasharray="3 3" className="stroke-slate-400" />}
        <ChartTooltip content={<ChartTooltipContent labelFormatter={(d) => tickDate(String(d))}
          formatter={(v, name) => (
            <div className="flex w-full items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ backgroundColor: config[String(name)]?.color }} />
                {config[String(name)]?.label}
              </span>
              <span className="tabular-nums">{fmt(Number(v))}</span>
            </div>
          )} />} />
        <ChartLegend content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1 [&>div]:whitespace-nowrap" />} />
        {series.map((s) => (
          <Line key={s.slug} dataKey={s.slug} stroke={s.color} strokeWidth={1.5} dot={false} isAnimationActive={false} />
        ))}
      </LineChart>
    </ChartContainer>
  );
}

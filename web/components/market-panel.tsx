"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Card, CardContent } from "@/components/ui/card";
import type { ComparePoint, Period } from "@/lib/compare";

type Series = { slug: string; name: string; color: string };
export type CurveRow = { maturity: string } & Record<string, number | string | null>;

const PERIODS: Period[] = ["1W", "1M", "YTD"];

const tickDate = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const change = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;
const level = (v: number) => `${v.toFixed(2)}%`;

// The pinned panel next to the homepage cards: one benchmark per category
// on one scale, all starting at 0%. It fills the height it is given.
export function MarketPanel({ cross, crossSeries, hidden = false, onTitleClick }: {
  cross: Partial<Record<Period, ComparePoint[]>>; crossSeries: Series[];
  hidden?: boolean; // wide screens: the chart fades out while the events list is open over it
  onTitleClick?: () => void; // while hidden, clicking the title brings the chart back
}) {
  const [period, setPeriod] = useState<Period>("1M");

  return (
    <section className="flex flex-col gap-3 xl:flex-1">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <h2 className="text-base font-semibold">
          {hidden && onTitleClick
            ? <button type="button" onClick={onTitleClick} className="cursor-pointer text-left">Cross-asset performance</button>
            : "Cross-asset performance"}
        </h2>
        <ToggleGroup value={[period]} onValueChange={(v) => v[0] && setPeriod(v[0] as Period)} variant="outline" size="sm">
          {PERIODS.map((p) => <ToggleGroupItem key={p} value={p}>{p}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>
      <Card className={`transition-opacity duration-300 xl:min-h-0 xl:flex-1 ${hidden ? "xl:opacity-0" : ""}`}>
        <CardContent className="flex flex-col gap-3 xl:flex-1">
          <CrossAsset rows={cross[period] ?? []} series={crossSeries} />
        </CardContent>
      </Card>
    </section>
  );
}

function CrossAsset({ rows, series }: { rows: ComparePoint[]; series: Series[] }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const last = rows.at(-1);
  return (
    <>
      <Chart data={rows} series={series} hidden={hidden} fmt={change} fill>
          <XAxis dataKey="date" tickFormatter={tickDate} minTickGap={40} tickLine={false} axisLine={false} fontSize={11} />
          <YAxis domain={["auto", "auto"]} tickFormatter={change} width={48} tickLine={false} axisLine={false} fontSize={11} />
          <ReferenceLine y={0} strokeDasharray="3 3" className="stroke-slate-400" />
      </Chart>
      {/* Legend doubles as a ranking: change over the period, click a name to hide or show its line */}
      <Legend series={[...series].sort((a, b) => Number(last?.[b.slug] ?? 0) - Number(last?.[a.slug] ?? 0))}
        hidden={hidden} setHidden={setHidden} value={(s) => typeof last?.[s] === "number" ? change(last[s] as number) : "—"} />
    </>
  );
}

// Government bond yields by maturity for several countries (Bonds page).
// Rising left to right is normal; falling ("inverted") has often come before recessions.
export function YieldCurves({ rows, series }: { rows: CurveRow[]; series: Series[] }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const tenYear = rows.find((r) => r.maturity === "10Y");
  // whole-percent axis steps covering all yields shown
  const values = rows.flatMap((r) => series.map((s) => r[s.slug])).filter((v): v is number => typeof v === "number");
  const lo = Math.floor(Math.min(...values, 5)), hi = Math.ceil(Math.max(...values, 0));
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return (
    <>
      <Chart data={rows} series={series} hidden={hidden} fmt={level} dots>
          <XAxis dataKey="maturity" tickLine={false} axisLine={false} fontSize={11} padding={{ left: 16, right: 16 }} />
          <YAxis domain={[lo, hi]} ticks={ticks}
            tickFormatter={(v) => `${v}%`} width={48} tickLine={false} axisLine={false} fontSize={11} />
      </Chart>
      {/* Legend: each country's 10-year yield, the usual benchmark; click a name to hide or show its line */}
      <Legend series={series} hidden={hidden} setHidden={setHidden}
        value={(s) => typeof tenYear?.[s] === "number" ? `10Y ${level(tenYear[s] as number)}` : "—"} />
    </>
  );
}

// Shared chart frame: grid, tooltip and one line per series; the axes are passed in.
// fill: on wide screens, take all the height the panel has instead of a fixed height.
function Chart({ data, series, hidden, fmt, dots = false, fill = false, children }: {
  data: object[]; series: Series[]; hidden: string[]; fmt: (v: number) => string; dots?: boolean; fill?: boolean; children: React.ReactNode;
}) {
  const config = Object.fromEntries(series.map((s) => [s.slug, { label: s.name, color: s.color }])) satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={`aspect-auto h-72 w-full ${fill ? "xl:h-auto xl:min-h-40 xl:flex-1 xl:basis-0" : ""}`}>
      <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        {children}
        <ChartTooltip content={<ChartTooltipContent
          labelFormatter={(d) => (/^\d{4}-/.test(String(d)) ? tickDate(String(d)) : String(d))}
          formatter={(v, name) => (
            <div className="flex w-full items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ backgroundColor: config[String(name)]?.color }} />
                {config[String(name)]?.label}
              </span>
              <span className="tabular-nums">{fmt(Number(v))}</span>
            </div>
          )} />} />
        {series.map((s) => (
          <Line key={s.slug} dataKey={s.slug} stroke={s.color} strokeWidth={1.75} isAnimationActive={false}
            dot={dots ? { r: 3, fill: s.color, strokeWidth: 0 } : false} hide={hidden.includes(s.slug)} />
        ))}
      </LineChart>
    </ChartContainer>
  );
}

function Legend({ series, hidden, setHidden, value }: {
  series: Series[]; hidden: string[]; setHidden: (h: string[]) => void; value: (slug: string) => string;
}) {
  return (
    // phones: one name per line, so long names are not cut off
    <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
      {series.map((s) => {
        const off = hidden.includes(s.slug);
        return (
          <button key={s.slug} type="button"
            onClick={() => setHidden(off ? hidden.filter((h) => h !== s.slug) : [...hidden, s.slug])}
            className={`flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-sm hover:bg-muted ${off ? "opacity-40" : ""}`}>
            <span className="flex items-center gap-2 truncate">
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
              {s.name}
            </span>
            <span className="tabular-nums">{value(s.slug)}</span>
          </button>
        );
      })}
    </div>
  );
}

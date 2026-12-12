"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, type ChartConfig } from "@/components/ui/chart";
import { Card, CardContent } from "@/components/ui/card";
import { Section, Grid, Span } from "@/components/layout";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toggleVariants } from "@/components/ui/toggle";
import type { HistoryRow } from "@/lib/data";

const PERIODS = ["1M", "3M", "YTD", "1Y", "All"] as const;
type Period = (typeof PERIODS)[number];

function startDate(period: Period, last: string): string {
  const d = new Date(last + "T00:00:00Z");
  if (period === "1M") d.setUTCMonth(d.getUTCMonth() - 1);
  if (period === "3M") d.setUTCMonth(d.getUTCMonth() - 3);
  if (period === "1Y") d.setUTCFullYear(d.getUTCFullYear() - 1);
  if (period === "YTD") return `${last.slice(0, 4)}-01-01`;
  if (period === "All") return "0000-01-01";
  return d.toISOString().slice(0, 10);
}

const tickDate = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const tickMonth = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const num = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: Math.abs(v) < 10 ? 3 : 0 });

const priceConfig = {
  // the price is the strongest line; the averages are thin, dashed and coloured
  price: { label: "Price", color: "var(--foreground)" },
  ma50: { label: "50-day avg", color: "#ea580c" },
  ma200: { label: "200-day avg", color: "#2563eb" },
} satisfies ChartConfig;
const changeConfig = { change: { label: "Daily change" } } satisfies ChartConfig;
const drawdownConfig = { drawdown: { label: "Below peak", color: "var(--muted-foreground)" } } satisfies ChartConfig;

// square, at most 384px tall (phones and tablets); on wide screens as big as the window allows while square, short enough for the whole page to fit the window
// (332px = everything above and below the charts; 400px below 1280px wide, where the key figures take two lines),
// but never under 224px
const CHART_SIZE = "aspect-square max-h-96 w-full lg:max-h-[max(14rem,calc(100dvh-392px))] xl:max-h-[max(14rem,calc(100dvh-332px))]";

// header: the price and key figures above the charts (the open price chart covers them too)
export function AssetCharts({ history, assetClass, header }: { history: HistoryRow[]; assetClass: string; header: ReactNode }) {
  const isYield = assetClass === "Yield" || assetClass === "Spread";
  const noDrawdown = isYield || assetClass === "Volatility";
  // yields: changes in basis points; no "below peak" chart
  const change = (v: number) => (isYield ? `${Math.round(v * 100)} bp` : pct(v));
  const [period, setPeriod] = useState<Period>("1Y");
  // wide screens: the price chart can open over the other charts (they fade out underneath)
  const [wide, setWide] = useState(false);
  const small = noDrawdown ? 6 : 4;
  const others = `transition-opacity duration-300 ${wide ? "lg:pointer-events-none lg:opacity-0" : ""}`;
  // open: the price chart also rises over the header, to just under the name line; rise = the header's
  // height plus the gap under it, measured when it opens and again if the window is resized
  const head = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [rise, setRise] = useState(0);
  useEffect(() => {
    if (!wide) return;
    const measure = () => setRise(grid.current!.getBoundingClientRect().top - head.current!.getBoundingClientRect().top);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [wide]);
  // its normal width: one of 2 or 3 columns, minus the 24px gaps
  const narrow = noDrawdown ? "calc((100% - 24px) / 2)" : "calc((100% - 48px) / 3)";
  const Icon = wide ? Minimize2 : Maximize2;
  const last = history.at(-1)!.date;

  const rows = useMemo(() => {
    const from = startDate(period, last);
    return history.filter((r) => r.date >= from);
  }, [history, period, last]);
  const lastMonth = useMemo(() => history.filter((r) => r.date >= startDate("1M", last)), [history, last]);
  const longRange = period === "1Y" || period === "All";
  // long ranges: one tick per month (the first trading day), so no month label repeats
  const monthTicks = useMemo(() => rows.filter((r, i) => i === 0 || r.date.slice(0, 7) !== rows[i - 1].date.slice(0, 7)).map((r) => r.date), [rows]);
  const label = isYield ? "Yield" : "Price";
  const config = { ...priceConfig, price: { ...priceConfig.price, label } } satisfies ChartConfig;

  return (
    <>
    <div ref={head} className={`mb-8 max-lg:mb-10 ${others}`}>{header}</div>
    {/* the three charts side by side on wide screens */}
    <div ref={grid} className="relative">
    <Grid className="gap-x-6 gap-y-10">
      <Span cols={small}>
      {/* wide screens: pinned to the row's left and bottom edges and filling its height; opening slides its
          width from one column to the full row and its top up over the header */}
      <div className="z-10 transition-[width,top] duration-300 ease-out lg:absolute lg:bottom-0 lg:left-0 lg:top-(--top) lg:w-(--w)"
        style={{ "--w": wide ? "100%" : narrow, "--top": wide ? `${-rise}px` : "0px" } as React.CSSProperties}>
      <Section className="lg:flex lg:h-full lg:flex-col lg:gap-3 lg:space-y-0" title={label} action={
        <div className="flex items-center gap-1">
          <ToggleGroup value={[period]} onValueChange={(v) => v[0] && setPeriod(v[0] as Period)} variant="outline" size="sm">
            {PERIODS.map((p) => <ToggleGroupItem key={p} value={p}>{p}</ToggleGroupItem>)}
          </ToggleGroup>
          {/* wide screens only: on narrow ones every chart is already full width */}
          <button type="button" onClick={() => setWide(!wide)} aria-label={wide ? "Make the chart smaller" : "Expand the chart"}
            title={wide ? "Collapse" : "Expand"}
            className="hidden size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground lg:grid">
            <Icon className="size-4" />
          </button>
        </div>
      }>
        <Card className="lg:min-h-0 lg:flex-1"><CardContent className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
          {/* wide screens: fills the card, which takes the row's height (set by the other charts) */}
          <ChartContainer config={config} className={`${CHART_SIZE} lg:aspect-auto lg:max-h-none! lg:min-h-0 lg:flex-1`}>
            <LineChart data={rows} margin={{ left: 8, right: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="date" ticks={longRange ? monthTicks : undefined} tickFormatter={longRange ? tickMonth : tickDate} minTickGap={40} tickLine={false} axisLine={false} />
              <YAxis domain={["auto", "auto"]} tickFormatter={num} width={64} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent labelFormatter={(d) => tickDate(String(d))} />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Line dataKey="price" stroke="var(--color-price)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              <Line dataKey="ma50" stroke="var(--color-ma50)" strokeWidth={1.75} strokeDasharray="6 3" dot={false} isAnimationActive={false} connectNulls />
              <Line dataKey="ma200" stroke="var(--color-ma200)" strokeWidth={1.75} strokeDasharray="6 3" dot={false} isAnimationActive={false} connectNulls />
            </LineChart>
          </ChartContainer>
        </CardContent></Card>
      </Section>
      </div>
      </Span>
        {/* next to the price: "below peak" follows the same period buttons; daily change has its own fixed month */}
        {!noDrawdown && (
        <Span cols={small} className={others}>
          {/* the period chosen on the price chart, shown like its selected button but flat (no border), so it reads as a label */}
          <Section title="Below peak" action={
            <span className={toggleVariants({ size: "sm", className: "pointer-events-none bg-muted! text-muted-foreground" })}>{period}</span>
          }>
            <Card><CardContent>
              <ChartContainer config={drawdownConfig} className={CHART_SIZE}>
              <AreaChart data={rows}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="date" ticks={longRange ? monthTicks : undefined} tickFormatter={longRange ? tickMonth : tickDate} minTickGap={40} tickLine={false} axisLine={false} />
                <YAxis tickFormatter={pct} width={52} tickLine={false} axisLine={false} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(d) => tickDate(String(d))}
                  formatter={(v) => <span className="tabular-nums">{pct(Number(v))}</span>} />} />
                <Area dataKey="drawdown" stroke="var(--color-drawdown)" fill="var(--color-drawdown)" fillOpacity={0.2} isAnimationActive={false} />
              </AreaChart>
            </ChartContainer>
            </CardContent></Card>
          </Section>
        </Span>
        )}
        <Span cols={small} className={others}>
          <Section title="Daily change, last month">
            <Card><CardContent>
              <ChartContainer config={changeConfig} className={CHART_SIZE}>
              <BarChart data={lastMonth}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="date" tickFormatter={tickDate} minTickGap={30} tickLine={false} axisLine={false} />
                <YAxis tickFormatter={change} width={52} tickLine={false} axisLine={false} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(d) => tickDate(String(d))}
                  formatter={(v) => <span className="tabular-nums">{change(Number(v))}</span>} />} />
                <Bar dataKey="change" isAnimationActive={false}>
                  {lastMonth.map((r) => (
                    <Cell key={r.date} fill={(r.change ?? 0) >= 0 ? "var(--color-emerald-600, #059669)" : "var(--color-red-600, #dc2626)"} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
            </CardContent></Card>
          </Section>
        </Span>
    </Grid>
    </div>
    </>
  );
}

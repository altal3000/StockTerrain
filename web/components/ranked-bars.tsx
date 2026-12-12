"use client";

import Link from "next/link";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Section } from "@/components/layout";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AssetSummary } from "@/lib/data";
import { formatPct } from "@/lib/format";

const PERIODS = [
  { key: "daily_change", label: "1D" },
  { key: "mom", label: "1M" },
  { key: "ytd", label: "YTD" },
  { key: "yoy", label: "1Y" },
] as const;
type PeriodKey = (typeof PERIODS)[number]["key"];

// Horizontal bars sorted best to worst: green to the right, red to the left
export function RankedBars({ assets, className = "" }: { assets: AssetSummary[]; className?: string }) {
  const [period, setPeriod] = useState<PeriodKey>("ytd");
  const [showAll, setShowAll] = useState(false);

  const ranked = assets
    .filter((a) => a[period] !== null)
    .map((a) => ({ slug: a.slug, name: a.name, value: a[period] as number }))
    .sort((x, y) => y.value - x.value);
  // By default only the 5 best and 5 worst
  const rows = showAll || ranked.length <= 10 ? ranked : [...ranked.slice(0, 5), ...ranked.slice(-5)];
  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.value)), 0.0001);
  // zero line: in the middle when there are gains and losses, at the edge when all moved the same way
  const zero = rows.every((r) => r.value <= 0) ? 100 : rows.every((r) => r.value >= 0) ? 0 : 50;
  const span = zero === 50 ? 50 : 100; // share of the width the biggest bar takes

  return (
    <Section title="Best and worst performers" className={className} action={
          <ToggleGroup value={[period]} onValueChange={(v) => v[0] && setPeriod(v[0] as PeriodKey)} variant="outline" size="sm">
            {PERIODS.map((p) => <ToggleGroupItem key={p.key} value={p.key}>{p.label}</ToggleGroupItem>)}
          </ToggleGroup>
        }>
    <Card className="flex-1">
      <CardContent className="space-y-3">
        {/* one grid for all rows: the name column fits the longest name, the bars get the rest (at least 8rem; phones 4rem) */}
        <div className="grid grid-cols-[minmax(0,max-content)_minmax(4rem,1fr)_auto] gap-y-1 sm:grid-cols-[minmax(0,max-content)_minmax(8rem,1fr)_auto]">
          {rows.map((r, i) => {
            const w = (Math.abs(r.value) / maxAbs) * span;
            const up = r.value >= 0;
            return (
              <div key={r.slug} className="contents">
              {!showAll && ranked.length > 10 && i === 5 && <div className="col-span-3 my-1 border-t border-dashed" />}
              <Link href={`/assets/${r.slug}`}
                className="col-span-3 grid grid-cols-subgrid items-center gap-x-3 rounded px-1 py-0.5 hover:bg-muted">
                <span className="truncate text-sm">{r.name}</span>
                <span className="relative h-3.5">
                  <span className="absolute inset-y-0 w-px bg-border" style={{ left: `${zero}%` }} />
                  <span className={`absolute inset-y-0 rounded-sm ${up ? "bg-emerald-500" : "bg-red-500"}`}
                    style={up ? { left: `${zero}%`, width: `${w}%` } : { right: `${100 - zero}%`, width: `${w}%` }} />
                </span>
                <span className={`text-right text-sm tabular-nums ${up ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                  {formatPct(r.value)}
                </span>
              </Link>
              </div>
            );
          })}
        </div>
        {ranked.length > 10 && (
          <button onClick={() => setShowAll(!showAll)} className="text-sm text-muted-foreground hover:text-foreground">
            {showAll ? "Show best and worst 5" : `Show all ${ranked.length}`}
          </button>
        )}
      </CardContent>
    </Card>
    </Section>
  );
}

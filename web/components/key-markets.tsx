import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Section } from "@/components/layout";
import { ScrollRow } from "@/components/scroll-row";
import { AreaSpark } from "@/components/area-spark";
import type { AssetSummary } from "@/lib/data";
import type { Group } from "@/lib/groups";
import { formatPrice, formatChange, changeColor, shortDate } from "@/lib/format";

// Day's move in points, with the same decimals as the price, e.g. "−108.91";
// none for yields and spreads, which already move in bp.
// The points come from the percent: previous close = price / (1 + change).
function changePoints(price: number | null, change: number, assetClass: string) {
  if (assetClass === "Yield" || assetClass === "Spread" || price === null) return null;
  const points = price - price / (1 + change);
  const decimals = formatPrice(price, assetClass).split(".")[1]?.length ?? 0;
  const text = Math.abs(points).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${points < 0 ? "−" : "+"}${text}`;
}

// Homepage, left side: every category at once, one sideways-scrolling row of key-asset cards, today's change only.
// Comparisons and full lists are on the category pages.
export function KeyMarkets({ groups, refDate }: { groups: (Group & { assets: AssetSummary[] })[]; refDate: string }) {
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <Section key={g.key} title={
          <Link href={`/${g.slug}`} className="group inline-flex items-center gap-1.5">
            {g.label}
            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
          </Link>
        }>
          <ScrollRow>
            {g.featured.map((s) => g.assets.find((a) => a.slug === s)).filter((a) => a !== undefined).map((a) => (
              <AssetCard key={a.slug} a={a} refDate={refDate} />
            ))}
          </ScrollRow>
        </Section>
      ))}
    </div>
  );
}

// One asset: name, price, today's change, 30-day chart; the whole card opens the asset page
function AssetCard({ a, refDate }: { a: AssetSummary; refDate: string }) {
  const v = a.daily_change;
  const up = (v ?? 0) >= 0;
  // exchange rates and the VIX: up is not "good", so no green/red
  const neutral = a.asset_class === "Currency" || a.asset_class === "Volatility";
  const color = neutral ? "text-muted-foreground" : changeColor(v);
  return (
    <Link href={`/assets/${a.slug}`} className="block w-44 shrink-0 snap-start">
      <Card className="h-full transition-shadow hover:shadow-md">
        <CardContent className="space-y-1">
          <div className="flex items-baseline justify-between gap-2 pb-1.5">
            {/* full name on hover, under the pointer like the browser's own label, after 150ms (the browser's own hover label takes about a second) */}
            <Tooltip trackCursorAxis="both">
              <TooltipTrigger delay={150} render={<span className="truncate text-sm font-semibold">{cardName(a.name)}</span>} />
              <TooltipContent side="bottom" align="start" sideOffset={18}>{a.name}</TooltipContent>
            </Tooltip>
            {/* only when this value is older than the site's date */}
            {a.last_date < refDate && (
              <span className="shrink-0 text-xs text-muted-foreground" title={`Last close ${a.last_date}`}>{shortDate(a.last_date)}</span>
            )}
          </div>
          <div className="text-xl font-bold tabular-nums">
            {formatPrice(a.price, a.asset_class)}
            {a.currency && <span className="ml-1 text-xs font-normal text-muted-foreground">{a.currency}</span>}
          </div>
          <div className={`text-sm font-medium tabular-nums ${color}`}>
            {v === null ? "—" : `${up ? "▲" : "▼"} ${formatChange(Math.abs(v), a.asset_class, false)}`}
            {v !== null && changePoints(a.price, v, a.asset_class) && (
              <span className="ml-3 font-normal text-muted-foreground">{changePoints(a.price, v, a.asset_class)}</span>
            )}
          </div>
          <div className="pt-2"><AreaSpark values={a.spark} height={50} neutral={neutral} /></div>
        </CardContent>
      </Card>
    </Link>
  );
}

// Card names drop "Yield"/"Spread" so they fit beside the date (the Bonds heading and the % make it clear);
// hovering shows the full name, and the asset page keeps it
function cardName(name: string) {
  return name.replace(/ (Yield|Spread)$/, "");
}

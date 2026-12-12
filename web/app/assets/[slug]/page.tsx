import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getAsset, getOverview } from "@/lib/data";
import { groupOf } from "@/lib/groups";
import { formatPrice, formatChange, changeColor } from "@/lib/format";
import { Page, TitleBar } from "@/components/layout";
import { Badge } from "@/components/ui/badge";
import { AssetCharts } from "@/components/asset-charts";

export function generateStaticParams() {
  return getOverview().assets.map((a) => ({ slug: a.slug }));
}

export default async function AssetPage({ params }: PageProps<"/assets/[slug]">) {
  const { slug } = await params;
  const a = getAsset(slug);
  const m = a.latest;

  // Where today's price sits between the 52-week low (0%) and high (100%)
  const rangePos = m.high_52w !== null && m.low_52w !== null && m.price !== null && m.high_52w > m.low_52w
    ? (m.price - m.low_52w) / (m.high_52w - m.low_52w) : null;

  const tiles: { label: string; value: string; color?: string }[] = [
    { label: "1 month", value: formatChange(m.mom, a.asset_class), color: changeColor(m.mom) },
    { label: "Year to date", value: formatChange(m.ytd, a.asset_class), color: changeColor(m.ytd) },
    { label: "1 year", value: formatChange(m.yoy, a.asset_class), color: changeColor(m.yoy) },
    { label: "Volatility (yearly)", value: formatChange(m.vol_30d, a.asset_class, false) },
    ...(["Yield", "Spread", "Volatility"].includes(a.asset_class) ? [] : [{ label: "Below peak", value: formatChange(m.drawdown, a.asset_class, false), color: changeColor(m.drawdown) }]),
  ];

  const group = groupOf(a.asset_class);
  const unit = a.currency ?? (a.asset_class === "Equity Index" ? "pts" : null);

  return (
    <Page>
      {/* the name on top; below it the price, then the key figures spread over the rest of the row
          (narrower screens: the figures get their own rows, with more space around them) */}
      <TitleBar>
        <Link href={`/${group.slug}`} aria-label={`Back to ${group.label}`} title={`Back to ${group.label}`}
          className="-ml-2 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{a.name}</h1>
        <Badge variant="secondary">{a.symbol}</Badge>
      </TitleBar>
      <AssetCharts history={a.history} assetClass={a.asset_class} header={
      <div className="flex flex-wrap items-end gap-x-16 gap-y-6 max-lg:mt-4 max-lg:gap-y-8 xl:flex-nowrap">
        <div className="flex shrink-0 items-baseline gap-3 tabular-nums">
          <span className="text-3xl font-semibold">
            {formatPrice(m.price, a.asset_class)}
            {unit && <span className="ml-1.5 text-base font-normal text-muted-foreground">{unit}</span>}
          </span>
          <span className={`text-base ${changeColor(m.daily_change)}`}>{formatChange(m.daily_change, a.asset_class)} today</span>
        </div>
        <dl className="grid basis-full grid-cols-3 lg:min-w-max lg:flex-1 lg:basis-0 gap-x-6 gap-y-3 max-lg:gap-y-5 sm:flex sm:flex-wrap sm:justify-between sm:gap-x-8 xl:flex-nowrap">
          {tiles.map((t) => (
            <div key={t.label}>
              <dt className="whitespace-nowrap text-sm text-muted-foreground">{t.label}</dt>
              <dd className={`text-xl font-semibold tabular-nums ${t.color ?? ""}`}>{t.value}</dd>
            </div>
          ))}
          <div className="min-w-0 sm:w-36">
            <dt className="whitespace-nowrap text-sm text-muted-foreground">52-week range</dt>
            <dd>
              <div className="mt-2 h-1.5 rounded-full bg-muted">
                {rangePos !== null && (
                  <div className="relative h-full">
                    <div className="absolute -top-1 h-3.5 w-1 rounded bg-foreground" style={{ left: `${rangePos * 100}%` }} />
                  </div>
                )}
              </div>
              <div className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground">
                <span>{formatPrice(m.low_52w, a.asset_class)}</span><span>{formatPrice(m.high_52w, a.asset_class)}</span>
              </div>
            </dd>
          </div>
        </dl>
      </div>
      } />
    </Page>
  );
}

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getOverview, referenceDate } from "@/lib/data";
import { GROUPS, byRegion } from "@/lib/groups";
import { Page, Section, Grid, Span, TitleBar } from "@/components/layout";
import { AssetTable } from "@/components/asset-table";
import { RankedBars } from "@/components/ranked-bars";
import { CompareChart } from "@/components/compare-chart";
import { Card, CardContent } from "@/components/ui/card";
import { compareSeries, LINE_COLORS } from "@/lib/compare";
import { YieldCurves, type CurveRow } from "@/components/market-panel";

export const dynamicParams = false;

const COL = "flex h-full flex-col space-y-0 gap-3"; // a chart column: title, then a card filling the row height

export function generateStaticParams() {
  return GROUPS.map((g) => ({ group: g.slug }));
}

export default async function GroupPage({ params }: PageProps<"/[group]">) {
  const { group: slug } = await params;
  const group = GROUPS.find((g) => g.slug === slug);
  if (!group) notFound();
  const { assets: all } = getOverview();
  const assets = all.filter((a) => group.classes.includes(a.asset_class)).sort(byRegion);

  // comparison chart: key assets on one scale (the spread is a difference, so it stays out)
  const keyAssets = group.featured.map((s) => assets.find((a) => a.slug === s)).filter((a) => a !== undefined).filter((a) => a.asset_class !== "Spread" && a.asset_class !== "Volatility");
  const asLevel = group.slug === "bonds"; // yields: show the level itself
  const series = keyAssets.map((a, i) => ({ slug: a.slug, name: a.name, color: LINE_COLORS[i % LINE_COLORS.length] }));

  // Bonds only: each country's yield curve (2, 5, 10 and 30 years)
  const countries = [["us", "US"], ["germany", "Germany"], ["uk", "UK"], ["japan", "Japan"]];
  const curves: CurveRow[] = [["2Y", "2-year"], ["5Y", "5-year"], ["10Y", "10-year"], ["30Y", "30-year"]].map(([maturity, term]) => ({
    maturity,
    ...Object.fromEntries(countries.map(([c]) => [c, all.find((a) => a.slug === `${c}-${term}-yield`)?.price ?? null])),
  }));
  const curveSeries = countries.map(([slug, name], i) => ({ slug, name, color: LINE_COLORS[i] }));

  return (
    <Page>
      <TitleBar below="mb-2!">
        <Link href="/" aria-label="Back to overview" title="Back to overview"
          className="-ml-2 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{group.label}</h1>
      </TitleBar>
      {/* charts side by side on wide screens, the full table below */}
      <Grid className="gap-x-6 gap-y-10">
        {group.key === "Bond" && (
          <Span cols={4}>
            <Section title="Yield curves" className={COL}>
              <Card className="flex-1">
                <CardContent className="space-y-3">
                  <YieldCurves rows={curves} series={curveSeries} />
                </CardContent>
              </Card>
            </Section>
          </Span>
        )}
        <Span cols={group.key === "Bond" ? 4 : 7}>
          <Section title={asLevel ? "Yields over the last month" : "Change over the last month"} className={COL}>
            <Card className="flex-1">
              <CardContent className="flex h-full flex-col gap-2">
                {group.key === "Currency" && (
                  <p className="text-xs text-muted-foreground">A pair rising means its first currency got stronger (USD/JPY up = stronger dollar).</p>
                )}
                <div className="h-80">
                  <CompareChart data={compareSeries(series.map((s) => s.slug), asLevel)} series={series} asLevel={asLevel} />
                </div>
              </CardContent>
            </Card>
          </Section>
        </Span>
        {/* yields move in points, not percent: ranked separately from funds */}
        <Span cols={group.key === "Bond" ? 4 : 5}>
          <RankedBars className={COL} assets={assets.filter((a) => !["Yield", "Spread", "Volatility"].includes(a.asset_class))} />
        </Span>
      </Grid>
      {/* wide screens (where the table fits without side-scrolling): the table title stops under the
          title line (137px) and its column names under that (137 + 44 = 181px); only the rows scroll on */}
      <Section title="Performance and risk" titleClassName="lg:sticky lg:top-[137px] lg:z-20 lg:-mx-1 lg:mb-0! lg:min-h-11 lg:bg-page lg:px-1 lg:pb-3">
        <AssetTable assets={assets} refDate={referenceDate(all)} />
      </Section>
    </Page>
  );
}

import { getOverview, referenceDate } from "@/lib/data";
import { GROUPS, CROSS_ASSET } from "@/lib/groups";
import { compareSeries, LINE_COLORS, type Period } from "@/lib/compare";
import { Page, Grid, Span } from "@/components/layout";
import { KeyMarkets } from "@/components/key-markets";
import { SidePanel } from "@/components/side-panel";
import { eventResults, upcomingEvents } from "@/lib/calendar";

export default function HomePage() {
  const { assets } = getOverview();
  const groups = GROUPS.map((g) => ({ ...g, assets: assets.filter((a) => g.classes.includes(a.asset_class)) }));

  const slugs = CROSS_ASSET.map((c) => c.slug);
  const crossData = Object.fromEntries(
    (["1W", "1M", "YTD"] as Period[]).map((p) => [p, compareSeries(slugs, false, p)]),
  ) as Record<Period, ReturnType<typeof compareSeries>>;

  const series = CROSS_ASSET.map((c, i) => ({ slug: c.slug, name: c.label, color: LINE_COLORS[i] }));

  return (
    <Page>
      <Grid className="gap-y-8 xl:-mb-5 xl:gap-x-12">
        <Span cols={12} className="xl:col-span-8 xl:pb-5">
          <KeyMarkets groups={groups} refDate={referenceDate(assets)} />
        </Span>
        {/* wide screens (from 1280px; narrower, the column would be too thin for a chart): on the right,
            pinned under the header (69px + 12px padding) so it never shifts, and one screen tall
            (20px left below; the grid reaches 20px into the page's bottom padding, so the panel is never pushed up at the end); narrower screens: on top */}
        <Span cols={12} className="order-first xl:order-none xl:col-span-4">
          {/* fixed to the screen (not sticky) so it stays still while the content bounces; it keeps its column's
              left edge, and its width is the 4-column span: (content width - 2 x 32px padding) / 3 - 32px */}
          <div className="relative space-y-6 xl:fixed xl:top-[81px] xl:flex xl:h-[calc(100dvh-101px)] xl:min-h-[560px] xl:w-[calc((min(100%,1440px)-64px)/3-32px)] xl:flex-col xl:gap-3 xl:space-y-0">
            {/* events from today (the site is rebuilt daily), so past events drop off */}
            <SidePanel cross={crossData} crossSeries={series} events={upcomingEvents(new Date().toISOString().slice(0, 10), Infinity)} results={eventResults()} />
          </div>
        </Span>
      </Grid>
    </Page>
  );
}

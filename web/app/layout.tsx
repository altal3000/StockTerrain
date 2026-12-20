import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Container } from "@/components/layout";
import { getOverview, referenceDate } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { groupOf, GROUPS } from "@/lib/groups";
import { Search } from "@/components/search";
import { Nav } from "@/components/nav";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "StockTerrain",
  description: "Daily market overview: indices, commodities, crypto, bonds and stocks",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const { assets } = getOverview();
  const lastDate = referenceDate(assets);
  const searchItems = assets.map((a) => ({ slug: a.slug, name: a.name, symbol: a.symbol, group: groupOf(a.asset_class).label }));
  const navItems = GROUPS.map((g) => ({ slug: g.slug, label: g.label }));
  const assetGroups = Object.fromEntries(assets.map((a) => [a.slug, groupOf(a.asset_class).slug]));
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-page">
        {/* fixed, not sticky: stays still while the page content bounces at the ends of a scroll */}
        <header className="fixed inset-x-0 top-0 z-50 border-b border-border/50 bg-background/95 backdrop-blur">
          <Container className="py-4">
            {/* name, the asset types (wide screens), then on the right the search and the date */}
            {/* wide screens: the asset types sit centred in the space between the name and the search */}
            {/* phones and tablets: the date sits next to the name, and the search is a button on the right that opens leftwards over the date */}
            <div className="flex items-center gap-4 lg:gap-6">
              <Link href="/" className="shrink-0 text-lg font-semibold tracking-tight">StockTerrain</Link>
              <Nav items={navItems} assetGroups={assetGroups} className="hidden flex-1 items-center justify-center gap-1 lg:flex xl:gap-3" />
              {/* phones and tablets: the space after the name, which the opened search covers; from 1024px its children join the row */}
              <div className="relative flex min-w-0 flex-1 items-center gap-4 lg:contents">
              <span className="min-w-0 flex-1 truncate text-right text-sm text-muted-foreground lg:hidden">{formatDate(lastDate)}</span>
              {/* from 1280px: as wide as the home page's right column (a third of the 12-column grid, minus its 48px gap),
                    so the search box starts where the cross-asset panel does */}
                <div className="ml-auto flex shrink-0 items-center justify-end gap-4 lg:ml-0 xl:w-[calc(100%/3-32px)]">
                <div className="lg:w-64 xl:w-auto xl:flex-1"><Search items={searchItems} /></div>
                <span className="hidden shrink-0 text-sm text-muted-foreground xl:block">Close on {formatDate(lastDate)}</span>
              </div>
              </div>
            </div>
            {/* phones and tablets: the asset types get their own row under the name, scrolling sideways if needed (adds 44px to the header) */}
            <Nav items={navItems} assetGroups={assetGroups} fade
              className="-mx-6 mt-3 flex gap-1 overflow-x-auto px-6 [scrollbar-width:none] lg:hidden" />
          </Container>
        </header>
        <main className="flex-1 pt-[125px] pb-10 lg:pt-[81px]"><Container>{children}</Container></main>
      </body>
    </html>
  );
}

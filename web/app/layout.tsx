import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Container } from "@/components/layout";
import { getOverview, referenceDate } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { groupOf } from "@/lib/groups";
import { Search } from "@/components/search";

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
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-page">
        {/* fixed, not sticky: stays still while the page content bounces at the ends of a scroll */}
        <header className="fixed inset-x-0 top-0 z-50 border-b border-border/50 bg-background/95 backdrop-blur">
          <Container className="py-4">
            <div className="flex items-center justify-between gap-4">
              <Link href="/" className="shrink-0 text-lg font-semibold tracking-tight">StockTerrain</Link>
              <Search items={searchItems} />
              <span className="hidden shrink-0 text-sm text-muted-foreground sm:block">Close on {formatDate(lastDate)}</span>
            </div>
          </Container>
        </header>
        <main className="flex-1 pt-[81px] pb-10"><Container>{children}</Container></main>
      </body>
    </html>
  );
}

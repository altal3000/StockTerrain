// Asset groups: display order, page address, and the key assets on the homepage (a row that scrolls sideways).
// Up to 8 per category. Rules: indices = main benchmarks of the US, Europe, UK, Japan, China, Hong Kong, India,
// plus the VIX next to the S&P 500 (read together);
// stocks = 8 largest by market value;
// commodities = precious metals, oil (both benchmarks), gas, industrial metal, agriculture; crypto = 8 largest coins (stablecoins excluded);
// bonds = US yields short to long, the 2s10s spread, then Germany, UK, Japan 10-year; currencies = the dollar and the most traded pairs.
export type Group = { key: string; label: string; slug: string; classes: string[]; featured: string[] };

export const GROUPS: Group[] = [
  { key: "Equity Index", classes: ["Equity Index", "Volatility"], label: "Indices", slug: "indices",
    featured: ["sp-500", "vix", "nasdaq-100", "euro-stoxx-50", "ftse-100", "nikkei-225", "shanghai-composite", "hang-seng", "nifty-50"] },
  { key: "Stock", classes: ["Stock"], label: "Stocks", slug: "stocks",
    featured: ["apple", "alphabet", "nvidia", "microsoft", "amazon", "tsmc", "tesla", "meta"] },
  { key: "Commodity", classes: ["Commodity"], label: "Commodities", slug: "commodities",
    featured: ["gold", "silver", "platinum", "brent-oil", "wti-oil", "natural-gas", "copper", "wheat"] },
  { key: "Crypto", classes: ["Crypto"], label: "Crypto", slug: "crypto",
    featured: ["btc", "eth", "xrp", "bnb", "solana", "dogecoin", "tron", "cardano"] },
  { key: "Bond", classes: ["Yield", "Spread", "Bond"], label: "Bonds", slug: "bonds",
    featured: ["us-3-month-yield", "us-2-year-yield", "us-10-year-yield", "us-30-year-yield", "us-2s10s-spread", "germany-10-year-yield", "uk-10-year-yield", "japan-10-year-yield"] },
  { key: "Currency", classes: ["Currency"], label: "Currencies", slug: "currencies",
    featured: ["us-dollar-index", "eur-usd", "usd-jpy", "gbp-usd", "usd-cny", "usd-chf", "aud-usd", "usd-inr"] },
];

export const REGIONS = ["Americas", "Europe", "Asia-Pacific", "Middle East & Africa", "Global"];

export const groupOf = (assetClass: string) => GROUPS.find((g) => g.classes.includes(assetClass))!;

// Yields first (US short to long, the spread, then other countries), then bond funds
const YIELDS = ["us-3-month-yield", "us-2-year-yield", "us-5-year-yield", "us-10-year-yield", "us-30-year-yield",
  "us-2s10s-spread", "germany-10-year-yield", "uk-10-year-yield", "japan-10-year-yield"];
const yieldRank = (slug: string) => (YIELDS.includes(slug) ? YIELDS.indexOf(slug) : YIELDS.length);

// Stable order inside a group: by region, then name
export function byRegion<T extends { region: string; name: string; slug: string }>(a: T, b: T) {
  return REGIONS.indexOf(a.region) - REGIONS.indexOf(b.region) || yieldRank(a.slug) - yieldRank(b.slug) || a.name.localeCompare(b.name);
}

// Cross-asset chart on the homepage: one benchmark per category
export const CROSS_ASSET = [
  { slug: "world-stocks-msci-acwi", label: "World stocks" },
  { slug: "us-treasuries-7-10y", label: "US Treasuries" },
  { slug: "gold", label: "Gold" },
  { slug: "brent-oil", label: "Oil (Brent)" },
  { slug: "btc", label: "Bitcoin" },
  { slug: "us-dollar-index", label: "US dollar" },
];

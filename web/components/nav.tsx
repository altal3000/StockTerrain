"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// The asset types in the header: one click to any category from any page.
// The current one is highlighted (on an asset page, the asset's own category).
export function Nav({ items, assetGroups }: {
  items: { slug: string; label: string }[];
  assetGroups: Record<string, string>; // asset slug -> its category slug
}) {
  const path = usePathname();
  const current = path.startsWith("/assets/") ? assetGroups[path.split("/")[2]] : path.split("/")[1];
  return (
    <nav className="hidden flex-1 items-center justify-center gap-1 lg:flex xl:gap-3">
      {items.map((g) => (
        <Link key={g.slug} href={`/${g.slug}`} aria-current={g.slug === current ? "page" : undefined}
          className={`rounded-md px-3 py-1.5 text-sm transition-colors hover:bg-muted hover:text-foreground ${
            g.slug === current ? "bg-muted font-medium text-foreground" : "text-muted-foreground"}`}>
          {g.label}
        </Link>
      ))}
    </nav>
  );
}

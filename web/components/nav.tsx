"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// The asset types in the header: one click to any category from any page.
// The current one is highlighted (on an asset page, the asset's own category).
// className: where and how the row shows (the header line on wide screens, its own sideways-scrolling row on phones)
// fade: the links soften towards a side where more are hidden (the sideways row)
export function Nav({ items, assetGroups, className, fade = false }: {
  className: string;
  fade?: boolean;
  items: { slug: string; label: string }[];
  assetGroups: Record<string, string>; // asset slug -> its category slug
}) {
  const path = usePathname();
  const current = path.startsWith("/assets/") ? assetGroups[path.split("/")[2]] : path.split("/")[1];
  // phones: if the current category is off-screen in the sideways row, scroll it into the middle
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current, link = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && link) nav.scrollLeft = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
  }, [current]);
  // starts with the right side faded, so it arrives with the page; the measurement then corrects it
  const [hidden, setHidden] = useState({ left: false, right: true });
  useEffect(() => {
    if (!fade) return;
    const el = ref.current!;
    const update = () => setHidden({ left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, [fade]);
  // a hidden side: links are gone by the page margin (24px) and fully shown 48px further in
  const l = hidden.left ? 24 : 0, r = hidden.right ? 24 : 0;
  const mask = fade ? `linear-gradient(to right, transparent ${l}px, #000 ${l * 3}px, #000 calc(100% - ${r * 3}px), transparent calc(100% - ${r}px))` : undefined;
  return (
    <nav ref={ref} className={className} style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}>
      {items.map((g) => (
        <Link key={g.slug} href={`/${g.slug}`} aria-current={g.slug === current ? "page" : undefined}
          className={`shrink-0 rounded-md px-3 py-1.5 text-sm transition-colors hover:bg-muted hover:text-foreground ${
            g.slug === current ? "bg-muted font-medium text-foreground" : "text-muted-foreground"}`}>
          {g.label}
        </Link>
      ))}
    </nav>
  );
}

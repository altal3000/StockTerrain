"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

export type SearchItem = { slug: string; name: string; symbol: string; group: string };

// Header search: type a name or symbol, pick with mouse or arrow keys + Enter. "/" focuses it.
export function Search({ items }: { items: SearchItem[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const score = (i: SearchItem) => {
      const name = i.name.toLowerCase(), sym = i.symbol.toLowerCase();
      if (name.startsWith(q) || sym.startsWith(q)) return 0;
      // word starts, also with hyphens dropped ("10y" finds "10-Year")
      const words = name.split(/[\s(/]+/).flatMap((w) => [w, ...w.split("-"), w.replace(/-/g, "")]);
      if (words.some((w) => w.startsWith(q))) return 1;
      if (name.includes(q) || sym.includes(q) || i.group.toLowerCase().startsWith(q)) return 2;
      return 9;
    };
    return items.map((i) => ({ i, s: score(i) })).filter((x) => x.s < 9)
      .sort((a, b) => a.s - b.s || a.i.name.localeCompare(b.i.name)).slice(0, 8).map((x) => x.i);
  }, [query, items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === "/" && !typing) { e.preventDefault(); input.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // phones: dragging the page (outside the header) closes the open search, so the box shrinks back
  // (touch, not the scroll event: the on-screen keyboard opening scrolls the page by itself)
  useEffect(() => {
    const onTouch = (e: TouchEvent) => {
      if (document.activeElement === input.current && !(e.target as Element).closest("header")) input.current?.blur();
    };
    window.addEventListener("touchmove", onTouch, { passive: true });
    return () => window.removeEventListener("touchmove", onTouch);
  }, []);

  // the "( / )" keyboard-shortcut hint only where there is a keyboard and mouse, not on phones and tablets
  const hint = useSyncExternalStore(() => () => {}, () => !matchMedia("(hover: none)").matches, () => true);

  const go = (item: SearchItem) => {
    router.push(`/assets/${item.slug}`);
    setQuery(""); setOpen(false); input.current?.blur();
  };

  return (
    <div className="relative w-full max-w-md">
      <input ref={input} value={query} placeholder={hint ? "Search assets…  ( / )" : "Search assets…"} aria-label="Search assets"
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && results[active]) go(results[active]);
          if (e.key === "Escape") { setQuery(""); input.current?.blur(); }
        }}
        className="h-9 w-full rounded-md border bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring/40" />
      {open && query.trim() && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-md border bg-background shadow-lg">
          {results.length === 0 ? (
            <div className="px-3 py-2 text-sm text-muted-foreground">No assets found</div>
          ) : results.map((r, i) => (
            <button key={r.slug} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(r)}
              onMouseEnter={() => setActive(i)}
              className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${i === active ? "bg-muted" : ""}`}>
              <span className="truncate">{r.name} <span className="text-muted-foreground">{r.symbol}</span></span>
              <span className="shrink-0 text-xs text-muted-foreground">{r.group}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

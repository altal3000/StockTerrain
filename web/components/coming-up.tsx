"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { MarketEvent } from "@/lib/calendar";

const SHORT = 3; // events shown when collapsed

const day = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function Rows({ events }: { events: MarketEvent[] }) {
  return (
    <ul className="divide-y text-sm">
      {events.map((e) => (
        <li key={e.date + e.region + e.event} className="flex items-baseline gap-3 py-1">
          <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{day(e.date)}</span>
          <span className="w-20 shrink-0 text-muted-foreground">{e.region}</span>
          <span className="sm:truncate">{e.event}</span>
        </li>
      ))}
    </ul>
  );
}

// onClick: the title itself also opens / closes the list
function Header({ action, onClick }: { action?: React.ReactNode; onClick?: () => void }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-4">
      <h2 className="text-base font-semibold">
        {onClick ? <button type="button" onClick={onClick} className="cursor-pointer text-left">Coming up</button> : "Coming up"}
      </h2>
      {action}
    </div>
  );
}

const TITLE_ROW = 42; // the cross-asset title row (32px) + gap (12px), minus 2px to cover the chart card's edge
const PHONE_MAX = 400; // narrower screens: the open list grows downward up to this height, then scrolls

// Homepage: the next scheduled events that tend to move markets.
// Wide screens: the panel is pinned to the column's bottom; the expand button slides its top edge
// up to just under the cross-asset title, covering the chart; the list then scrolls through all
// upcoming events. An invisible 3-row copy keeps the list's normal place (and size) in the column.
// Narrower screens: the list grows downward instead.
export function ComingUp({ events, open, setOpen }: {
  events: MarketEvent[]; open: boolean; setOpen: (open: boolean) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ panel: 155, rows: 86 }); // collapsed panel and 3-row heights

  useLayoutEffect(() => {
    const measure = () => {
      const ul = list.current?.querySelector("ul");
      if (!ul) return;
      const last = ul.children[Math.min(SHORT, ul.children.length) - 1] as HTMLElement;
      const rows = Math.ceil(last.getBoundingClientRect().bottom - ul.getBoundingClientRect().top);
      setSize({ panel: holder.current?.offsetHeight || 155, rows });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [events]);

  // closing brings the list back to the first events;
  // narrower screens: opening scrolls the page just enough to show the whole list (once it has grown, 300ms)
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) { list.current?.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (matchMedia("(min-width: 1280px)").matches) return;
    const t = setTimeout(() => {
      const over = section.current!.getBoundingClientRect().bottom - (innerHeight - 16);
      if (over > 0) scrollBy({ top: over, behavior: "smooth" });
    }, 320);
    return () => clearTimeout(t);
  }, [open]);

  if (!events.length) return null;
  const more = events.length > SHORT;
  const Icon = open ? ChevronsDownUp : ChevronsUpDown;

  return (
    <section ref={section}>
      {/* keeps the collapsed size in the column on wide screens */}
      <div ref={holder} aria-hidden className="invisible hidden space-y-3 xl:block">
        <Header action={<span className="size-8" />} />
        <Card size="sm"><CardContent><Rows events={events.slice(0, SHORT)} /></CardContent></Card>
      </div>

      {/* the real list; wide screens: its top slides between "3 rows above the bottom" and "under the chart title" */}
      <div className={`space-y-3 xl:absolute xl:-inset-x-1 xl:bottom-0 xl:z-10 xl:flex xl:flex-col xl:space-y-0 xl:gap-3 xl:px-1 xl:transition-[top] xl:duration-300 xl:ease-out ${open ? "xl:bg-page" : ""}`}
        style={{ top: open ? TITLE_ROW : `calc(100% - ${size.panel}px)` }}>
        <Header onClick={more ? () => setOpen(!open) : undefined} action={more && (
          <button type="button" onClick={() => setOpen(!open)} aria-label={open ? "Collapse the list" : "Show all upcoming events"}
            title={open ? "Collapse" : "Show all"}
            className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
            <Icon className="size-4" />
          </button>
        )} />
        <Card size="sm" className="xl:min-h-0 xl:flex-1">
          <CardContent className="xl:flex xl:min-h-0 xl:flex-1 xl:flex-col">
            <div ref={list}
              className={`transition-[max-height] duration-300 ease-out xl:max-h-none! xl:min-h-0 xl:flex-1 ${open ? "overflow-y-auto" : "overflow-hidden"}`}
              style={{ maxHeight: open ? PHONE_MAX : size.rows }}>
              <Rows events={events} />
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

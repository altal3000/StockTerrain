"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { EventResult, MarketEvent } from "@/lib/calendar";

const SHORT = 3; // events shown when collapsed

const day = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

type Row = MarketEvent & { result?: string };

const shortDay = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

// results: one line, so names are short and carry the region ("UK inflation", "Euro GDP");
// rate decisions name the bank ("Fed rate")
function shortName(e: MarketEvent) {
  if (e.event.includes("rate decision")) return e.event.replace(" decision", "");
  const region = e.region === "Euro area" ? "Euro" : e.region;
  const what = e.event.startsWith("Inflation") ? "inflation" : e.event.startsWith("GDP") ? "GDP" : e.event.startsWith("Jobs") ? "jobs" : e.event;
  return `${region} ${what}`;
}

function Rows({ events }: { events: Row[] }) {
  return (
    <ul className="divide-y text-sm">
      {events.map((e) => (
        <li key={e.date + e.region + e.event} className="flex items-baseline gap-3 py-1">
          {e.result ? (<>
            <span className="w-12 shrink-0 tabular-nums text-muted-foreground">{shortDay(e.date)}</span>
            <span className="min-w-0 truncate">{shortName(e)}</span>
            <span className="ml-auto shrink-0 font-medium tabular-nums">{e.result}</span>
          </>) : (<>
            <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{day(e.date)}</span>
            <span className="w-20 shrink-0 text-muted-foreground">{e.region}</span>
            <span className="sm:truncate">{e.event}</span>
          </>)}
        </li>
      ))}
    </ul>
  );
}

type Tab = "upcoming" | "results";
const TABS: [Tab, string][] = [["upcoming", "Coming up"], ["results", "Results"]];

// the title is two tabs: upcoming events, and the results of past ones
function Header({ action, tab, setTab }: { action?: React.ReactNode; tab: Tab; setTab?: (t: Tab) => void }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-4">
      <h2 role="tablist" className="flex gap-5 text-base font-semibold">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab?.(id)}
            className={`cursor-pointer ${tab === id ? "" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>
        ))}
      </h2>
      {action}
    </div>
  );
}

const TITLE_ROW = 42; // the cross-asset title row (32px) + gap (12px), minus 2px to cover the chart card's edge
const PHONE_MAX = 400; // narrower screens: the open list grows downward up to this height, then scrolls

// Homepage: the next scheduled events that tend to move markets, and (second tab) the results of past ones.
// Wide screens: the panel is pinned to the column's bottom; the expand button slides its top edge
// up to just under the cross-asset title, covering the chart; the list then scrolls through all
// upcoming events. An invisible 3-row copy keeps the list's normal place (and size) in the column.
// Narrower screens: the list grows downward instead.
export function ComingUp({ events, results, open, setOpen }: {
  events: MarketEvent[]; results: EventResult[]; open: boolean; setOpen: (open: boolean) => void;
}) {
  const [tab, setTab] = useState<Tab>("upcoming");
  const rows: Row[] = tab === "upcoming" ? events : results;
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
  }, [rows]);

  // closing brings the list back to the first events;
  // narrower screens: opening scrolls the page just enough to show the whole list (once it has grown, 300ms)
  const section = useRef<HTMLElement>(null);
  // switching tabs starts the list from its top
  useEffect(() => { list.current?.scrollTo({ top: 0 }); }, [tab]);

  useEffect(() => {
    if (!open) { list.current?.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (matchMedia("(min-width: 1280px)").matches) return;
    const t = setTimeout(() => {
      const over = section.current!.getBoundingClientRect().bottom - (innerHeight - 16);
      if (over > 0) scrollBy({ top: over, behavior: "smooth" });
    }, 320);
    return () => clearTimeout(t);
  }, [open]);

  if (!events.length && !results.length) return null;
  // results: the list can always be opened, as the sources line shows only then
  const more = rows.length > SHORT || (tab === "results" && rows.length > 0);
  const Icon = open ? ChevronsDownUp : ChevronsUpDown;

  return (
    <section ref={section}>
      {/* keeps the collapsed size in the column on wide screens */}
      <div ref={holder} aria-hidden className="invisible hidden space-y-3 xl:block">
        <Header tab={tab} action={<span className="size-8" />} />
        <Card size="sm"><CardContent><Rows events={rows.slice(0, SHORT)} /></CardContent></Card>
      </div>

      {/* the real list; wide screens: its top slides between "3 rows above the bottom" and "under the chart title" */}
      <div className={`space-y-3 xl:absolute xl:-inset-x-1 xl:bottom-0 xl:z-10 xl:flex xl:flex-col xl:space-y-0 xl:gap-3 xl:px-1 xl:transition-[top] xl:duration-300 xl:ease-out ${open ? "xl:bg-page" : ""}`}
        style={{ top: open ? TITLE_ROW : `calc(100% - ${size.panel}px)` }}>
        <Header tab={tab} setTab={setTab} action={more && (
          <button type="button" onClick={() => setOpen(!open)} aria-label={open ? "Collapse the list" : "Show the whole list"}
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
              {rows.length ? <Rows events={rows} />
                : <p className="py-1 text-sm text-muted-foreground">{tab === "results" ? "No results yet" : "No upcoming events"}</p>}
            </div>
          </CardContent>
        </Card>
        {/* the opened results list: where the results come from, and the credit e-Stat's terms ask for */}
        {open && tab === "results" && (
          <p className="text-xs text-muted-foreground">
            Sources: central banks and national statistics offices. This service uses API functions from e-Stat,
            however its contents are not guaranteed by government.
          </p>
        )}
      </div>
    </section>
  );
}

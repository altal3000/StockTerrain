"use client";

import { useState } from "react";
import { MarketPanel } from "@/components/market-panel";
import { ComingUp } from "@/components/coming-up";
import type { ComparePoint, Period } from "@/lib/compare";
import type { MarketEvent } from "@/lib/calendar";

// Homepage right column: the cross-asset chart, and the events list under it.
// Opening the list (its icon or title) slides it over the chart, and the chart fades out;
// clicking the chart title, or the icon again, brings the chart back.
export function SidePanel({ cross, crossSeries, events }: {
  cross: Partial<Record<Period, ComparePoint[]>>; crossSeries: { slug: string; name: string; color: string }[];
  events: MarketEvent[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <MarketPanel cross={cross} crossSeries={crossSeries} hidden={open} onTitleClick={() => setOpen(false)} />
      <ComingUp events={events} open={open} setOpen={setOpen} />
    </>
  );
}

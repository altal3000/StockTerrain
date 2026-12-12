"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Phones and tablets: the table scrolls sideways, which stops its column names sticking to the page.
// So they get their own copy (head) that does stick, and follows the rows' sideways scroll.
// A fade on the right shows more columns are hidden there; it is on from the start, so it arrives with the page.
export function TableScroll({ head, children }: { head: ReactNode; children: ReactNode }) {
  const top = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(true);
  useEffect(() => {
    const from = body.current!.querySelector<HTMLElement>("[data-slot=table-container]")!;
    const to = top.current!.querySelector<HTMLElement>("[data-slot=table-container]")!;
    const sync = () => {
      to.scrollLeft = from.scrollLeft;
      setMore(from.scrollLeft + from.clientWidth < from.scrollWidth - 1);
    };
    sync();
    from.addEventListener("scroll", sync, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(from);
    return () => { from.removeEventListener("scroll", sync); ro.disconnect(); };
  }, []);
  const fade = more ? "max-lg:[mask-image:linear-gradient(to_left,transparent,#000_48px)]" : "";
  return (
    <>
      <div ref={top} className="sticky top-[217px] z-10 bg-card shadow-[inset_0_-1px_0_var(--border)] lg:hidden [&_[data-slot=table-container]]:overflow-hidden">
        <div className={fade}>{head}</div>
      </div>
      <div ref={body} className={fade}>{children}</div>
    </>
  );
}

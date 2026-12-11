"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// A row of cards that scrolls sideways. A soft fade appears on a side only when cards are hidden there.
export function ScrollRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // starts with the right fade on, so it arrives with the page (every row has more cards than fit);
  // the measurement then corrects it if needed, without the fade-in animation
  const [hidden, setHidden] = useState({ left: false, right: true });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = ref.current!;
    const update = () => setHidden({
      left: el.scrollLeft > 1,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
    });
    update();
    requestAnimationFrame(() => setReady(true));
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, []);

  return (
    <div className="relative">
      {/* inner padding (offset by negative margins) leaves room for the cards' hover shadow,
          which a scrolling box would otherwise cut off */}
      <div ref={ref} className="-mx-2 -my-3 flex snap-x scroll-px-2 gap-3 overflow-x-auto px-2 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      <div className={`pointer-events-none absolute inset-y-0 -left-2 w-16 bg-gradient-to-r from-page to-transparent ${ready ? "transition-opacity" : ""} ${hidden.left ? "opacity-100" : "opacity-0"}`} />
      <div className={`pointer-events-none absolute inset-y-0 -right-2 w-16 bg-gradient-to-l from-page to-transparent ${ready ? "transition-opacity" : ""} ${hidden.right ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}

// Layout system: every page is Page > Section > Grid > Span.
// Rules: page width up to 1440px; 40px between sections; 16px gap inside grids;
// a 12-column grid that stacks on phones. Change a rule here, it changes everywhere.
import type { ReactNode } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1440px] px-6 lg:px-8 ${className}`}>{children}</div>;
}

// A page's title line (back arrow, name): fixed under the site header (113px on phones and tablets, 69px from 1024px), so it stays still even while the
// page content bounces at the ends of a scroll. The placeholder keeps its 60px in the page
// (12px above, 32px line, 16px below), and the background spans the full width so nothing shows beside it.
// below: extra space under it, e.g. "mb-2!" (the page's own section gap is switched off here)
export function TitleBar({ below = "mb-0!", children }: { below?: string; children: ReactNode }) {
  return (
    <div className={`-mt-3 h-[60px] ${below}`}>
      <div className="fixed inset-x-0 top-[113px] z-30 lg:top-[69px] bg-page">
        <Container className="flex items-center gap-2 pt-3 pb-4">{children}</Container>
      </div>
    </div>
  );
}

// Page frame: optional back link, title + one-line subtitle, optional block on the right
export function Page({ title, subtitle, back, aside, children }: {
  title?: ReactNode; subtitle?: ReactNode; back?: { href: string; label: string }; aside?: ReactNode; children: ReactNode;
}) {
  return (
    <div className="space-y-10">
      {(title || back) && <div className="space-y-2">
        {back && <Link href={back.href} className="text-sm text-muted-foreground hover:text-foreground">← {back.label}</Link>}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            {title && <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>}
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {aside}
        </div>
      </div>}
      {children}
    </div>
  );
}

// Section: small heading, optional control on the right, then content
export function Section({ title, action, className = "", titleClassName = "", children }: {
  title?: ReactNode; action?: ReactNode; className?: string; titleClassName?: string; children: ReactNode;
}) {
  return (
    <section className={`space-y-3 ${className}`}>
      {(title || action) && (
        <div className={`flex min-h-8 items-center justify-between gap-4 ${titleClassName}`}>
          {title ? <h2 className="text-base font-semibold">{title}</h2> : <span />}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Grid({ className = "gap-4", children }: { className?: string; children: ReactNode }) {
  return <div className={`grid grid-cols-12 ${className}`}>{children}</div>;
}

// Share of the 12-column row on large screens; smaller screens stack sensibly
// (min-w-0 lets wide content, like a scrolling row, stay inside its column)
const SPANS = {
  2: "col-span-6 md:col-span-4 lg:col-span-2",   // 6 per row: small tiles
  3: "col-span-6 lg:col-span-3",                 // 4 per row
  4: "col-span-12 lg:col-span-4",                // a third
  5: "col-span-12 lg:col-span-5",
  7: "col-span-12 lg:col-span-7",
  8: "col-span-12 lg:col-span-8",                // two thirds
  6: "col-span-12 lg:col-span-6",                // half width
  12: "col-span-12",                             // full width
} as const;

export function Span({ cols, className = "", children }: { cols: keyof typeof SPANS; className?: string; children: ReactNode }) {
  return <div className={`min-w-0 ${SPANS[cols]} ${className}`}>{children}</div>;
}

// Small figure tile: label on top, value below
export function StatTile({ label, value, valueClass = "", children }: {
  label: string; value?: ReactNode; valueClass?: string; children?: ReactNode;
}) {
  return (
    <Card size="sm" className="h-full">
      <CardContent>
        <div className="text-xs text-muted-foreground">{label}</div>
        {value !== undefined && <div className={`text-lg font-semibold tabular-nums ${valueClass}`}>{value}</div>}
        {children}
      </CardContent>
    </Card>
  );
}

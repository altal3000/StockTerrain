import Link from "next/link";
import type { AssetSummary } from "@/lib/data";
import { REGIONS } from "@/lib/groups";
import { formatPrice, formatPct, formatChange, changeColor, shortDate } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sparkline } from "@/components/sparkline";

const CHANGE_COLUMNS = [
  { key: "daily_change", label: "1D" },
  { key: "mom", label: "1M" },
  { key: "ytd", label: "YTD" },
  { key: "yoy", label: "1Y" },
] as const;

// Full list of one group, split by region
export function AssetTable({ assets, refDate }: { assets: AssetSummary[]; refDate: string }) {
  const regions = REGIONS.filter((r) => assets.some((a) => a.region === r));
  return (
    // wide screens: nothing here may clip or scroll (that would stop the column names sticking to the page)
    <Card className="lg:overflow-visible lg:[&_[data-slot=table-container]]:overflow-visible">
      <CardContent>
        <Table>
          <TableHeader className="lg:sticky lg:top-[173px] lg:z-10 lg:bg-card lg:shadow-[inset_0_-1px_0_var(--border)]">
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead />
              {CHANGE_COLUMNS.map((c) => <TableHead key={c.key} className="text-right">{c.label}</TableHead>)}
              <TableHead className="text-right">Volatility</TableHead>
              <TableHead className="text-right">Below peak</TableHead>
              <TableHead className="text-right">30 days</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {regions.flatMap((region) => [
              regions.length > 1 && (
                <TableRow key={region} className="hover:bg-transparent">
                  <TableCell colSpan={11} className="pt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {region}
                  </TableCell>
                </TableRow>
              ),
              ...assets.filter((a) => a.region === region).map((a) => (
                <TableRow key={a.slug} className="group">
                  <TableCell>
                    <Link href={`/assets/${a.slug}`} className="font-medium group-hover:underline">{a.name}</Link>
                    <div className="text-xs text-muted-foreground">{a.symbol}{a.last_date < refDate && ` · ${shortDate(a.last_date)}`}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatPrice(a.price, a.asset_class)}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {a.currency ?? (a.asset_class === "Currency" ? "rate" : a.asset_class === "Yield" || a.asset_class === "Spread" ? "" : "pts")}
                  </TableCell>
                  {CHANGE_COLUMNS.map((c) => (
                    <TableCell key={c.key} className={`text-right tabular-nums ${changeColor(a[c.key])}`}>{formatChange(a[c.key], a.asset_class)}</TableCell>
                  ))}
                  <TableCell className="text-right tabular-nums">{formatChange(a.vol_30d, a.asset_class, false)}</TableCell>
                  <TableCell className={`text-right tabular-nums ${changeColor(a.drawdown)}`}>{formatPct(a.drawdown, false)}</TableCell>
                  <TableCell className="text-right"><div className="flex justify-end"><Sparkline values={a.spark} /></div></TableCell>
                </TableRow>
              )),
            ])}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

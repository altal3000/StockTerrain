import fs from "node:fs";
import path from "node:path";

// Scheduled market-moving events (central bank decisions, inflation, jobs, GDP),
// kept by hand in content/events.csv from the official calendars listed there.
export type MarketEvent = { date: string; region: string; event: string };

export function upcomingEvents(from: string, count = 5): MarketEvent[] {
  const text = fs.readFileSync(path.join(process.cwd(), "content", "events.csv"), "utf8");
  return text
    .split("\n")
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("date,"))
    .map((l) => {
      const [date, region, event] = l.split(",");
      return { date, region, event };
    })
    .filter((e) => e.date >= from)
    .slice(0, count);
}

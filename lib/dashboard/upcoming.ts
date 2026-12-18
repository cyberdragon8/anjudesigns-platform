import { addDays } from "@/lib/reports/periods";

// What is coming up in the next fortnight, for the dashboard. Pure, so it can be tested: the queries collect the
// dates, and this keeps those inside the window, puts them in date order and names each day.

export type UpcomingKind = "target" | "start" | "invoice" | "bill" | "delivery" | "signature" | "sample";

export type UpcomingEvent = { id: string; kind: UpcomingKind; on: string; title: string; detail: string; href: string };

const order: UpcomingKind[] = ["target", "delivery", "invoice", "bill", "signature", "start", "sample"];

export const upcomingLabels: Record<UpcomingKind, string> = {
  target: "Target Date",
  start: "Project Starts",
  invoice: "Invoice Due",
  bill: "Bill Due",
  delivery: "Expected Delivery",
  signature: "Signing Link Expires",
  sample: "Sample Due Back",
};

const weekday = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

// "Today", "Tomorrow", or "Mon 21 Dec".
export function dayLabel(on: string, today: string) {
  if (on === today) return "Today";
  if (on === addDays(today, 1)) return "Tomorrow";
  return weekday.format(new Date(`${on}T00:00:00Z`)).replace(",", "");
}

// Events from today to the given number of days ahead, soonest first, grouped by day.
export function upcoming(events: UpcomingEvent[], today: string, days = 14): { on: string; label: string; events: UpcomingEvent[] }[] {
  const end = addDays(today, days);
  const inside = events.filter((e) => e.on >= today && e.on <= end).sort((a, b) => a.on.localeCompare(b.on) || order.indexOf(a.kind) - order.indexOf(b.kind) || a.title.localeCompare(b.title));
  const groups: { on: string; label: string; events: UpcomingEvent[] }[] = [];
  for (const e of inside) {
    const last = groups[groups.length - 1];
    if (last?.on === e.on) last.events.push(e);
    else groups.push({ on: e.on, label: dayLabel(e.on, today), events: [e] });
  }
  return groups;
}

// The first few events, keeping their day groups, so a panel stays a sensible height. Says how many were left out.
export function firstEvents(groups: ReturnType<typeof upcoming>, max: number) {
  const out: ReturnType<typeof upcoming> = [];
  let shown = 0;
  for (const g of groups) {
    if (shown >= max) break;
    const events = g.events.slice(0, max - shown);
    shown += events.length;
    out.push({ ...g, events });
  }
  const total = groups.reduce((s, g) => s + g.events.length, 0);
  return { groups: out, hidden: total - shown };
}

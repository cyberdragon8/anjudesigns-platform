import "server-only";
import { isLive, outstanding } from "@/lib/finance/figures";
import { brisbaneDate, type Period } from "@/lib/finance/periods";
import type { SummaryLine } from "@/lib/email/monthly-summary";
import { aiTotal } from "./ai";
import { financeData } from "./data";
import { decisionsReport } from "./decisions";
import { delta, deltaWords } from "./figures";
import { studioPerformance } from "./performance";
import { monthsIn, previousPeriod, type Month } from "./periods";
import { wholeMoney } from "./table";
import type { Figure } from "./types";

// Last month's headline figures for the monthly summary email, each with how it moved against the month before.

const change = (f: Figure | undefined) => (f?.delta ? `${deltaWords(f.delta, f.deltaKind)} ${f.deltaKind === "count" ? "from" : "on"} ${f.previous ?? "the month before"}` : null);

export async function monthlySummaryLines(studioId: string, month: Month, now: Date): Promise<{ lines: SummaryLine[]; previousLabel: string; period: Period }> {
  const today = brisbaneDate(now);
  const period: Period = { key: "month", from: month.from, to: month.to, label: month.label };
  const comparison = previousPeriod(period, today);
  const input = { studioId, period, comparison, today, now };
  const [performance, decisions, fin, ai, aiBefore] = await Promise.all([studioPerformance(input), decisionsReport(input), financeData(studioId), aiTotal(studioId, period), aiTotal(studioId, comparison)]);
  const pick = (list: Figure[], label: string) => list.find((f) => f.label === label);
  const revenue = pick(performance.figures, "Revenue");
  const profit = pick(performance.figures, "Gross Profit");
  const margin = pick(performance.figures, "Gross Margin");
  const received = pick(performance.figures, "Received");
  const started = pick(performance.figures, "Projects Started");
  const completed = pick(performance.figures, "Projects Completed");
  const shared = pick(decisions.figures, "Presentations Shared");
  const approval = pick(decisions.figures, "Approval Rate");
  const owed = fin.invoices.filter(isLive).reduce((s, d) => s + outstanding(d), 0);
  const overdue = fin.invoices.filter((d) => isLive(d) && d.dueDate < today).reduce((s, d) => s + outstanding(d), 0);

  const lines: SummaryLine[] = [
    { label: "Revenue", value: revenue?.value ?? "$0", change: change(revenue) },
    { label: "Gross Profit", value: profit?.value ?? "$0", change: change(profit), detail: margin?.value && margin.value !== "None Yet" ? `${margin.value} margin` : undefined },
    { label: "Received From Clients", value: received?.value ?? "$0", change: change(received) },
    { label: "Owed to You Today", value: wholeMoney(owed), change: null, detail: overdue ? `${wholeMoney(overdue)} overdue` : "None overdue" },
    { label: "Projects Started", value: started?.value ?? "0", change: change(started) },
    { label: "Projects Completed", value: completed?.value ?? "0", change: change(completed) },
    { label: "Presentations Shared", value: shared?.value ?? "0", change: change(shared), detail: approval && approval.value !== "None Yet" ? `${approval.value} of decisions were approvals` : undefined },
    { label: "AI Tasks Done", value: ai.toLocaleString("en-AU"), change: `${deltaWords(delta(ai, aiBefore), "count")} from ${aiBefore.toLocaleString("en-AU")}` },
  ];
  return { lines, previousLabel: monthsIn(comparison)[0]?.label ?? comparison.label, period };
}

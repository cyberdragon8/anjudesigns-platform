import Link from "next/link";
import { ReminderActions } from "@/components/finance/reminder-controls";
import { Pill } from "@/components/ui/panel";
import { brisbaneToday } from "@/lib/finance/cashflow";
import { getReminderSettings, loadReminderCandidates, reminderQueue, type QueueRow } from "@/lib/finance/reminder-queries";
import { timelineText } from "@/lib/finance/reminders";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";

// What will be sent next for each client invoice still owing, with what has gone already and the controls to send
// now, skip once or pause. Used on a project's Money page and on the studio wide list under Finance.

const kindLabels: Record<string, string> = { deposit: "Deposit", progress: "Progress Payment", final: "Final Invoice", time: "Extra Design Hours", variation: "Variation" };
const holdLabels = { paused_invoice: "Paused", paused_client: "Paused for This Client", disputed: "Disputed" } as const;

export async function loadReminderRows(studioId: string, projectId?: string) {
  const today = brisbaneToday();
  const [settings, candidates] = await Promise.all([getReminderSettings(studioId), loadReminderCandidates(studioId, { projectId }).catch(() => [])]);
  return { settings, today, rows: reminderQueue(candidates, settings.steps, today) };
}

function nextLine(row: QueueRow, enabled: boolean, today: string) {
  if (row.hold) return row.holdReason ? `Stopped: ${row.holdReason}` : "No reminders are being sent.";
  if (row.block) return `No reminders: ${row.block.toLowerCase()}.`;
  if (!row.next) return row.records.some((r) => r.stepKey === "final" && r.status === "sent") ? "The final notice has gone. Nothing more will be sent." : "Nothing more is scheduled.";
  const when = row.next.date === today ? "today" : `on ${formatDate(row.next.date)}`;
  const held = row.next.waitingBecause ? ` Held today: ${row.next.waitingBecause.toLowerCase()}.` : "";
  return enabled ? `Next: ${row.next.step.label}, ${when}.${held}` : `Would send next: ${row.next.step.label}, ${when}. Reminders are switched off.`;
}

export function ReminderRows({ rows, enabled, today, showProject, canManage }: { rows: QueueRow[]; enabled: boolean; today: string; showProject: boolean; canManage: boolean }) {
  return (
    <ul aria-label="Invoices and their reminders" className="divide-y divide-border/70">
      {rows.map((row) => {
        const name = `${kindLabels[row.invoice.kind] ?? "Invoice"}${row.invoice.number ? ` ${row.invoice.number}` : ""}`;
        return (
          <li key={row.invoice.id} className="grid gap-3 px-6 py-5 sm:px-8">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <p className="min-w-0">
                <Link href={`/projects/${row.invoice.projectId}/money#reminders`} className="font-medium underline-offset-4 hover:underline">
                  {name}, {row.clientName}
                </Link>
                <span className="block text-sm text-muted-foreground">
                  {showProject ? `${row.projectName}, ` : ""}due {formatDate(row.invoice.dueDate)}
                  {row.daysOverdue ? `, ${row.daysOverdue === 1 ? "1 day" : `${row.daysOverdue} days`} overdue` : ""}
                </span>
              </p>
              <p className="flex flex-wrap items-center gap-2">
                {row.hold ? <Pill tone={row.hold === "disputed" ? "warn" : "neutral"}>{holdLabels[row.hold]}</Pill> : row.daysOverdue ? <Pill tone="warn">Overdue</Pill> : <Pill>Not Yet Due</Pill>}
                <span className="font-heading text-[1.5rem] leading-none">{formatMoney(row.owingCents)}</span>
              </p>
            </div>
            <p className="text-sm">{nextLine(row, enabled, today)}</p>
            {row.records.length ? (
              <ol aria-label={`Reminder timeline for ${name}`} className="flex flex-wrap gap-x-2 gap-y-1.5 text-sm text-muted-foreground">
                {row.records.map((record) => (
                  <li key={record.id} className="rounded-full bg-muted px-3 py-1">
                    {timelineText(record)}
                    {record.manual && record.status === "sent" ? ", Sent by Hand" : ""}
                  </li>
                ))}
              </ol>
            ) : null}
            {canManage ? <ReminderActions invoiceId={row.invoice.id} name={`${name}, ${row.clientName}`} nextStep={row.next?.step.label ?? null} hold={row.hold} canSend={!row.block || Boolean(row.hold)} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

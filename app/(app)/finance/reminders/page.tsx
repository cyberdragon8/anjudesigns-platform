import type { Metadata } from "next";
import Link from "next/link";
import { ReminderPreview, ReminderSettingsForm } from "@/components/finance/reminder-controls";
import { loadReminderRows, ReminderRows } from "@/components/finance/reminders-panel";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { holidaysKnownUntil } from "@/lib/finance/holidays";
import { MIN_DAYS_BETWEEN, QUIET_DAYS_AFTER_PAYMENT } from "@/lib/finance/reminders";
import { formatDate } from "@/lib/format";
import { cardPaymentsEnabled } from "@/lib/payments/stripe";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Payment Reminders" };

export default async function RemindersPage() {
  const ctx = await requirePermission("projects.view_costs");
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const canManage = can(actor, "projects.manage");
  const admin = can(actor, "studio.manage_accounting");
  const { settings, rows, today } = await loadReminderRows(ctx.studio.id);
  const dueToday = rows.filter((r) => r.today.action === "send").length;

  return (
    <>
      <PageHeader title="Payment Reminders" intro="Polite reminders for client invoices, sent for you on a schedule you control, and never on a weekend or a public holiday." route="/finance/reminders">
        <Link href="/finance" className="inline-flex h-11 items-center rounded-full px-4 ring-1 ring-foreground/10 transition-colors hover:bg-card pointer-fine:h-10">
          Back to Finance
        </Link>
      </PageHeader>

      <div className="grid max-w-5xl gap-6 sm:gap-8">
        <section className="rise" aria-label="What will be sent next">
          <Panel
            as="div"
            title="What Will Be Sent Next"
            description={settings.enabled ? "Every client invoice still owing, with its next reminder and what has gone already." : "Reminders are switched off, so nothing is sent automatically. This is what would go if they were on. Send Now still works."}
            action={<Pill tone={settings.enabled ? "good" : "neutral"}>{settings.enabled ? (dueToday ? `${dueToday} Due Today` : "On") : "Off"}</Pill>}
            flush
          >
            {rows.length ? <ReminderRows rows={rows} enabled={settings.enabled} today={today} showProject canManage={canManage} /> : <p className="px-6 py-6 text-muted-foreground sm:px-8">No client invoices are waiting on payment.</p>}
          </Panel>
        </section>

        {canManage ? (
          <section className="rise" aria-label="Preview">
            <Panel as="div" title="Preview" description="See the reminders that would go today, word for word, without sending anything.">
              <ReminderPreview />
            </Panel>
          </section>
        ) : null}

        <section className="rise" aria-label="Quiet rules">
          <Panel as="div" title="Quiet Rules" description="These always apply to reminders sent for you. Send Now is your call, so it skips them.">
            <ul className="grid gap-2 text-[15px] leading-relaxed">
              <li>Never on a Saturday or Sunday, or a Queensland public holiday. The reminder goes on the next working day. Holidays are known up to {formatDate(holidaysKnownUntil)}.</li>
              <li>Never more than one reminder for an invoice in {MIN_DAYS_BETWEEN} days.</li>
              <li>Never within {QUIET_DAYS_AFTER_PAYMENT} days of a payment being recorded on the invoice.</li>
              <li>Never once an invoice is paid, marked as disputed, or paused for the invoice or its client.</li>
              <li>Never a backlog. If earlier reminders were missed, only the latest one goes.</li>
              <li>{cardPaymentsEnabled() ? "Card payments are on, so each reminder has a Pay by Card button." : "Card payments are off, so reminders show your bank details and the online invoice link only."}</li>
            </ul>
          </Panel>
        </section>

        <section className="rise scroll-mt-6" aria-label="Reminder settings" id="settings">
          <Panel as="div" title="Schedule and Wording" description="Turn reminders on, choose which steps are sent and edit what each one says." action={settings.saved ? null : <Pill>Using Defaults</Pill>}>
            {admin ? (
              <ReminderSettingsForm
                initial={{ enabled: settings.enabled, steps: settings.steps.map((s) => ({ key: s.key, enabled: s.enabled, subject: s.subject, body: s.body })), copyTo: settings.copyTo.join(", "), bankDetails: settings.bankDetails }}
              />
            ) : (
              <p className="text-muted-foreground">A studio admin sets the schedule and wording. {settings.steps.filter((s) => s.enabled).length} of {settings.steps.length} steps are switched on.</p>
            )}
          </Panel>
        </section>
      </div>
    </>
  );
}

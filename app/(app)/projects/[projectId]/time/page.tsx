import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeader } from "@/components/shell/page-header";
import { EntryList, FeeSettingsForm, InvoiceExtraHours, RemoveRound, RevisionRoundForm, TimeEntryForm, TimerBar, type EntryRow } from "@/components/time/time-forms";
import { EmptyState, Panel, PanelList, PanelRow, Pill, Stat, StatGrid, quietButton } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { getFinanceSettings } from "@/lib/finance/queries";
import { formatDate } from "@/lib/format";
import { formatMoney, moneyInputValue } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { categoryLabel, feeBurn, formatDuration, hoursText, type BurnGroup } from "@/lib/time/burn";
import { getFeeSettings, projectEntries, projectRevisions, runningTimer, studioPeople } from "@/lib/time/queries";
import { cn } from "@/lib/utils";
import { todayInBrisbane } from "@/lib/xero/drafts";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Time" };

// One row of a breakdown: a name, its hours, and a bar for its share of all the time logged.
function Breakdown({ label, groups }: { label: string; groups: BurnGroup[] }) {
  return (
    <ul aria-label={label} className="grid gap-3.5">
      {groups.map((g) => (
        <li key={g.key}>
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
            <span className="font-medium">{g.label}</span>
            <span className="text-muted-foreground">
              {formatDuration(g.minutes)}
              {g.outOfScopeMinutes ? `, ${formatDuration(g.outOfScopeMinutes)} outside scope` : ""}
            </span>
          </div>
          <div aria-hidden className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-sage" style={{ width: `${Math.max(2, g.shareBps / 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function ProjectTimePage({ params }: { params: Promise<{ projectId: string }> }) {
  // Clients do not hold the right to run projects, so this page is for the studio only.
  const { ctx, project } = await loadProject(params);
  const studioId = ctx.studio.id;
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const admin = can(actor, "studio.manage_team");
  const canInvoice = can(actor, "projects.view_costs");
  const [fee, entries, running, finance, people] = await Promise.all([getFeeSettings(studioId, project.id), projectEntries(studioId, project.id), runningTimer(studioId, ctx.user.id), getFinanceSettings(studioId), admin ? studioPeople(studioId) : null]);
  const revisions = await projectRevisions(studioId, project.id, fee.revisionRoundsIncluded);
  const burn = feeBurn({ entries: entries.map((e) => ({ minutes: e.minutes, category: e.category, billable: e.billable, invoiced: Boolean(e.invoiceId), userId: e.userId, userName: e.userName })), designFeeCents: fee.designFeeCents, allowedMinutes: fee.hoursAllowedMinutes, hourlyRateCents: fee.hourlyRateCents, gstRegistered: finance.gstRegistered });
  const today = todayInBrisbane();
  const base = `/projects/${project.id}`;
  const projectOption = [{ value: project.id, label: project.name }];
  const peopleOptions = people?.map((p) => ({ value: p.id, label: p.name }));
  const rate = `${formatMoney(fee.hourlyRateCents)} an hour${finance.gstRegistered ? " plus GST" : ""}`;
  const usedPercent = burn.usedBps == null ? null : Math.round(burn.usedBps / 100);
  const rows: EntryRow[] = entries.map((e) => ({
    id: e.id,
    projectId: e.projectId,
    date: e.entryDate,
    dateText: formatDate(e.entryDate),
    userId: e.userId,
    userName: e.userName,
    minutes: e.minutes,
    category: e.category,
    categoryLabel: categoryLabel(e.category),
    note: e.note,
    billable: e.billable,
    invoiced: Boolean(e.invoiceId),
    canEdit: admin || e.userId === ctx.user.id,
  }));

  return (
    <>
      <SectionHeader title="Time" intro="Log the time spent on this project, see how much of the design fee it has used, and invoice work that falls outside the fee." route="/projects/[projectId]/time">
        <Link href="/time" className={quietButton}>
          My Time
        </Link>
      </SectionHeader>

      <section className="rise" aria-label="Timer">
        <Panel as="div" title="Timer" description="Start it when you begin and stop it when you finish. It keeps running if you leave this page.">
          <TimerBar running={running ? { projectId: running.projectId, projectName: running.projectName, categoryLabel: categoryLabel(running.category), note: running.note, billable: running.billable, startedAt: running.startedAt.toISOString() } : null} now={new Date().toISOString()} projects={projectOption} fixedProjectId={project.id} />
        </Panel>
      </section>

      <section className="rise mt-6" aria-label="Fee burn">
        <StatGrid className="lg:grid-cols-4">
          <Stat
            label="Hours Used on the Fee"
            value={formatDuration(burn.inScopeMinutes)}
            sub={burn.allowedMinutes == null ? "No limit set for the fee" : burn.overMinutes ? `${formatDuration(burn.overMinutes)} over the ${hoursText(burn.allowedMinutes)} hours allowed` : `${formatDuration(burn.remainingMinutes ?? 0)} left of ${hoursText(burn.allowedMinutes)} hours`}
            tone={burn.overMinutes ? "warn" : undefined}
          />
          <Stat
            label="Hourly Rate Earned on the Fee"
            value={burn.effectiveRateCents == null ? "Not Known Yet" : formatMoney(burn.effectiveRateCents)}
            sub={fee.designFeeCents == null ? "Enter the design fee below" : burn.effectiveRateCents == null ? `Fee ${formatMoney(fee.designFeeCents)} before GST` : `${formatMoney(fee.designFeeCents)} fee over ${hoursText(burn.inScopeMinutes)} hours, before GST`}
            tone={burn.belowRate ? "warn" : undefined}
          />
          <Stat label="Outside Scope, Not Invoiced" value={formatMoney(burn.unbilled.exGst)} sub={burn.unbilledMinutes ? `${formatDuration(burn.unbilledMinutes)} at ${rate}${finance.gstRegistered ? `, ${formatMoney(burn.unbilled.incGst)} with GST` : ""}` : "Nothing waiting to be invoiced"} tone={burn.unbilledMinutes ? "warn" : undefined} />
          <Stat label="All Time Logged" value={formatDuration(burn.totalMinutes)} sub={burn.outOfScopeMinutes ? `${formatDuration(burn.outOfScopeMinutes)} outside scope, ${formatDuration(burn.invoicedMinutes)} of it invoiced` : "All of it within the fee"} />
        </StatGrid>

        <Panel as="div" className="mt-6" title="Fee Burn" description="Time the fee covers against the hours allowed for it. Work marked as outside scope is not counted here.">
          {burn.allowedMinutes != null && usedPercent != null ? (
            <>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                <span className="font-medium">{burn.overMinutes ? "Over the Hours Allowed" : "Hours Used"}</span>
                <span className="text-muted-foreground">
                  {hoursText(burn.inScopeMinutes)} of {hoursText(burn.allowedMinutes)} hours, {usedPercent}%
                </span>
              </div>
              <div role="progressbar" aria-label="Hours used against the hours allowed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, usedPercent)} aria-valuetext={`${hoursText(burn.inScopeMinutes)} of ${hoursText(burn.allowedMinutes)} hours used`} className="h-3 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full", burn.overMinutes ? "bg-destructive" : "bg-sage")} style={{ width: `${Math.min(100, usedPercent)}%` }} />
              </div>
              {burn.overMinutes ? (
                <p className="mt-3 text-sm font-medium text-destructive">
                  The fee&apos;s hours are used up. Further work is earning nothing unless it is logged as billable outside scope or raised as a variation.
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">Enter the hours allowed for the fee below to see a bar of how much has been used.</p>
          )}

          {burn.totalMinutes ? (
            <div className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-2">
              <div>
                <h3 className="mb-4 text-xl">By Person</h3>
                <Breakdown label="Time by person" groups={burn.byPerson} />
              </div>
              <div>
                <h3 className="mb-4 text-xl">By Kind of Work</h3>
                <Breakdown label="Time by kind of work" groups={burn.byCategory} />
              </div>
            </div>
          ) : null}
        </Panel>
      </section>

      {canInvoice ? (
        <section className="rise mt-6" aria-label="Extra hours">
          <Panel as="div" title="Invoice Extra Hours" description={`Creates a draft invoice for the time marked as outside scope that has not been invoiced, at ${rate}, and marks that time as invoiced.`}>
            {burn.unbilledMinutes ? (
              <>
                <p className="mb-5 max-w-2xl">
                  {formatDuration(burn.unbilledMinutes)} is waiting, worth <span className="font-medium">{formatMoney(burn.unbilled.exGst)}</span>
                  {finance.gstRegistered ? ` before GST, ${formatMoney(burn.unbilled.incGst)} including GST.` : "."}
                </p>
                <InvoiceExtraHours projectId={project.id} />
              </>
            ) : (
              <p className="text-muted-foreground">Nothing is waiting. Tick Billable Outside Scope when you log work the design fee does not cover.</p>
            )}
          </Panel>
        </section>
      ) : null}

      <section className="rise mt-6" aria-label="Revision rounds">
        <Panel
          as="div"
          title="Revision Rounds"
          description={`The design fee includes ${revisions.included === 1 ? "1 revision round" : `${revisions.included} revision rounds`}. Each presentation published after the first counts as a round, and you can record others here.`}
          action={<Pill tone={revisions.billableRounds ? "warn" : revisions.nextBillable ? "ochre" : "neutral"}>{revisions.label}</Pill>}
          flush
        >
          {revisions.nextBillable ? (
            <p role="status" className="border-l-4 border-destructive px-6 py-4 font-medium sm:px-8">
              {revisions.billableRounds
                ? `${revisions.billableRounds === 1 ? "1 round is" : `${revisions.billableRounds} rounds are`} beyond what the fee includes. Log that work as billable outside scope, at ${rate}.`
                : revisions.included === 0
                  ? `The fee includes no revision rounds. Any revision is billable at ${rate}.`
                  : `Every included round has been used. The next revision round is billable at ${rate}. Tell the client before you start.`}
            </p>
          ) : null}
          {revisions.rounds.length ? (
            <PanelList label="Revision rounds" className={revisions.nextBillable ? "border-t border-border/70" : undefined}>
              {revisions.rounds.map((round) => (
                <PanelRow key={round.key}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        Round {round.number}
                        {round.billable ? "" : ` of ${revisions.included}`}
                      </span>
                      {round.billable ? <Pill tone="warn">Billable</Pill> : <Pill>Included</Pill>}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {round.source === "presentation" ? `Presentation published: ${round.title}` : round.title}, {formatDate(round.date)}
                    </p>
                  </div>
                  {round.source === "manual" ? <RemoveRound projectId={project.id} roundId={round.key.slice("manual:".length)} title={round.title} /> : null}
                </PanelRow>
              ))}
            </PanelList>
          ) : (
            <p className="px-6 py-6 text-muted-foreground sm:px-8">No revision rounds yet.</p>
          )}
          <div className="rounded-b-2xl border-t border-border/70 bg-background/40 px-6 py-6 sm:px-8">
            <RevisionRoundForm projectId={project.id} today={today} />
          </div>
        </Panel>
      </section>

      <section className="rise mt-6" aria-label="Time log">
        <Panel as="div" title="Time Log" description={admin ? "Everyone's time on this project. As a studio admin you can change any entry." : "Everyone's time on this project. You can change your own entries."} flush>
          <div className="border-b border-border/70 bg-background/40 px-6 py-6 sm:px-8">
            <TimeEntryForm projects={projectOption} people={peopleOptions} fixedProjectId={project.id} initial={{ projectId: project.id, entryDate: today, userId: ctx.user.id, duration: "", category: "design", note: "", billable: false }} />
          </div>
          {rows.length ? (
            <EntryList rows={rows} projects={projectOption} people={peopleOptions} label="Time entries" />
          ) : (
            <div className="px-6 py-6 sm:px-8">
              <EmptyState title="No Time Logged Yet">Start the timer above, or add the time you have already spent.</EmptyState>
            </div>
          )}
        </Panel>
      </section>

      <section className="rise mt-6" aria-label="Fee settings">
        <Panel as="div" title="What the Fee Covers" description="From the agreement for this project. Extra work beyond the fee is charged at the hourly rate." action={fee.saved ? null : <Pill>Using Studio Defaults</Pill>}>
          <FeeSettingsForm projectId={project.id} initial={{ designFee: moneyInputValue(fee.designFeeCents), hoursAllowed: fee.hoursAllowedMinutes == null ? "" : hoursText(fee.hoursAllowedMinutes), hourlyRate: moneyInputValue(fee.hourlyRateCents), revisionRounds: String(fee.revisionRoundsIncluded) }} />
          <p className="mt-5 text-sm text-muted-foreground">
            Changes to scope that the client should approve first belong in a{" "}
            <Link href={`${base}/variations`} className="underline underline-offset-4">
              Variation
            </Link>
            .
          </p>
        </Panel>
      </section>
    </>
  );
}

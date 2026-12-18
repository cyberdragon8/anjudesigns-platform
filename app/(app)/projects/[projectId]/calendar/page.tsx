import type { Metadata } from "next";
import Link from "next/link";
import { CalendarView, readCalendarQuery } from "@/components/deliveries/calendar-view";
import { DeleteEventButton, EventEmailForm, EventForm } from "@/components/deliveries/delivery-forms";
import { SectionHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { eventKinds, eventStatuses, type EventKind, type EventStatus } from "@/lib/deliveries/calendar";
import { calendarData, projectBalance, studioPeople, upcomingSiteDeliveries } from "@/lib/deliveries/queries";
import { deliveryOnHold } from "@/lib/deliveries/receiving";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { emptyEvent, type EventInput } from "@/lib/validation/deliveries";
import { todayInBrisbane } from "@/lib/xero/drafts";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Calendar" };

export default async function ProjectCalendarPage({ params, searchParams }: PageProps<"/projects/[projectId]/calendar">) {
  const [{ ctx, project, client }, search] = await Promise.all([loadProject(params), searchParams]);
  const today = todayInBrisbane();
  const query = readCalendarQuery(search, today);
  const base = `/projects/${project.id}/calendar`;
  const [data, people, balance] = await Promise.all([calendarData(ctx.studio.id, today, project.id, { tasks: true }), studioPeople(ctx.studio.id), projectBalance(ctx.studio.id, project.id)]);
  const showCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const editing = typeof search.event === "string" ? (data.events.find((e) => e.id === search.event) ?? null) : null;
  const upcoming = upcomingSiteDeliveries(data.entries, data.lines, today);
  const onHold = deliveryOnHold(balance.owingCents, upcoming.length);
  const doneHref = `${base}?month=${query.month}${query.view === "agenda" ? "&view=agenda" : ""}`;

  const initial: EventInput = editing
    ? {
        kind: (eventKinds as readonly string[]).includes(editing.kind) ? (editing.kind as EventKind) : "other",
        title: editing.title,
        eventDate: editing.eventDate,
        startTime: editing.startTime ?? "",
        endTime: editing.endTime ?? "",
        location: editing.location ?? "",
        notes: editing.notes ?? "",
        responsibleUserId: editing.responsibleUserId ?? "",
        status: (eventStatuses as readonly string[]).includes(editing.status) ? (editing.status as EventStatus) : "planned",
        tradeName: editing.tradeName ?? "",
        tradeCompany: editing.tradeCompany ?? "",
        tradeEmail: editing.tradeEmail ?? "",
        tradePhone: editing.tradePhone ?? "",
      }
    : { ...emptyEvent, eventDate: today, location: project.siteAddress ?? "" };

  return (
    <>
      <SectionHeader title="Calendar" intro="Deliveries, install days, trade bookings and site access for this project, with the dates suppliers have given for what is on order and the tasks that are due." route="/projects/[projectId]/calendar">
        <Link href={`/projects/${project.id}/receiving`} className="inline-flex h-10 items-center rounded-full bg-foreground px-4 font-medium text-background transition-opacity hover:opacity-90 pointer-coarse:h-11">
          Receive Goods
        </Link>
      </SectionHeader>

      {onHold ? (
        <p role="status" className="rise mb-8 max-w-3xl rounded-2xl border-l-4 border-destructive bg-card px-6 py-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          <span className="font-semibold">
            {upcoming.length === 1 ? "A delivery or install is booked" : `${upcoming.length} deliveries or installs are booked`} and the client still owes {formatMoney(balance.owingCents)}.
          </span>{" "}
          The agreement asks for the final balance before delivery and installation, and goods stay the studio&rsquo;s property until paid in full.{" "}
          {showCosts ? (
            <Link href={`/projects/${project.id}/money`} className="underline underline-offset-4">
              Open Invoices and Bills
            </Link>
          ) : null}
        </p>
      ) : null}

      <div className="rise">
        <CalendarView basePath={base} query={{ ...query, project: null }} entries={data.entries} today={today} showProject={false} />
      </div>

      {editing ? (
        <Panel id="event" className="mt-10 scroll-mt-32" title="Edit Event" description={editing.title} action={<DeleteEventButton eventId={editing.id} doneHref={doneHref} />}>
          <EventForm key={editing.id} projectId={project.id} people={people} eventId={editing.id} initial={initial} doneHref={doneHref} />
          {editing.kind === "trade" || editing.kind === "delivery" || editing.kind === "install" ? (
            <div className="mt-8 border-t border-border/70 pt-6">
              {editing.kind === "trade" ? (
                <EventEmailForm key={`trade-${editing.updatedAt.getTime()}`} eventId={editing.id} audience="trade" defaultTo={editing.tradeEmail ?? ""} sentText={editing.tradeNotifiedAt ? formatDateTime(editing.tradeNotifiedAt) : null} />
              ) : (
                <EventEmailForm key={`client-${editing.updatedAt.getTime()}`} eventId={editing.id} audience="client" defaultTo={client?.email ?? ""} sentText={editing.clientNotifiedAt ? formatDateTime(editing.clientNotifiedAt) : null} />
              )}
            </div>
          ) : null}
        </Panel>
      ) : (
        <Panel className="mt-10" title="Add an Event" description="A delivery, an install day, a trade booking, site access or anything else with a date. Save it first, then open it to email the trade or the client.">
          <EventForm projectId={project.id} people={people} initial={initial} doneHref={doneHref} />
        </Panel>
      )}
    </>
  );
}

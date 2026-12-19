import type { Metadata } from "next";
import Link from "next/link";
import { HelpTip } from "@/components/help-tip";
import { BudgetBar, budgetUse } from "@/components/projects/budget-bar";
import { DownloadSchedule } from "@/components/selection/download-schedule";
import { OptimisePanel } from "@/components/selection/optimise-panel";
import { RebalancePanel, RebalanceRoomButton } from "@/components/selection/rebalance-panel";
import { RoomItems, type SlotRow } from "@/components/selection/room-items";
import { SaveTemplate } from "@/components/sourcing/save-template";
import { SectionHeader } from "@/components/shell/page-header";
import { Panel, Pill, Stat, StatGrid, stackBody, stackCaption, stackCell, stackHead, stackRow, stackTable } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatDate } from "@/lib/format";
import { formatMoney, formatPercent, moneyInputValue } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { againstBudget, marginBps, sellPolicyText } from "@/lib/selection/figures";
import { arrivalCheck, lateSelections, todayInBrisbane } from "@/lib/selection/lead-time";
import { projectSchedule } from "@/lib/projects/workspace";
import type { ScheduleOption, ScheduleSlot } from "@/lib/selection/queries";
import { overBudget } from "@/lib/selection/rebalance";
import { fitWarning } from "@/lib/sourcing/fit-notes";
import { loadFitChecker } from "@/lib/sourcing/queries";
import { cn } from "@/lib/utils";
import { latestDecisions } from "@/lib/variations/queries";
import { isApprovedSelection } from "@/lib/variations/totals";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Selections" };

export default async function SchedulePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  // The client's latest decision on each item, so a change to something they approved can prompt a variation.
  // The openings each room is reached through, so anything that will not get in is flagged.
  const [schedule, decisions, fit] = await Promise.all([projectSchedule(ctx.studio.id, project.id), latestDecisions(ctx.studio.id, project.id), loadFitChecker(ctx.studio.id, project.id)]);
  const canSeeCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const budget = summariseBudget({ budgetCents: project.budgetCents, gstInclusive: project.gstInclusive, targetMarginBps: project.targetMarginBps, roomBudgets: schedule.rooms.map((r) => r.budgetCents) });
  const basis = project.gstInclusive ? "including GST" : "before GST";
  const spent = project.gstInclusive ? schedule.totals.sellCents : schedule.totals.sellExGstCents;
  const left = project.budgetCents == null ? null : project.budgetCents - spent;
  const achieved = marginBps(schedule.totals);
  const projectUse = budgetUse(spent, project.budgetCents, "project");
  const itemCount = schedule.rooms.reduce((n, r) => n + r.slots.length, 0);
  const chosenCount = schedule.rooms.reduce((n, r) => n + r.slots.filter((s) => s.options.some((o) => o.selected)).length, 0);
  const today = todayInBrisbane();
  const over = overBudget(schedule, project);
  // Ordered today, would this arrive after the project's target date? Null when it is in time or not known.
  const lateText = (o: ScheduleOption) => {
    const arrival = arrivalCheck({ leadTimeDays: o.leadTimeDays, targetDate: project.targetDate, today });
    return arrival?.late ? `Estimated arrival ${formatDate(arrival.arrives)}, after the ${formatDate(project.targetDate)} target date` : null;
  };

  const slotRow = (slot: ScheduleSlot, roomId: string): SlotRow => {
    const chosen = slot.options.find((o) => o.selected);
    const money = (cents: number | null) => (cents == null ? null : formatMoney(cents));
    return {
      id: slot.id,
      name: slot.name,
      quantity: slot.quantity,
      searchTerms: slot.searchTerms ?? "",
      notes: slot.notes ?? "",
      clientPrice: moneyInputValue(slot.sellOverrideCents),
      approved: isApprovedSelection(decisions.get(slot.id), chosen?.variantId ?? null),
      summary: chosen ? `${chosen.productName}, ${chosen.supplierName}${chosen.locked ? ", locked" : ""}` : slot.options.length ? "Nothing selected yet" : "No options yet",
      late: chosen ? lateText(chosen) : null,
      // Will it get through the door? Studio side only.
      fit: chosen ? fitWarning(fit, roomId, chosen) : null,
      total: chosen?.figures.sellCents != null ? formatMoney(chosen.figures.sellCents * slot.quantity) : null,
      margin: chosen?.figures.marginExGstCents != null ? formatMoney(chosen.figures.marginExGstCents * slot.quantity) : null,
      options: [...slot.options]
        .sort((a, b) => Number(b.selected) - Number(a.selected) || b.fitScore - a.fitScore)
        .map((o) => ({
          id: o.id,
          productId: o.productId,
          title: o.variantName === "Standard" ? o.productName : `${o.productName}, ${o.variantName}`,
          detail: [o.supplierName, o.sku ? `code ${o.sku}` : null, o.leadTimeDays != null ? `about ${o.leadTimeDays} days` : null].filter(Boolean).join(", "),
          imageUrl: o.imageUrl,
          sell: o.figures.sellCents == null ? "No price" : formatMoney(o.figures.sellCents),
          cost: money(o.figures.costCents),
          margin: money(o.figures.marginExGstCents),
          fitScore: o.fitScore,
          reason: o.reason,
          selected: o.selected,
          locked: o.locked,
          warning: o.discontinued ? "The supplier no longer lists this product." : !o.available ? "The supplier shows this as out of stock." : o.figures.sellCents == null ? "This product has no price yet." : null,
          late: lateText(o),
          fit: fitWarning(fit, roomId, o),
        })),
    };
  };

  return (
    <>
      <SectionHeader title="Selections" intro="What each room needs, the products being considered, and what the mix means for budget and margin." route="/projects/[projectId]/schedule">
        {chosenCount > 0 ? <DownloadSchedule projectId={project.id} canSeeCosts={canSeeCosts} /> : null}
      </SectionHeader>
      {canSeeCosts ? (
        <p className="-mt-4 mb-8 text-sm text-muted-foreground">
          Client prices on this project are {sellPolicyText(schedule.policy)}, unless an item has its own client price.{" "}
          <Link href={`/projects/${project.id}/edit`} className="text-foreground underline underline-offset-4">
            Change
          </Link>
        </p>
      ) : null}

      <section className="rise">
        <StatGrid className={canSeeCosts ? "sm:[&>div:last-child]:col-span-2 xl:grid-cols-5 xl:[&>div:last-child]:col-span-1" : "lg:grid-cols-2"}>
          <Stat label="Selected So Far" value={formatMoney(spent)} sub={`${chosenCount} of ${itemCount} items chosen, ${basis}`} />
          <Stat
            label={left != null && left < 0 ? "Over Budget By" : "Budget Left"}
            value={left == null ? "No budget set" : formatMoney(Math.abs(left))}
            sub={project.budgetCents == null ? undefined : `of ${formatMoney(project.budgetCents)} ${basis}`}
            tone={left != null && left < 0 ? "warn" : undefined}
            help={<HelpTip tip="project.budget" />}
          />
          {canSeeCosts ? (
            <>
              <Stat label="Trade Cost" value={formatMoney(schedule.totals.costCents)} sub="including GST" />
              <Stat label="Margin So Far" value={formatMoney(schedule.totals.marginExGstCents)} sub={achieved == null ? "before GST" : `${formatPercent(achieved)} of sales, before GST`} help={<HelpTip tip="schedule.margin" />} />
              <Stat
                label={`Target Margin (${formatPercent(project.targetMarginBps)})`}
                value={budget.hasBudget ? formatMoney(budget.targetMargin) : "No budget set"}
                sub={achieved == null ? undefined : achieved >= project.targetMarginBps ? "Selections so far meet the target rate" : "Selections so far are under the target rate"}
                tone={achieved != null && achieved < project.targetMarginBps ? "warn" : undefined}
                help={<HelpTip tip="project.margin" />}
              />
            </>
          ) : null}
        </StatGrid>
      </section>

      {schedule.rooms.length === 0 ? (
        <Panel className="mt-10">
          <p>
            This project has no rooms yet.{" "}
            <Link href={`/projects/${project.id}/rooms`} className="underline underline-offset-4">
              Add rooms on the Rooms tab
            </Link>{" "}
            first.
          </p>
        </Panel>
      ) : (
        <>
          {canSeeCosts && itemCount > 0 ? (
            <section className="rise mt-10" style={{ animationDelay: "60ms" }}>
              <OptimisePanel projectId={project.id} />
            </section>
          ) : null}
          {chosenCount > 0 ? (
            <section className="rise mt-6" style={{ animationDelay: "90ms" }}>
              <RebalancePanel projectId={project.id} canSeeCosts={canSeeCosts} rooms={over.rooms.map((r) => ({ id: r.id, name: r.name, overCents: r.overCents, hasItems: r.hasItems }))} projectOverCents={over.projectCents} suggestedCents={over.suggestedCents} basis={basis} />
            </section>
          ) : null}

          {/* The project's budget bar and the room chips stay in view together while scrolling. */}
          <div className="sticky top-[calc(var(--tabs-top,0px)+var(--tabs-h,0px)+0.25rem)] z-10 mt-10 grid gap-2 py-2">
            <section aria-label="Project budget" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-2xl bg-card/90 px-4 py-2.5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] backdrop-blur sm:rounded-full sm:px-5">
              <BudgetBar use={projectUse} className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4 sm:[&>p]:whitespace-nowrap" barClassName="sm:min-w-24 sm:flex-1" />
              {canSeeCosts ? <p className="text-sm whitespace-nowrap text-muted-foreground">Margin {formatMoney(schedule.totals.marginExGstCents)} before GST</p> : null}
            </section>
            {schedule.rooms.length > 1 ? (
              <nav aria-label="Rooms">
                {/* The pill keeps its rounded ends and the rooms scroll sideways inside it on a narrow screen. */}
                <div className="w-fit max-w-full overflow-x-auto overscroll-x-contain rounded-full bg-card/90 p-1.5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] backdrop-blur [scrollbar-width:none]">
                  <ul className="flex w-max gap-1 sm:gap-2">
                    {schedule.rooms.map((room) => (
                      <li key={room.id}>
                        <a href={`#room-${room.id}`} className="inline-flex h-11 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap text-foreground/80 transition-colors hover:bg-foreground hover:text-background pointer-fine:h-9">
                          {room.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </nav>
            ) : null}
          </div>

          <div className="mt-4 grid gap-6">
            {schedule.rooms.map((room) => {
              const roomSpent = againstBudget(room.totals.sellCents, project.gstInclusive);
              const late = lateSelections(room.slots, project.targetDate, today);
              return (
                <section key={room.id} id={`room-${room.id}`} aria-label={room.name} className="scroll-mt-[calc(var(--tabs-top,0px)+var(--tabs-h,0px)+9rem)]">
                  <Panel
                    as="div"
                    title={room.name}
                    flush
                    actionClassName="max-sm:basis-full"
                    action={
                      <div className="grid w-full gap-2 sm:w-auto sm:justify-items-end">
                        <BudgetBar use={budgetUse(roomSpent, room.budgetCents)} className="w-full sm:justify-items-end sm:[&>p]:text-right" barClassName="sm:w-56" />
                        {canSeeCosts && room.totals.items ? <p className="text-sm text-muted-foreground sm:text-right">Margin {formatMoney(room.totals.marginExGstCents)}</p> : null}
                        {late ? <Pill tone="warn">{late === 1 ? "1 Item Arrives After Target Date" : `${late} Items Arrive After Target Date`}</Pill> : null}
                        {room.budgetCents != null && roomSpent > room.budgetCents ? <RebalanceRoomButton roomId={room.id} roomName={room.name} /> : null}
                        {room.slots.some((slot) => slot.options.some((o) => o.selected)) ? <DownloadSchedule projectId={project.id} room={{ id: room.id, name: room.name }} canSeeCosts={canSeeCosts} size="sm" /> : null}
                        {room.slots.length ? <SaveTemplate source={{ kind: "room", projectId: project.id, roomId: room.id }} suggestedName={room.name} label={`Save ${room.name} as a Template`} /> : null}
                      </div>
                    }
                  >
                    <RoomItems projectId={project.id} roomId={room.id} roomName={room.name} slots={room.slots.map((slot) => slotRow(slot, room.id))} canSeeCosts={canSeeCosts} />
                  </Panel>
                </section>
              );
            })}
          </div>

          {canSeeCosts && schedule.bySupplier.length ? (
            <Panel className="mt-14" title="Margin by Supplier" flush>
              <div className="overflow-x-auto rounded-b-2xl">
                <table className={cn("min-w-[40rem] text-[15px]", stackTable)}>
                  <thead className={stackHead}>
                    <tr>
                      <th scope="col">Supplier</th>
                      <th scope="col" className="text-right!">Items</th>
                      <th scope="col" className="text-right!">Client Pays</th>
                      <th scope="col" className="text-right!">You Pay</th>
                      <th scope="col" className="text-right!">Margin Before GST</th>
                      <th scope="col" className="text-right!">Rate</th>
                    </tr>
                  </thead>
                  <tbody className={stackBody}>
                    {schedule.bySupplier.map((s) => (
                      <tr key={s.name} className={cn(stackRow, "max-sm:grid-cols-3")}>
                        <td className={cn(stackCell, "font-medium max-sm:col-span-3")}>{s.name}</td>
                        <td data-label="Items" className={cn(stackCaption, "text-right max-sm:text-left")}>{s.totals.items}</td>
                        <td data-label="Client Pays" className={cn(stackCaption, "text-right max-sm:text-left")}>{formatMoney(s.totals.sellCents)}</td>
                        <td data-label="You Pay" className={cn(stackCaption, "text-right max-sm:text-left")}>{formatMoney(s.totals.costCents)}</td>
                        <td data-label="Margin Before GST" className={cn(stackCaption, "text-right max-sm:text-left")}>{formatMoney(s.totals.marginExGstCents)}</td>
                        <td data-label="Rate" className={cn(stackCaption, "text-right max-sm:text-left")}>{marginBps(s.totals) == null ? "" : formatPercent(marginBps(s.totals)!)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}
        </>
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { HelpTip } from "@/components/help-tip";
import { OptimisePanel } from "@/components/selection/optimise-panel";
import { RoomItems, type SlotRow } from "@/components/selection/room-items";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Stat, StatGrid, stackBody, stackCaption, stackCell, stackHead, stackRow, stackTable } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatMoney, formatPercent, moneyInputValue } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { againstBudget, marginBps, sellPolicyText } from "@/lib/selection/figures";
import { loadSchedule, type ScheduleSlot } from "@/lib/selection/queries";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Selections" };

export default async function SchedulePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const schedule = await loadSchedule(ctx.studio.id, project.id);
  const canSeeCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const budget = summariseBudget({ budgetCents: project.budgetCents, gstInclusive: project.gstInclusive, targetMarginBps: project.targetMarginBps, roomBudgets: schedule.rooms.map((r) => r.budgetCents) });
  const basis = project.gstInclusive ? "including GST" : "before GST";
  const spent = project.gstInclusive ? schedule.totals.sellCents : schedule.totals.sellExGstCents;
  const left = project.budgetCents == null ? null : project.budgetCents - spent;
  const achieved = marginBps(schedule.totals);
  const itemCount = schedule.rooms.reduce((n, r) => n + r.slots.length, 0);
  const chosenCount = schedule.rooms.reduce((n, r) => n + r.slots.filter((s) => s.options.some((o) => o.selected)).length, 0);

  const slotRow = (slot: ScheduleSlot): SlotRow => {
    const chosen = slot.options.find((o) => o.selected);
    const money = (cents: number | null) => (cents == null ? null : formatMoney(cents));
    return {
      id: slot.id,
      name: slot.name,
      quantity: slot.quantity,
      searchTerms: slot.searchTerms ?? "",
      notes: slot.notes ?? "",
      clientPrice: moneyInputValue(slot.sellOverrideCents),
      summary: chosen ? `${chosen.productName}, ${chosen.supplierName}${chosen.locked ? ", locked" : ""}` : slot.options.length ? "Nothing selected yet" : "No options yet",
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
        })),
    };
  };

  return (
    <>
      <Link href={`/projects/${project.id}`} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
        {project.name}
      </Link>
      <div className="mt-6">
        <PageHeader title="Selections" intro="What each room needs, the products being considered, and what the mix means for budget and margin." route="/projects/[projectId]/schedule" />
      </div>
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
            <Link href={`/projects/${project.id}`} className="underline underline-offset-4">
              Add rooms on the project page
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

          {schedule.rooms.length > 1 ? (
            <nav aria-label="Rooms" className="sticky top-16 z-20 mt-10 py-2 lg:top-4">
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

          <div className={schedule.rooms.length > 1 ? "mt-4 grid gap-6" : "mt-10 grid gap-6"}>
            {schedule.rooms.map((room) => {
              const roomSpent = againstBudget(room.totals.sellCents, project.gstInclusive);
              const over = room.budgetCents != null && roomSpent > room.budgetCents;
              const share = room.budgetCents ? Math.min(100, Math.round((roomSpent / room.budgetCents) * 100)) : null;
              return (
                <section key={room.id} id={`room-${room.id}`} aria-label={room.name} className="scroll-mt-32 lg:scroll-mt-24">
                  <Panel
                    as="div"
                    title={room.name}
                    flush
                    actionClassName="max-sm:basis-full"
                    action={
                      <div className="grid w-full gap-2 sm:w-auto sm:justify-items-end">
                        <p className={over ? "text-sm font-medium text-destructive sm:text-right" : "text-sm text-muted-foreground sm:text-right"}>
                          {formatMoney(roomSpent)} selected
                          {room.budgetCents == null ? ", no room budget" : over ? `, ${formatMoney(roomSpent - room.budgetCents)} over the ${formatMoney(room.budgetCents)} room budget` : ` of ${formatMoney(room.budgetCents)}`}
                          {canSeeCosts && room.totals.items ? `. Margin ${formatMoney(room.totals.marginExGstCents)}` : ""}
                        </p>
                        {share != null ? (
                          <span aria-hidden className="block h-1.5 w-full overflow-hidden rounded-full bg-muted sm:w-56">
                            <span className={`block h-full rounded-full ${over ? "bg-destructive" : "bg-foreground"}`} style={{ width: `${share}%` }} />
                          </span>
                        ) : null}
                      </div>
                    }
                  >
                    <RoomItems projectId={project.id} roomId={room.id} roomName={room.name} slots={room.slots.map(slotRow)} canSeeCosts={canSeeCosts} />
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

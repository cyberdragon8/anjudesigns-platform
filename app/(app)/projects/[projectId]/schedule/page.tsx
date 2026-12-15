import type { Metadata } from "next";
import Link from "next/link";
import { HelpTip } from "@/components/help-tip";
import { OptimisePanel } from "@/components/selection/optimise-panel";
import { RoomItems, type SlotRow } from "@/components/selection/room-items";
import { PageHeader } from "@/components/shell/page-header";
import { can } from "@/lib/auth/permissions";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatMoney, formatPercent, moneyInputValue } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { againstBudget, marginBps, sellPolicyText } from "@/lib/selection/figures";
import { loadSchedule, type ScheduleSlot } from "@/lib/selection/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Selections" };

function Figure({ label, value, note, tip, warn }: { label: string; value: string; note?: string; tip?: Parameters<typeof HelpTip>[0]["tip"]; warn?: boolean }) {
  return (
    <div className="bg-card p-5">
      <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {label} {tip ? <HelpTip tip={tip} /> : null}
      </dt>
      <dd className={`mt-1 font-heading text-[28px] leading-tight ${warn ? "text-destructive" : ""}`}>{value}</dd>
      {note ? <dd className="mt-0.5 text-sm text-muted-foreground">{note}</dd> : null}
    </div>
  );
}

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
      <Link href={`/projects/${project.id}`} className="text-sm underline underline-offset-4">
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
        <dl className={`grid gap-px border border-border bg-border sm:grid-cols-2 ${canSeeCosts ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
          <Figure label="Selected So Far" value={formatMoney(spent)} note={`${chosenCount} of ${itemCount} items chosen, ${basis}`} />
          <Figure
            label={left != null && left < 0 ? "Over Budget By" : "Budget Left"}
            value={left == null ? "No budget set" : formatMoney(Math.abs(left))}
            note={project.budgetCents == null ? undefined : `of ${formatMoney(project.budgetCents)} ${basis}`}
            warn={left != null && left < 0}
            tip="project.budget"
          />
          {canSeeCosts ? (
            <>
              <Figure label="Paid to Suppliers" value={formatMoney(schedule.totals.costCents)} note="including GST" />
              <Figure label="Margin So Far" value={formatMoney(schedule.totals.marginExGstCents)} note={achieved == null ? "before GST" : `${formatPercent(achieved)} of sales, before GST`} tip="schedule.margin" />
              <Figure
                label={`Target Margin (${formatPercent(project.targetMarginBps)})`}
                value={budget.hasBudget ? formatMoney(budget.targetMargin) : "No budget set"}
                note={achieved == null ? undefined : achieved >= project.targetMarginBps ? "Selections so far meet the target rate" : "Selections so far are under the target rate"}
                warn={achieved != null && achieved < project.targetMarginBps}
                tip="project.margin"
              />
            </>
          ) : null}
        </dl>
      </section>

      {schedule.rooms.length === 0 ? (
        <p className="mt-10">
          This project has no rooms yet.{" "}
          <Link href={`/projects/${project.id}`} className="underline underline-offset-4">
            Add rooms on the project page
          </Link>{" "}
          first.
        </p>
      ) : (
        <>
          {canSeeCosts && itemCount > 0 ? (
            <section className="mt-10">
              <OptimisePanel projectId={project.id} />
            </section>
          ) : null}

          {schedule.rooms.map((room) => {
            const roomSpent = againstBudget(room.totals.sellCents, project.gstInclusive);
            const over = room.budgetCents != null && roomSpent > room.budgetCents;
            return (
              <section key={room.id} aria-label={room.name} className="mt-14">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className="text-3xl">{room.name}</h2>
                  <p className={over ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
                    {formatMoney(roomSpent)} selected
                    {room.budgetCents == null ? ", no room budget" : over ? `, ${formatMoney(roomSpent - room.budgetCents)} over the ${formatMoney(room.budgetCents)} room budget` : ` of ${formatMoney(room.budgetCents)}`}
                    {canSeeCosts && room.totals.items ? `. Margin ${formatMoney(room.totals.marginExGstCents)}` : ""}
                  </p>
                </div>
                <RoomItems projectId={project.id} roomId={room.id} roomName={room.name} slots={room.slots.map(slotRow)} canSeeCosts={canSeeCosts} />
              </section>
            );
          })}

          {canSeeCosts && schedule.bySupplier.length ? (
            <section className="mt-16 border-t border-border pt-12">
              <h2 className="mb-4 text-2xl">Margin by Supplier</h2>
              <div className="max-w-3xl overflow-x-auto">
                <table className="w-full text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-foreground text-sm">
                      <th scope="col" className="py-2 pr-4 font-semibold">Supplier</th>
                      <th scope="col" className="py-2 pr-4 text-right font-semibold">Items</th>
                      <th scope="col" className="py-2 pr-4 text-right font-semibold">Client Pays</th>
                      <th scope="col" className="py-2 pr-4 text-right font-semibold">You Pay</th>
                      <th scope="col" className="py-2 pr-4 text-right font-semibold">Margin Before GST</th>
                      <th scope="col" className="py-2 text-right font-semibold">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {schedule.bySupplier.map((s) => (
                      <tr key={s.name}>
                        <td className="py-3 pr-4 font-medium">{s.name}</td>
                        <td className="py-3 pr-4 text-right">{s.totals.items}</td>
                        <td className="py-3 pr-4 text-right">{formatMoney(s.totals.sellCents)}</td>
                        <td className="py-3 pr-4 text-right">{formatMoney(s.totals.costCents)}</td>
                        <td className="py-3 pr-4 text-right">{formatMoney(s.totals.marginExGstCents)}</td>
                        <td className="py-3 text-right">{marginBps(s.totals) == null ? "" : formatPercent(marginBps(s.totals)!)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

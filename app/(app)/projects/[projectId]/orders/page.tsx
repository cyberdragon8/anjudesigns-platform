import type { Metadata } from "next";
import Link from "next/link";
import { StartRequest } from "@/components/orders/order-forms";
import { depositTone } from "@/components/deliveries/order-panels";
import { SectionHeader } from "@/components/shell/page-header";
import { Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { loadReceiving, rollUpByOrder, rollUpLines } from "@/lib/deliveries/queries";
import { rollUpText } from "@/lib/deliveries/receiving";
import { depositPosition, depositStateLabels } from "@/lib/orders/deposits";
import { loadOrdersForPayments } from "@/lib/orders/supplier-payments";
import { todayInBrisbane } from "@/lib/xero/drafts";
import { formatTimestamp } from "@/lib/format";
import { lineStatusLabels, orderTotal, requestStatusLabels } from "@/lib/orders/compose";
import { loadProjectForOrders } from "@/lib/orders/load";
import { listRequestLines, listRequests, listSuppliersById, selectedBySupplier } from "@/lib/orders/queries";
import { formatMoney } from "@/lib/pricing/money";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Ordering" };

export default async function OrdersPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProjectForOrders(params);
  const [groups, requests] = await Promise.all([selectedBySupplier(ctx.studio.id, project.id), listRequests(ctx.studio.id, project.id)]);
  // What has arrived, and where each order stands with its supplier's deposit.
  const today = todayInBrisbane();
  const [receiving, payments] = await Promise.all([loadReceiving(ctx.studio.id, today, project.id), loadOrdersForPayments(ctx.studio.id, { projectId: project.id })]);
  const received = rollUpLines(receiving);
  const receivedByOrder = rollUpByOrder(receiving);
  const [linesByRequest, suppliers] = await Promise.all([
    listRequestLines(ctx.studio.id, requests.map((r) => r.request.id)),
    listSuppliersById(ctx.studio.id, groups.map((g) => g.supplierId)),
  ]);

  return (
    <>
      <SectionHeader title="Ordering" intro="Check stock with each supplier, then send purchase orders and track them through to delivery." route="/projects/[projectId]/orders" />

      {requests.length ? (
        <Panel
          className="rise mb-14"
          title="Requests and Orders"
          description={received.total ? `${rollUpText(received)}.` : undefined}
          action={
            received.total ? (
              <Link href={`/projects/${project.id}/receiving`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 pointer-fine:min-h-0">
                Receive Goods
              </Link>
            ) : undefined
          }
          flush
        >
          <PanelList>
            {requests.map(({ request, supplierName }) => {
              const lines = linesByRequest.get(request.id) ?? [];
              const counts = new Map<string, number>();
              for (const l of lines) counts.set(l.status, (counts.get(l.status) ?? 0) + 1);
              const arrived = receivedByOrder.get(request.id);
              const paying = payments.find((p) => p.requestId === request.id);
              const position = paying ? depositPosition({ totalCents: paying.totalCents, terms: paying.terms, billPaidCents: paying.billPaidCents, balanceDue: paying.balanceDue, today }) : null;
              return (
                <PanelRow key={request.id} className="items-baseline transition-colors hover:bg-background/40">
                  <span>
                    <Link href={`/projects/${project.id}/orders/${request.id}`} className="font-medium underline-offset-4 hover:underline">
                      {request.kind === "order" ? `Order ${request.poNumber ?? ""}` : "Stock Check"}, {supplierName}
                    </Link>
                    <span className="block text-sm text-muted-foreground">
                      {requestStatusLabels[request.status]}
                      {request.sentAt ? `, sent ${formatTimestamp(request.sentAt)}` : ""}
                    </span>
                    {arrived?.total || position ? (
                      <span className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        {arrived?.total ? <span>{rollUpText(arrived)}</span> : null}
                        {position ? <Pill tone={depositTone[position.state]}>{depositStateLabels[position.state]}</Pill> : null}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {[...counts.entries()].map(([status, n]) => `${n} ${lineStatusLabels[status as keyof typeof lineStatusLabels].toLowerCase()}`).join(", ")}
                    {request.kind === "order" ? `, ${formatMoney(orderTotal(lines))}` : ""}
                  </span>
                </PanelRow>
              );
            })}
          </PanelList>
        </Panel>
      ) : null}

      <section className="rise" style={{ animationDelay: "60ms" }}>
        <h2 className="mb-5 text-[2rem]">Selected Items by Supplier</h2>
        {groups.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-foreground/15 bg-background/60 px-6 py-8 text-muted-foreground sm:px-8">
            Nothing is selected yet.{" "}
            <Link href={`/projects/${project.id}/schedule`} className="text-foreground underline underline-offset-4">
              Choose products on the Selections page
            </Link>{" "}
            first.
          </p>
        ) : (
          <div className="grid gap-6">
            {groups.map((group) => (
              <section key={group.supplierId} aria-label={group.supplierName}>
                <Panel as="div" flush bodyClassName="border-t-0">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-border/70 px-6 pb-5 pt-6 sm:px-8 sm:pt-7">
                    <div className="min-w-0 max-w-2xl">
                      <h3 className="text-[1.75rem] leading-tight">{group.supplierName}</h3>
                      {suppliers.get(group.supplierId)?.orderEmail ? null : (
                        <p className="mt-1.5 text-sm">
                          No order email is saved for this supplier.{" "}
                          <Link href={`/suppliers/${group.supplierId}`} className="underline underline-offset-4">
                            Add one
                          </Link>
                          , or enter it when you write the email.
                        </p>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {group.lines.length === 1 ? "1 item" : `${group.lines.length} items`}, about {formatMoney(orderTotal(group.lines))} at trade
                    </p>
                  </div>
                  <PanelList className="text-[15px]">
                    {group.lines.map((line) => (
                      <PanelRow key={line.slotId} className="items-baseline py-3.5">
                        <span>
                          <span className="font-medium">{line.productName}</span>
                          <span className="text-muted-foreground">
                            , {line.itemName} for {line.roomName}
                            {line.sku ? `, code ${line.sku}` : ""}
                            {line.locked ? ", locked" : ""}
                          </span>
                        </span>
                        <span>
                          {line.quantity} × {line.unitCostCents == null ? "price not known" : formatMoney(line.unitCostCents)}
                        </span>
                      </PanelRow>
                    ))}
                  </PanelList>
                  <div className="rounded-b-2xl border-t border-border/70 bg-background/40 px-6 py-6 sm:px-8">
                    <StartRequest projectId={project.id} supplierId={group.supplierId} supplierName={group.supplierName} hasLocked={group.lines.some((l) => l.locked)} />
                  </div>
                </Panel>
              </section>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

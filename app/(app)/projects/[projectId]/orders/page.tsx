import type { Metadata } from "next";
import Link from "next/link";
import { StartRequest } from "@/components/orders/order-forms";
import { PageHeader } from "@/components/shell/page-header";
import { getSupplier } from "@/lib/catalogue/queries";
import { formatTimestamp } from "@/lib/format";
import { lineStatusLabels, orderTotal, requestStatusLabels } from "@/lib/orders/compose";
import { loadProjectForOrders } from "@/lib/orders/load";
import { getRequest, listRequests, selectedBySupplier } from "@/lib/orders/queries";
import { formatMoney } from "@/lib/pricing/money";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Ordering" };

export default async function OrdersPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProjectForOrders(params);
  const [groups, requests] = await Promise.all([selectedBySupplier(ctx.studio.id, project.id), listRequests(ctx.studio.id, project.id)]);
  const details = await Promise.all(requests.map((r) => getRequest(ctx.studio.id, r.request.id)));
  const suppliers = await Promise.all(groups.map((g) => getSupplier(ctx.studio.id, g.supplierId)));

  return (
    <>
      <Link href={`/projects/${project.id}`} className="text-sm underline underline-offset-4">
        {project.name}
      </Link>
      <div className="mt-6">
        <PageHeader title="Ordering" intro="Check stock with each supplier, then send purchase orders and track them through to delivery." route="/projects/[projectId]/orders" />
      </div>

      {requests.length ? (
        <section className="rise mb-16">
          <h2 className="mb-4 text-2xl">Requests and Orders</h2>
          <ul className="divide-y divide-border border-y border-border">
            {requests.map(({ request, supplierName }, i) => {
              const lines = details[i]?.lines ?? [];
              const counts = new Map<string, number>();
              for (const l of lines) counts.set(l.status, (counts.get(l.status) ?? 0) + 1);
              return (
                <li key={request.id} className="flex flex-wrap items-baseline justify-between gap-4 py-4">
                  <span>
                    <Link href={`/projects/${project.id}/orders/${request.id}`} className="font-medium underline-offset-4 hover:underline">
                      {request.kind === "order" ? `Order ${request.poNumber ?? ""}` : "Stock Check"}, {supplierName}
                    </Link>
                    <span className="block text-sm text-muted-foreground">
                      {requestStatusLabels[request.status]}
                      {request.sentAt ? `, sent ${formatTimestamp(request.sentAt)}` : ""}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {[...counts.entries()].map(([status, n]) => `${n} ${lineStatusLabels[status as keyof typeof lineStatusLabels].toLowerCase()}`).join(", ")}
                    {request.kind === "order" ? `, ${formatMoney(orderTotal(lines))}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section>
        <h2 className="text-2xl">Selected Items by Supplier</h2>
        {groups.length === 0 ? (
          <p className="mt-3 text-muted-foreground">
            Nothing is selected yet.{" "}
            <Link href={`/projects/${project.id}/schedule`} className="text-foreground underline underline-offset-4">
              Choose products on the Selections page
            </Link>{" "}
            first.
          </p>
        ) : (
          groups.map((group, i) => (
            <section key={group.supplierId} aria-label={group.supplierName} className="mt-10">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h3 className="text-2xl">{group.supplierName}</h3>
                <p className="text-sm text-muted-foreground">
                  {group.lines.length === 1 ? "1 item" : `${group.lines.length} items`}, about {formatMoney(orderTotal(group.lines))} at trade
                </p>
              </div>
              {suppliers[i]?.orderEmail ? null : (
                <p className="mt-2 text-sm">
                  No order email is saved for this supplier.{" "}
                  <Link href={`/suppliers/${group.supplierId}`} className="underline underline-offset-4">
                    Add one
                  </Link>
                  , or enter it when you write the email.
                </p>
              )}
              <ul className="mt-3 divide-y divide-border border-y border-border text-[15px]">
                {group.lines.map((line) => (
                  <li key={line.slotId} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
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
                  </li>
                ))}
              </ul>
              <div className="mt-5">
                <StartRequest projectId={project.id} supplierId={group.supplierId} supplierName={group.supplierName} hasLocked={group.lines.some((l) => l.locked)} />
              </div>
            </section>
          ))
        )}
      </section>
    </>
  );
}

import { HandCoins } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DeliverySettingsForm } from "@/components/deliveries/deposit-forms";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState, Panel, PanelList, PanelRow, Pill, Stat, StatGrid } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { percentText } from "@/lib/finance/settings";
import { formatDate } from "@/lib/format";
import { bucketPayments, sumPayments, type PaymentDue } from "@/lib/orders/deposits";
import { allSupplierPayments, getDeliverySettings } from "@/lib/orders/supplier-payments";
import { formatMoney, formatPercent } from "@/lib/pricing/money";
import { todayInBrisbane } from "@/lib/xero/drafts";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Supplier Payments" };

// What the studio owes suppliers on its purchase orders, and when. Trade cost, so only for people who can see costs.
export default async function SupplierPaymentsPage() {
  const ctx = await requirePermission("projects.manage");
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  if (!can(actor, "projects.view_costs")) redirect("/dashboard");
  const today = todayInBrisbane();
  const [payments, settings] = await Promise.all([allSupplierPayments(ctx.studio.id, today), getDeliverySettings(ctx.studio.id)]);
  const buckets = bucketPayments(payments, today);
  const groups: { key: string; title: string; description: string; list: PaymentDue[]; warn?: boolean }[] = [
    { key: "overdue", title: "Overdue", description: "The due date has passed.", list: buckets.overdue, warn: true },
    { key: "this", title: "Due This Week", description: "From today to Sunday.", list: buckets.thisWeek },
    { key: "next", title: "Due Next Week", description: "Monday to Sunday of next week.", list: buckets.nextWeek },
    { key: "later", title: "Due Later", description: "After next week.", list: buckets.later },
    { key: "undated", title: "No Date Yet", description: "Balances with no ship or delivery date. Add a date on the order or on the Receiving page.", list: buckets.undated },
  ];

  return (
    <>
      <PageHeader title="Supplier Payments" intro="Deposits and balances owed to suppliers on your purchase orders, by when they fall due. Amounts are at trade cost and include GST." route="/supplier-payments" />

      <StatGrid className="rise lg:grid-cols-4">
        <Stat label="Overdue" value={formatMoney(sumPayments(buckets.overdue))} tone={buckets.overdue.length ? "warn" : undefined} sub={buckets.overdue.length === 1 ? "1 payment" : `${buckets.overdue.length} payments`} />
        <Stat label="Due This Week" value={formatMoney(sumPayments(buckets.thisWeek))} sub={buckets.thisWeek.length === 1 ? "1 payment" : `${buckets.thisWeek.length} payments`} />
        <Stat label="Due Next Week" value={formatMoney(sumPayments(buckets.nextWeek))} sub={buckets.nextWeek.length === 1 ? "1 payment" : `${buckets.nextWeek.length} payments`} />
        <Stat label="Due Later" value={formatMoney(sumPayments([...buckets.later, ...buckets.undated]))} sub={buckets.undated.length ? `${formatMoney(sumPayments(buckets.undated))} has no date yet` : "After next week"} />
      </StatGrid>

      {payments.length === 0 ? (
        <EmptyState className="mt-8" icon={HandCoins} title="Nothing Owed to Suppliers">
          Deposits and balances appear here once a purchase order has been sent. Record what you pay on each order&rsquo;s page.
        </EmptyState>
      ) : (
        <div className="mt-8 grid gap-6">
          {groups
            .filter((g) => g.list.length)
            .map((group) => (
              <Panel key={group.key} title={group.title} description={`${group.description} ${formatMoney(sumPayments(group.list))} in total.`} flush>
                <PanelList label={group.title}>
                  {group.list.map((p) => (
                    <PanelRow key={`${p.requestId}-${p.kind}`} className="items-baseline">
                      <span className="min-w-0">
                        <Link href={`/projects/${p.projectId}/orders/${p.requestId}`} className="font-medium underline-offset-4 hover:underline">
                          {p.supplierName}
                          {p.poNumber ? `, Order ${p.poNumber}` : ""}
                        </Link>
                        <span className="block text-sm text-muted-foreground">
                          {p.projectName}. {p.dueDate ? `Due ${formatDate(p.dueDate)}` : "No due date yet"}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-3">
                        <Pill tone={group.warn ? "warn" : p.kind === "deposit" ? "clay" : "slate"}>{p.kind === "deposit" ? "Deposit" : "Balance"}</Pill>
                        <span className="font-medium">{formatMoney(p.amountCents)}</span>
                      </span>
                    </PanelRow>
                  ))}
                </PanelList>
              </Panel>
            ))}
        </div>
      )}

      <Panel className="mt-10" title="Deposit Defaults" description="Used for a new order until you enter its own terms, and for the check that a client has paid before their items are ordered.">
        {can(actor, "studio.manage_accounting") ? (
          <DeliverySettingsForm key={`${settings.customDepositBps}-${settings.standardDepositBps}-${settings.clientShareBps}`} initial={{ customDepositPercent: percentText(settings.customDepositBps), standardDepositPercent: percentText(settings.standardDepositBps), clientSharePercent: percentText(settings.clientShareBps) }} />
        ) : (
          <p className="max-w-3xl text-muted-foreground">
            Suppliers are assumed to want {formatPercent(settings.customDepositBps)} up front on custom and made to order pieces and {formatPercent(settings.standardDepositBps)} on everything else. Clients pay {formatPercent(settings.clientShareBps)} before their items are ordered. A studio admin can change these.
          </p>
        )}
      </Panel>
    </>
  );
}

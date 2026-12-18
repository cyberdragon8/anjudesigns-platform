import { and, desc, eq } from "drizzle-orm";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import type { Metadata } from "next";
import Link from "next/link";
import { BillRow, InvoiceRow, NewBill, NewInvoice, PayBills, RefreshMoney } from "@/components/accounting/money-forms";
import { HelpTip } from "@/components/help-tip";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill, Stat, StatGrid } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { cardPayments, invoices } from "@/lib/db/schema";
import { formatDate, formatTimestamp } from "@/lib/format";
import { cardPaymentLabel, xeroRecordLabel } from "@/lib/payments/amounts";
import { cardPaymentsEnabled } from "@/lib/payments/stripe";
import { loadProjectForOrders } from "@/lib/orders/load";
import { formatMoney } from "@/lib/pricing/money";
import { getConnection } from "@/lib/xero/client";
import { addDays, todayInBrisbane } from "@/lib/xero/drafts";
import { reconcile, statusLabels } from "@/lib/xero/payloads";
import { invoiceableItems, ordersAwaitingBill, projectMoney } from "@/lib/xero/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Invoices and Bills" };

const kindLabels: Record<string, string> = { deposit: "Deposit", progress: "Progress Payment", final: "Final Invoice" };

export default async function MoneyPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProjectForOrders(params);
  const [money, schedule, awaiting, connection, cards] = await Promise.all([
    projectMoney(ctx.studio.id, project.id),
    invoiceableItems(ctx.studio.id, project.id),
    ordersAwaitingBill(ctx.studio.id, project.id),
    getConnection(ctx.studio.id),
    // Card payments clients have made or started on this project's invoices.
    db
      .select({ payment: cardPayments, title: invoices.title, number: invoices.xeroNumber })
      .from(cardPayments)
      .innerJoin(invoices, eq(cardPayments.invoiceId, invoices.id))
      .where(and(eq(cardPayments.studioId, ctx.studio.id), eq(invoices.projectId, project.id)))
      .orderBy(desc(cardPayments.createdAt))
      .limit(50),
  ]);
  const admin = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_accounting");
  const ready = connection?.status === "connected" && Boolean(connection.salesAccountCode && connection.salesTaxType && connection.purchasesAccountCode && connection.purchasesTaxType);
  const totals = reconcile({ invoices: money.invoices, bills: money.bills, plannedSellCents: schedule.sellCents, plannedCostCents: schedule.costCents });
  const today = todayInBrisbane();
  const approved = money.bills.filter((b) => b.status === "approved");

  const figures: { label: string; value: number; tip?: "money.margin" }[] = [
    { label: "Invoiced to Client", value: totals.invoicedCents },
    { label: "Received From Client", value: totals.receivedCents },
    { label: "Still to Invoice", value: totals.stillToInvoiceCents },
    { label: "Billed by Suppliers", value: totals.billedCents },
    { label: "Paid to Suppliers", value: totals.paidCents },
    { label: "Owed to Suppliers", value: totals.owedToSuppliersCents },
    { label: "Planned Margin", value: totals.plannedMarginCents, tip: "money.margin" },
    { label: "Margin So Far", value: totals.actualMarginCents },
  ];

  return (
    <>
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Invoices and Bills" }]} />
      <div>
        <PageHeader title="Invoices and Bills" intro="Invoice the client, record supplier bills, and see what has been paid. Everything is sent to Xero, and payments recorded there show here." route="/projects/[projectId]/money">
          {ready ? <RefreshMoney projectId={project.id} /> : null}
        </PageHeader>
      </div>

      {ready ? null : (
        <p role="status" className="mb-10 max-w-3xl rounded-2xl border-l-4 border-destructive bg-card px-6 py-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          {connection?.status === "needs_reconnect" ? "Xero needs to be connected again before anything can be sent." : connection ? "Xero is connected, but the accounts and tax rates have not been chosen yet." : "Xero is not connected yet. You can prepare invoices and bills here, and send them once it is."}{" "}
          {admin ? (
            <Link href="/settings/accounting" className="underline underline-offset-4">
              Open Accounting Settings
            </Link>
          ) : (
            "Ask a studio admin to set this up in Accounting settings."
          )}
        </p>
      )}

      <section className="rise" aria-label="Money summary">
        <StatGrid className="grid-cols-2 lg:grid-cols-4">
          {figures.map((f) => (
            <Stat key={f.label} label={f.label} value={formatMoney(f.value)} help={f.tip ? <HelpTip tip={f.tip} /> : null} />
          ))}
        </StatGrid>
        <p className="mt-3 text-sm text-muted-foreground">All amounts include GST. Drafts and voided documents are not counted.</p>
      </section>

      <section className="rise mt-14" aria-label="Client invoices">
        <Panel as="div" title="Client Invoices" flush>
          {money.invoices.length ? (
            <ul className="divide-y divide-border/70">
              {money.invoices.map((invoice) => (
                <InvoiceRow
                  key={invoice.id}
                  projectId={project.id}
                  canSend={ready}
                  invoice={{
                    id: invoice.id,
                    heading: `${kindLabels[invoice.kind] ?? invoice.kind}${invoice.xeroNumber ? ` ${invoice.xeroNumber}` : ""}`,
                    status: invoice.status,
                    statusLabel: invoice.status === "in_xero" ? (invoice.xeroStatus === "DRAFT" ? "Draft in Xero" : "Awaiting Payment") : (statusLabels[invoice.status] ?? invoice.status),
                    total: formatMoney(invoice.totalCents),
                    paid: invoice.amountPaidCents > 0 ? formatMoney(invoice.amountPaidCents) : null,
                    due: formatDate(invoice.dueDate),
                    onlineUrl: invoice.onlineUrl,
                    problem: invoice.syncError,
                    lines: invoice.lines.map((l) => ({ id: l.id, description: l.description, quantity: l.quantity, amount: formatMoney(l.quantity * l.unitCents) })),
                    payments: invoice.payments.map((p) => ({ id: p.id, text: `${formatMoney(p.amountCents)} on ${formatDate(p.paidOn)}` })),
                  }}
                />
              ))}
            </ul>
          ) : (
            <p className="px-6 py-6 text-muted-foreground sm:px-8">No invoices yet.</p>
          )}
          <div className="rounded-b-2xl border-t border-border/70 bg-background/40 px-6 py-7 sm:px-8">
            <h3 className="mb-1 text-2xl">New Invoice</h3>
            <p className="mb-5 max-w-2xl text-sm text-muted-foreground">
              Worked out from the products selected on this project at the client&apos;s prices, {formatMoney(schedule.sellCents)} in total. It is saved as a draft for you to check before it goes to Xero.
            </p>
            <NewInvoice projectId={project.id} defaultDue={addDays(today, 14)} />
          </div>
        </Panel>
      </section>

      {cards.length || cardPaymentsEnabled() ? (
        <section className="rise mt-6" aria-label="Card payments">
          <Panel as="div" title="Card Payments" description="Payments clients made by card from their portal. Each one is marked paid here and recorded in Xero against the invoice." flush>
            {cards.length ? (
              <ul className="divide-y divide-border/70">
                {cards.map(({ payment, title, number }) => {
                  const state = cardPaymentLabel(payment);
                  const xeroState = xeroRecordLabel(payment);
                  return (
                    <li key={payment.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-4 sm:px-8">
                      <span className="min-w-0">
                        <span className="font-medium">
                          {title}
                          {number ? `, ${number}` : ""}
                        </span>
                        <span className="mt-1 block text-sm text-muted-foreground">
                          {payment.paidAt ? `Paid ${formatTimestamp(payment.paidAt)}` : `Started ${formatTimestamp(payment.createdAt)}`}
                          {payment.feeCents != null ? `, provider fee ${formatMoney(payment.feeCents)}` : ""}
                        </span>
                        {payment.status === "paid" && payment.xeroStatus !== "recorded" && payment.xeroError ? <span className="mt-1 block text-sm font-medium text-destructive">{payment.xeroError}</span> : null}
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="mr-2 font-heading text-[1.5rem] leading-none">{formatMoney(payment.amountCents)}</span>
                        <Pill tone={state.tone}>{state.label}</Pill>
                        {xeroState ? <Pill tone={xeroState.tone}>{xeroState.label}</Pill> : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-6 py-6 text-muted-foreground sm:px-8">No card payments yet. Clients see Pay by Card on approved invoices in their portal.</p>
            )}
          </Panel>
        </section>
      ) : null}

      <section className="rise mt-6" aria-label="Supplier bills">
        <Panel as="div" title="Supplier Bills" flush>
          {money.bills.length ? (
            <ul className="divide-y divide-border/70">
              {money.bills.map((bill) => (
                <BillRow
                  key={bill.id}
                  projectId={project.id}
                  canSend={ready}
                  canApprove={admin}
                  bill={{
                    id: bill.id,
                    heading: `${bill.supplierName}, ${bill.supplierReference}`,
                    order: bill.poNumber,
                    status: bill.status,
                    statusLabel: bill.status === "in_xero" ? "Awaiting Approval" : (statusLabels[bill.status] ?? bill.status),
                    total: formatMoney(bill.totalCents),
                    paid: bill.amountPaidCents > 0 ? formatMoney(bill.amountPaidCents) : null,
                    due: formatDate(bill.dueDate),
                    problem: bill.syncError,
                    lines: bill.lines.map((l) => ({ id: l.id, description: l.description, quantity: l.quantity, amount: formatMoney(l.quantity * l.unitCents) })),
                    payments: bill.payments.map((p) => ({ id: p.id, text: `${formatMoney(p.amountCents)} on ${formatDate(p.paidOn)}` })),
                  }}
                />
              ))}
            </ul>
          ) : (
            <p className="px-6 py-6 text-muted-foreground sm:px-8">No bills yet.</p>
          )}

          {admin && approved.length ? (
            <div className="border-t border-border/70 px-6 py-7 sm:px-8">
              <h3 className="mb-1 flex items-center gap-2 text-2xl">
                Pay Approved Bills <HelpTip tip="money.batch" />
              </h3>
              <p className="mb-5 max-w-2xl text-sm text-muted-foreground">Adds the bills you tick to one batch payment in Xero. Xero marks them as paid and gives you the file to load into your bank. No money moves until you do that.</p>
              <PayBills projectId={project.id} bankChosen={Boolean(connection?.bankAccountId)} bills={approved.map((b) => ({ id: b.id, label: `${b.supplierName}, ${b.supplierReference}`, amount: formatMoney(b.totalCents - b.amountPaidCents) }))} />
            </div>
          ) : null}

          <div className="rounded-b-2xl border-t border-border/70 bg-background/40 px-6 py-7 sm:px-8">
            <h3 className="mb-1 text-2xl">Record a Supplier Bill</h3>
            {awaiting.length ? (
              <>
                <p className="mb-5 max-w-2xl text-sm text-muted-foreground">When a supplier invoices you for a purchase order, record it here. The lines come from the order, and any difference from the supplier&apos;s total, such as freight, is added as its own line.</p>
                <NewBill projectId={project.id} today={today} defaultDue={addDays(today, 30)} orders={awaiting.map((o) => ({ value: o.id, label: `${o.poNumber ?? "Order"}, ${o.supplierName}` }))} />
              </>
            ) : (
              <p className="max-w-2xl text-sm text-muted-foreground">
                No sent purchase order is waiting for a bill. Bills are recorded against purchase orders, which are sent from{" "}
                <Link href={`/projects/${project.id}/orders`} className="underline underline-offset-4">
                  Ordering
                </Link>
                .
              </p>
            )}
          </div>
        </Panel>
      </section>
    </>
  );
}

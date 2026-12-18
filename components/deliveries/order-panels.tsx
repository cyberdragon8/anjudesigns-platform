import Link from "next/link";
import { DepositForm, OverrideForm } from "@/components/deliveries/deposit-forms";
import { Panel, Pill } from "@/components/ui/panel";
import { percentText } from "@/lib/finance/settings";
import { formatDate, formatTimestamp } from "@/lib/format";
import { balanceDueWhenLabels, depositPosition, depositStateLabels, type DepositState } from "@/lib/orders/deposits";
import { billsForSupplier, getDeliverySettings, loadOrdersForPayments, orderClientShare } from "@/lib/orders/supplier-payments";
import { formatMoney, formatPercent, moneyInputValue } from "@/lib/pricing/money";
import { todayInBrisbane } from "@/lib/xero/drafts";

// The money side of one purchase order, shown on the order's page: whether the client has paid their share before
// it is placed, and what the supplier needs paid. Trade cost, so only for people who can see costs. The order page
// already checks that.

export const depositTone: Record<DepositState, "warn" | "good" | "brand" | "neutral"> = { deposit_due: "warn", deposit_paid: "brand", balance_due: "warn", paid_in_full: "good" };

const figure = "min-w-0 rounded-xl bg-background/70 px-4 py-3 ring-1 ring-foreground/[0.06]";

export async function OrderPanels({ studioId, request, lines, supplierId }: { studioId: string; request: { id: string; projectId: string; kind: string; status: string }; lines: { slotId: string | null; quantity: number }[]; supplierId: string }) {
  if (request.kind !== "order") return null;
  const today = todayInBrisbane();
  const [client, [order], settings, bills] = await Promise.all([
    orderClientShare(studioId, request, lines),
    loadOrdersForPayments(studioId, { requestId: request.id, includeDrafts: true }),
    getDeliverySettings(studioId),
    billsForSupplier(studioId, request.projectId, supplierId),
  ]);
  if (!order) return null;
  const draft = request.status === "draft";
  const { share, override } = client;
  const position = depositPosition({ totalCents: order.totalCents, terms: order.terms, billPaidCents: order.billPaidCents, balanceDue: order.balanceDue, today });
  const d = order.deposit;

  return (
    <>
      {/* Before sending: has the client paid their share? After sending, only the record of an override is kept on show. */}
      {draft || override ? (
        <section aria-label="Client payment" className="mt-6">
          <Panel as="div" title="Client Payment" description={`The agreement asks for ${formatPercent(client.shareBps)} of the fit-out cost before orders are placed.`}>
            <p className="max-w-3xl">
              The client has paid <span className="font-semibold">{formatMoney(share.receivedCents)}</span>. Their share of everything ordered so far, with this order, is <span className="font-semibold">{formatMoney(share.requiredCents)}</span>.
            </p>
            {share.ok ? (
              <p className="mt-3 max-w-3xl text-[var(--success)]">The client has paid enough for this order to be placed.</p>
            ) : override ? (
              <p className="mt-3 max-w-3xl rounded-xl bg-background/70 px-4 py-3 ring-1 ring-foreground/[0.06]">
                <span className="font-semibold">Ordering before payment was allowed{override.byName ? ` by ${override.byName}` : ""}</span> on {formatTimestamp(override.createdAt)}, when {formatMoney(override.receivedCents)} of {formatMoney(override.requiredCents)} had been paid. Reason: {override.reason}
              </p>
            ) : (
              <>
                <p role="status" className="mt-3 max-w-3xl rounded-xl border-l-4 border-destructive bg-destructive/[0.05] px-4 py-3">
                  <span className="font-semibold">The client is {formatMoney(share.shortfallCents)} short of their share.</span> Raise or chase their invoice first. Once ordered, items cannot be returned. To send this order anyway, record why below.{" "}
                  <Link href={`/projects/${request.projectId}/money`} className="underline underline-offset-4">
                    Open Invoices and Bills
                  </Link>
                </p>
                <div className="mt-5">
                  <OverrideForm requestId={request.id} />
                </div>
              </>
            )}
          </Panel>
        </section>
      ) : null}

      <section aria-label="Supplier payments" className="mt-6">
        <Panel
          as="div"
          title="Supplier Payments"
          description="What this supplier needs paid, at trade cost including GST. Custom and made to order pieces usually need a deposit when ordered and the balance before they ship."
          action={draft ? undefined : <Pill tone={depositTone[position.state]}>{depositStateLabels[position.state]}</Pill>}
        >
          <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Order Total", value: formatMoney(position.totalCents) },
              { label: "Deposit Required", value: formatMoney(position.requiredCents) },
              { label: "Paid So Far", value: formatMoney(position.paidCents) },
              { label: "Still to Pay", value: formatMoney(position.depositOwingCents + position.balanceOwingCents), sub: order.balanceDue ? `Balance due ${formatDate(order.balanceDue)}` : `Balance due ${balanceDueWhenLabels[order.terms.balanceDueWhen].toLowerCase()}` },
            ].map((f) => (
              <div key={f.label} className={figure}>
                <dt className="text-sm text-muted-foreground">{f.label}</dt>
                <dd className="mt-1">
                  <span className="block font-heading text-[1.5rem] leading-none">{f.value}</span>
                  {f.sub ? <span className="mt-1.5 block text-xs text-muted-foreground">{f.sub}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
          <DepositForm
            key={d?.updatedAt.getTime() ?? 0}
            requestId={request.id}
            customPercent={percentText(settings.customDepositBps)}
            bills={bills.map((b) => ({ value: b.id, label: `${b.supplierReference}, ${formatMoney(b.totalCents)}` }))}
            initial={{
              customOrder: order.terms.customOrder,
              depositKind: order.terms.depositKind,
              depositPercent: percentText(order.terms.depositBps),
              depositAmount: order.terms.depositKind === "amount" ? moneyInputValue(order.terms.depositAmountCents) : "",
              depositPaid: d?.depositPaidCents ? moneyInputValue(d.depositPaidCents) : "",
              depositPaidOn: d?.depositPaidOn ?? "",
              depositReference: d?.depositReference ?? "",
              depositBillId: d?.depositBillId ?? "",
              balanceDueWhen: order.terms.balanceDueWhen,
              balanceDueDate: d?.balanceDueDate ?? "",
              balancePaid: d?.balancePaidCents ? moneyInputValue(d.balancePaidCents) : "",
              balancePaidOn: d?.balancePaidOn ?? "",
              balanceReference: d?.balanceReference ?? "",
            }}
          />
        </Panel>
      </section>
    </>
  );
}

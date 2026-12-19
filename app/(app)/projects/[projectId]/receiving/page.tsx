import { PackageCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LineDatesForm } from "@/components/deliveries/delivery-forms";
import { ReceiveLine, RemoveReceiptButton } from "@/components/deliveries/receiving-forms";
import { arrivalText, LineState } from "@/components/deliveries/receiving-parts";
import { SectionHeader } from "@/components/shell/page-header";
import { EmptyState, Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { destinationLabel, destinations, windowText, type Destination } from "@/lib/deliveries/calendar";
import { calendarData, etaHistory, listClaims, projectBalance, rollUpByOrder, rollUpLines, upcomingSiteDeliveries, type ReceivingLine } from "@/lib/deliveries/queries";
import { claimHolds, claimStatusLabel, conditionLabel, deliveryOnHold, finalInvoicePrompt, rollUpText } from "@/lib/deliveries/receiving";
import { formatDate, formatTimestamp } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { projectPrefix } from "@/lib/storage";
import { todayInBrisbane } from "@/lib/xero/drafts";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Receiving" };

const banner = "rise mb-8 max-w-3xl rounded-2xl border-l-4 bg-card px-6 py-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]";

export default async function ReceivingPage({ params, searchParams }: PageProps<"/projects/[projectId]/receiving">) {
  const [{ ctx, project }, search] = await Promise.all([loadProject(params), searchParams]);
  const today = todayInBrisbane();
  const base = `/projects/${project.id}`;
  const [data, claimRows, balance] = await Promise.all([calendarData(ctx.studio.id, today, project.id), listClaims(ctx.studio.id, project.id), projectBalance(ctx.studio.id, project.id)]);
  const showCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const history = await etaHistory(ctx.studio.id, data.lines.map((l) => l.lineId));

  // The whole project, or just the rooms chosen. The final invoice prompt follows the same choice.
  const rooms = [...new Set(data.lines.map((l) => l.roomName))].sort((a, b) => a.localeCompare(b));
  const asked = (Array.isArray(search.room) ? search.room : typeof search.room === "string" ? [search.room] : []).filter((r) => rooms.includes(r));
  const lines = asked.length ? data.lines.filter((l) => asked.includes(l.roomName)) : data.lines;
  const roll = rollUpLines(lines);
  const byOrder = rollUpByOrder(lines);
  const orders = [...new Set(lines.map((l) => l.requestId))].map((id) => ({ id, lines: lines.filter((l) => l.requestId === id) }));
  const openClaims = claimRows.filter((c) => claimHolds(c.claim.status));
  const upcoming = upcomingSiteDeliveries(data.entries, data.lines, today);
  const uploadPrefix = projectPrefix(ctx.studio.id, project.id);
  const scope = asked.length ? (asked.length === 1 ? asked[0] : `${asked.length} rooms`) : "this project";

  return (
    <>
      <SectionHeader title="Receiving" intro="Tick goods off as they arrive, at the site, the studio, the warehouse or a receiver. Anything damaged or wrong opens a claim with the supplier." route="/projects/[projectId]/receiving">
        <Link href={`${base}/calendar`} className="inline-flex h-10 items-center rounded-full px-4 font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 pointer-coarse:h-11">
          Open the Calendar
        </Link>
      </SectionHeader>

      {data.lines.length === 0 ? (
        <EmptyState icon={PackageCheck} title="Nothing Is on Order Yet" action={showCosts ? <Link href={`${base}/orders`} className="inline-flex h-11 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background pointer-fine:h-10">Open Ordering</Link> : undefined}>
          Once a purchase order has been sent to a supplier, its items appear here to be received.
        </EmptyState>
      ) : (
        <>
          {finalInvoicePrompt(roll, balance.hasFinalInvoice) ? (
            <p role="status" className={`${banner} border-[var(--success)]`}>
              <span className="font-semibold">Everything for {scope} has been received.</span> It is time to raise the final balance invoice, which is due before delivery and installation.{" "}
              {showCosts ? (
                <Link href={`${base}/money`} className="underline underline-offset-4">
                  Raise the Final Invoice
                </Link>
              ) : (
                "Ask someone who looks after invoices to raise it."
              )}
            </p>
          ) : null}
          {deliveryOnHold(balance.owingCents, upcoming.length) ? (
            <p role="status" className={`${banner} border-destructive`}>
              <span className="font-semibold">
                {upcoming.length === 1 ? "A delivery or install is booked" : `${upcoming.length} deliveries or installs are booked`} and the client still owes {formatMoney(balance.owingCents)}.
              </span>{" "}
              The agreement asks for the final balance before delivery and installation.
            </p>
          ) : null}

          <div className="rise mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <p>
              <span className="block font-heading text-[2rem] leading-none">{rollUpText(roll)}</span>
              <span className="mt-2 block text-sm text-muted-foreground">
                {[asked.length ? `Showing ${scope}` : null, roll.held ? (roll.held === 1 ? "1 held by a claim" : `${roll.held} held by claims`) : null, lines.some((l) => l.late) ? `${lines.filter((l) => l.late).length} running late` : null].filter(Boolean).join(". ") || "Across every purchase order on this project"}
              </span>
            </p>
            {rooms.length > 1 ? (
              <form method="get" action={`${base}/receiving`} aria-label="Choose rooms" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                {rooms.map((room) => (
                  <label key={room} className="flex min-h-11 items-center gap-2 pointer-fine:min-h-0">
                    <input type="checkbox" name="room" value={room} defaultChecked={asked.includes(room)} className="size-4 accent-[var(--foreground)]" />
                    {room}
                  </label>
                ))}
                <button type="submit" className="inline-flex h-11 items-center rounded-full px-4 font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 pointer-fine:h-9">
                  Show These Rooms
                </button>
                {asked.length ? (
                  <Link href={`${base}/receiving`} className="underline underline-offset-4">
                    Show Every Room
                  </Link>
                ) : null}
              </form>
            ) : null}
          </div>

          {claimRows.length ? (
            <Panel className="mb-8" title="Claims" description={openClaims.length ? "Open claims hold their item as not delivered until a replacement arrives or the supplier credits it." : "Every claim on this project is finished."} flush>
              <PanelList label="Claims">
                {claimRows.map(({ claim, productName, supplierName }) => (
                  <PanelRow key={claim.id} className="items-baseline">
                    <span className="min-w-0">
                      <Link href={`${base}/receiving/claims/${claim.id}`} className="font-medium underline-offset-4 hover:underline">
                        {conditionLabel(claim.kind)}: {productName}
                      </Link>
                      <span className="block text-sm text-muted-foreground">
                        {supplierName}, quantity {claim.quantity}, opened {formatTimestamp(claim.createdAt)}
                      </span>
                    </span>
                    <Pill tone={claimHolds(claim.status) ? "warn" : "neutral"}>{claimStatusLabel(claim.status)}</Pill>
                  </PanelRow>
                ))}
              </PanelList>
            </Panel>
          ) : null}

          <div className="grid gap-6">
            {orders.map((order) => {
              const first = order.lines[0];
              return (
                <section key={order.id} aria-label={`Order ${first.poNumber ?? ""} from ${first.supplierName}`}>
                  <Panel
                    as="div"
                    flush
                    title={
                      <>
                        Order {first.poNumber ?? ""}, {first.supplierName}
                      </>
                    }
                    description={rollUpText(byOrder.get(order.id)!)}
                    action={
                      showCosts ? (
                        <Link href={`${base}/orders/${order.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4 pointer-fine:min-h-0">
                          Open the Order
                        </Link>
                      ) : undefined
                    }
                  >
                    <ul className="divide-y divide-border/70">
                      {order.lines.map((line) => (
                        <ReceivingRow key={line.lineId} line={line} today={today} projectId={project.id} uploadPrefix={uploadPrefix} otherLines={data.lines.filter((l) => l.requestId === line.requestId).length - 1} history={history.filter((h) => h.lineId === line.lineId)} base={base} />
                      ))}
                    </ul>
                  </Panel>
                </section>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

type History = Awaited<ReturnType<typeof etaHistory>>;

function ReceivingRow({ line, today, projectId, uploadPrefix, otherLines, history, base }: { line: ReceivingLine; today: string; projectId: string; uploadPrefix: string; otherLines: number; history: History; base: string }) {
  const destination = (destinations as readonly string[]).includes(line.destination) ? (line.destination as Destination) : "site";
  const openClaim = line.claims.find((c) => claimHolds(c.status));
  return (
    <li className="grid gap-4 px-5 py-5 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="font-medium">{line.productName}</p>
          <p className="text-sm text-muted-foreground">
            {line.itemName} for {line.roomName}, quantity {line.quantity}
            {line.sku ? `, code ${line.sku}` : ""}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {arrivalText(line)}
            {line.bookedDate ? `, ${windowText(line.bookedFrom, line.bookedTo).toLowerCase()}` : ""}. Going to {destinationLabel(line.destination)}
            {line.destinationAddress ? `, ${line.destinationAddress}` : ""}.
          </p>
        </div>
        <LineState line={line} today={today} />
      </div>

      {openClaim ? (
        <p className="text-sm">
          Held by a claim.{" "}
          <Link href={`${base}/receiving/claims/${openClaim.id}`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 pointer-fine:min-h-0">
            Open the Claim
          </Link>
        </p>
      ) : null}

      {line.progress.state === "credited" ? null : (
        <ReceiveLine key={`${line.lineId}-${line.progress.outstandingQty}-${line.receipts.length}`} projectId={projectId} lineId={line.lineId} uploadPrefix={uploadPrefix} label={line.productName} outstanding={line.progress.outstandingQty} defaultLocation={destination} today={today} />
      )}

      {line.receipts.length ? (
        <ul aria-label={`Received so far for ${line.productName}`} className="grid gap-2 text-sm">
          {line.receipts.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-background/60 px-4 py-2.5 ring-1 ring-foreground/[0.06]">
              <span className="min-w-0 flex-1">
                <span className="font-medium">
                  {r.quantity} received {formatDate(r.receivedOn)}
                </span>
                <span className="text-muted-foreground">
                  , at the {destinationLabel(r.location).toLowerCase()}
                  {r.receivedByName ? `, by ${r.receivedByName}` : ""}
                  {r.condition === "good" ? "" : `, ${conditionLabel(r.condition).toLowerCase()}`}
                  {r.notes ? `. ${r.notes}` : ""}
                </span>
              </span>
              {r.photoIds.length ? (
                <span className="flex flex-wrap gap-1.5">
                  {r.photoIds.map((id, i) => (
                    <a key={id} href={`/api/receiving/photos/${id}`} target="_blank" rel="noreferrer" className="block size-11 overflow-hidden rounded-lg ring-1 ring-foreground/10">
                      {/* eslint-disable-next-line @next/next/no-img-element -- served privately to the studio that owns it */}
                      <img src={`/api/receiving/photos/${id}`} alt={`Photo ${i + 1} of ${line.productName} as received`} loading="lazy" className="size-full object-cover" />
                    </a>
                  ))}
                </span>
              ) : null}
              {r.condition === "good" ? <RemoveReceiptButton receiptId={r.id} label={`${r.quantity} received ${formatDate(r.receivedOn)}`} /> : null}
            </li>
          ))}
        </ul>
      ) : null}

      <details className="group rounded-xl ring-1 ring-foreground/[0.08]">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium marker:content-none">
          Delivery Dates for {line.productName}
          <span className="ml-auto text-muted-foreground group-open:hidden">Change</span>
          <span className="ml-auto hidden text-muted-foreground group-open:inline">Close</span>
        </summary>
        <div className="border-t border-border/70 px-4 pb-4 pt-4">
          <LineDatesForm
            key={`${line.lineId}-${line.expectedDeliveryDate}-${line.bookedDate}-${line.expectedShipDate}-${line.destination}`}
            lineId={line.lineId}
            label={line.productName}
            otherLines={otherLines}
            initial={{ expectedShipDate: line.expectedShipDate ?? "", expectedDeliveryDate: line.expectedDeliveryDate ?? "", etaReason: "", destination, destinationAddress: line.destinationAddress ?? "", bookedDate: line.bookedDate ?? "", bookedFrom: line.bookedFrom ?? "", bookedTo: line.bookedTo ?? "" }}
          />
          {history.length ? (
            <div className="mt-4">
              <h4 className="font-sans text-sm font-semibold">Expected Delivery Date History</h4>
              <ol className="mt-2 grid gap-1.5 text-sm text-muted-foreground">
                {history.map((h) => (
                  <li key={h.id}>
                    {formatTimestamp(h.changedAt)}: {h.previousDate ? `moved from ${formatDate(h.previousDate)} to ` : "set to "}
                    {h.newDate ? formatDate(h.newDate) : "no date"}
                    {h.changedByName ? ` by ${h.changedByName}` : ""}
                    {h.reason ? `. ${h.reason}` : ""}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      </details>
    </li>
  );
}

import { Pill } from "@/components/ui/panel";
import { daysLate } from "@/lib/deliveries/calendar";
import type { ReceivingLine } from "@/lib/deliveries/queries";
import { formatDate } from "@/lib/format";

// Small pieces shared by the Receiving screen and the studio wide Arriving list. Words only, never a coloured dot.

export function lineStateText(line: Pick<ReceivingLine, "progress">) {
  const p = line.progress;
  if (p.state === "claim") return "Claim Open";
  if (p.state === "received") return "Received";
  if (p.state === "credited") return "Credited";
  if (p.state === "part") return `${p.receivedQty} of ${p.orderedQty - p.creditedQty} Received`;
  return "Not Yet Received";
}

export function LineState({ line, today }: { line: ReceivingLine; today: string }) {
  const p = line.progress;
  const late = line.late && line.expectedDeliveryDate ? daysLate(line.expectedDeliveryDate, today) : 0;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Pill tone={p.state === "received" ? "good" : p.state === "claim" ? "warn" : p.state === "part" ? "brand" : "neutral"}>{lineStateText(line)}</Pill>
      {line.status === "backordered" && p.outstandingQty > 0 ? <Pill tone="ochre">On Back Order</Pill> : null}
      {late ? <Pill tone="warn">{late === 1 ? "1 Day Late" : `${late} Days Late`}</Pill> : null}
    </span>
  );
}

/** When it is expected or booked, in a sentence. */
export function arrivalText(line: Pick<ReceivingLine, "bookedDate" | "expectedDeliveryDate" | "expectedShipDate">) {
  if (line.bookedDate) return `Delivery booked for ${formatDate(line.bookedDate)}`;
  if (line.expectedDeliveryDate) return `Expected ${formatDate(line.expectedDeliveryDate)}`;
  if (line.expectedShipDate) return `Ships ${formatDate(line.expectedShipDate)}`;
  return "No date from the supplier yet";
}

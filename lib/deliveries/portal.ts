import { windowText } from "./calendar";

// What a client is told about deliveries: dates and item names only. Pure, so tests can check that no supplier,
// trade cost, internal note or claim detail can reach a client.

export type ClientDate = { key: string; date: string; label: string; title: string; window: string };
export type ClientItem = { key: string; productName: string; roomName: string; quantity: number; state: "arrived" | "booked" | "expected" | "delayed" | "on_order"; date: string | null };
export type ClientArrivals = { dates: ClientDate[]; items: ClientItem[]; arrived: number; total: number };

type EventIn = { id: string; kind: string; title: string; eventDate: string; startTime: string | null; endTime: string | null; status: string };
type LineIn = { lineId: string; productName: string; roomName: string; quantity: number; destination: string; expectedDeliveryDate: string | null; bookedDate: string | null; bookedFrom: string | null; bookedTo: string | null; progress: { state: string } };

export function clientArrivals(input: { events: EventIn[]; lines: LineIn[]; today: string }): ClientArrivals {
  // Clients see deliveries and install days. Trade bookings, site access and cancelled events stay with the studio.
  const dates: ClientDate[] = input.events
    .filter((e) => (e.kind === "delivery" || e.kind === "install") && e.status !== "cancelled" && e.eventDate >= input.today)
    .map((e) => ({ key: e.id, date: e.eventDate, label: e.kind === "install" ? "Install Day" : "Delivery", title: e.title, window: windowText(e.startTime, e.endTime) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const items = input.lines
    .filter((l) => l.progress.state !== "credited")
    .map((l): ClientItem => {
      const arrived = l.progress.state === "received";
      // A booked slot is only the client's business when it is coming to their home.
      const booked = !arrived && l.destination === "site" && l.bookedDate && l.bookedDate >= input.today ? l.bookedDate : null;
      const expected = l.expectedDeliveryDate;
      const state = arrived ? "arrived" : booked ? "booked" : expected && expected >= input.today ? "expected" : expected ? "delayed" : "on_order";
      return { key: l.lineId, productName: l.productName, roomName: l.roomName, quantity: l.quantity, state, date: arrived ? null : (booked ?? (state === "expected" ? expected : null)) };
    })
    .sort((a, b) => Number(a.state === "arrived") - Number(b.state === "arrived") || (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.roomName.localeCompare(b.roomName));
  return { dates, items, arrived: items.filter((i) => i.state === "arrived").length, total: items.length };
}

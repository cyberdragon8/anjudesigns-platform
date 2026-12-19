import "server-only";
import type { EventForEmail } from "@/lib/email/templates";
import { icsCalendar } from "./ics";

// The two emails the calendar sends: a booking to a trade, and a delivery or install notice to the client.
// Neither carries a price, a supplier's name or an internal note. The wording and layout are in lib/email/templates.

export { clientDeliveryEmail, tradeBookingEmail } from "@/lib/email/templates";

/** The calendar file attached to an email, so the booking can be added to a calendar with one tap. */
export function eventAttachment(event: EventForEmail, studioName: string, description: string) {
  const text = icsCalendar([{ uid: `event-${event.id}@studioanju.com.au`, date: event.eventDate, startTime: event.startTime, endTime: event.endTime, summary: event.title, description, location: event.location, status: event.status, updatedAt: event.updatedAt }], { name: studioName });
  return { filename: "booking.ics", content: Buffer.from(text, "utf8") };
}

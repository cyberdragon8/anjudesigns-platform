import "server-only";
import { escapeHtml, layout, note, para, quote } from "@/lib/email";
import { dayLabel, eventKindLabels, windowText, type EventKind } from "./calendar";
import { icsCalendar } from "./ics";

// The two emails the calendar sends: a booking to a trade, and a delivery or install notice to the client.
// Neither carries a price, a supplier's name or an internal note.

type EventForEmail = { id: string; kind: string; title: string; eventDate: string; startTime: string | null; endTime: string | null; location: string | null; status: string; updatedAt: Date };

const year = (date: string) => date.slice(0, 4);
const when = (e: EventForEmail) => `${dayLabel(e.eventDate)} ${year(e.eventDate)}, ${windowText(e.startTime, e.endTime).replace(/^All Day$/, "all day").replace(/^From /, "from ").replace(/^By /, "by ")}`;

const facts = (rows: [string, string | null][]) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;width:100%">${rows
    .filter((r): r is [string, string] => Boolean(r[1]))
    .map(([label, value]) => `<tr><td style="padding:8px 16px 8px 0;vertical-align:top;font-size:13px;color:#6f6a62;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:8px 0;font-size:15px;color:#141311">${escapeHtml(value)}</td></tr>`)
    .join("")}</table>`;

/** The calendar file attached to an email, so the booking can be added to a calendar with one tap. */
export function eventAttachment(event: EventForEmail, studioName: string, description: string) {
  const text = icsCalendar([{ uid: `event-${event.id}@studioanju.com.au`, date: event.eventDate, startTime: event.startTime, endTime: event.endTime, summary: event.title, description, location: event.location, status: event.status, updatedAt: event.updatedAt }], { name: studioName });
  return { filename: "booking.ics", content: Buffer.from(text, "utf8") };
}

export function tradeBookingEmail(input: { studioName: string; senderName: string; senderEmail: string; event: EventForEmail; tradeName: string | null; message: string }) {
  const { event } = input;
  const hello = `Hi ${input.tradeName?.split(" ")[0] ?? "there"},`;
  const subject = `Booking: ${event.title}, ${dayLabel(event.eventDate)}`;
  const lines = [`What: ${event.title}`, `When: ${when(event)}`, event.location ? `Where: ${event.location}` : null].filter(Boolean).join("\n");
  const text = `${hello}\n\n${input.studioName} would like to book you in. The details are below, and a calendar file is attached.\n\n${lines}${input.message ? `\n\n${input.message}` : ""}\n\nPlease reply to this email to confirm, or to let us know if the time does not suit.\n\nThank you,\n${input.senderName}\n${input.studioName}`;
  const html = layout(
    "A Booking for You",
    `${para(escapeHtml(hello))}${para(`${escapeHtml(input.studioName)} would like to book you in. The details are below, and a calendar file is attached so you can add it to your calendar.`)}${facts([["What", event.title], ["When", when(event)], ["Where", event.location]])}${input.message ? quote(input.message) : ""}${note(`Please reply to this email to confirm, or to let us know if the time does not suit. Replies go to ${escapeHtml(input.senderName)} at ${escapeHtml(input.studioName)}.`)}`,
    { eyebrow: "Trade Booking", preheader: `${event.title}, ${when(event)}`, reason: `You are receiving this because ${input.studioName} has booked you for a job.` },
  );
  return { subject, text, html };
}

export function clientDeliveryEmail(input: { studioName: string; senderName: string; clientName: string | null; event: EventForEmail; message: string }) {
  const { event } = input;
  const label = eventKindLabels[event.kind as EventKind] ?? "Delivery";
  const install = event.kind === "install";
  const hello = `Hi ${input.clientName?.split(" ")[0] ?? "there"},`;
  const title = install ? "Your Install Day Is Booked" : "Your Delivery Is Booked";
  const subject = `${title} for ${dayLabel(event.eventDate)}`;
  const lead = install ? "We have booked the day to install your pieces." : "We have booked a delivery for your project.";
  const text = `${hello}\n\n${lead} A calendar file is attached.\n\nWhat: ${event.title}\nWhen: ${when(event)}${event.location ? `\nWhere: ${event.location}` : ""}${input.message ? `\n\n${input.message}` : ""}\n\nPlease make sure someone is home and there is clear access. If the day does not suit, reply to this email and we will find another.\n\nThank you,\n${input.senderName}\n${input.studioName}`;
  const html = layout(
    title,
    `${para(escapeHtml(hello))}${para(`${lead} A calendar file is attached so you can add it to your calendar.`)}${facts([["What", event.title], ["When", when(event)], ["Where", event.location]])}${input.message ? quote(input.message) : ""}${note("Please make sure someone is home and there is clear access. If the day does not suit, reply to this email and we will find another. You can see everything that is arriving, and when, on your project home page.")}`,
    { eyebrow: label, preheader: `${event.title}, ${when(event)}`, reason: `You are receiving this because ${input.studioName} is working on your project.` },
  );
  return { subject, text, html };
}

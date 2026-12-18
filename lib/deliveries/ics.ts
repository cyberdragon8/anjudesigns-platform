// Writes calendar files (.ics) for email attachments and the calendar feed. Pure, so it can be tested.
// Times are Brisbane local time, which has no daylight saving.

export type IcsEvent = {
  uid: string;
  /** YYYY-MM-DD. */
  date: string;
  /** HH:MM. With no start time the event lasts all day. */
  startTime?: string | null;
  endTime?: string | null;
  summary: string;
  description?: string | null;
  location?: string | null;
  status?: string | null;
  updatedAt?: Date | null;
};

const escapeText = (value: string) => value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// Lines are at most 75 bytes. Longer ones continue on the next line after a space.
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    // Continuation lines start with a space, which counts toward their 75 bytes.
    if (size + bytes > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compactDate = (date: string) => date.replace(/-/g, "");
const compactTime = (time: string) => `${time.replace(":", "")}00`;
const utcStamp = (moment: Date) => moment.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

// An hour after the start, for events with no end time. Never runs past midnight.
function hourAfter(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h >= 23 ? "23:59" : `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const statusFor = (status: string | null | undefined) => (status === "cancelled" ? "CANCELLED" : status === "planned" ? "TENTATIVE" : "CONFIRMED");

export function icsEventLines(event: IcsEvent, now: Date): string[] {
  const lines = ["BEGIN:VEVENT", `UID:${escapeText(event.uid)}`, `DTSTAMP:${utcStamp(now)}`];
  if (event.startTime) {
    const end = event.endTime && event.endTime > event.startTime ? event.endTime : hourAfter(event.startTime);
    lines.push(`DTSTART;TZID=Australia/Brisbane:${compactDate(event.date)}T${compactTime(event.startTime)}`, `DTEND;TZID=Australia/Brisbane:${compactDate(event.date)}T${compactTime(end)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${compactDate(event.date)}`, `DTEND;VALUE=DATE:${compactDate(nextDay(event.date))}`);
  }
  lines.push(`SUMMARY:${escapeText(event.summary)}`);
  if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
  if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`);
  lines.push(`STATUS:${statusFor(event.status)}`);
  if (event.updatedAt) lines.push(`LAST-MODIFIED:${utcStamp(event.updatedAt)}`);
  lines.push("END:VEVENT");
  return lines;
}

/** A whole calendar file. The same text works as an email attachment and as a feed a calendar app subscribes to. */
export function icsCalendar(events: IcsEvent[], options: { name: string; now?: Date }): string {
  const now = options.now ?? new Date();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Studio Anju//Delivery Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(options.name)}`,
    "X-WR-TIMEZONE:Australia/Brisbane",
    "BEGIN:VTIMEZONE",
    "TZID:Australia/Brisbane",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+1000",
    "TZOFFSETTO:+1000",
    "TZNAME:AEST",
    "END:STANDARD",
    "END:VTIMEZONE",
    ...events.flatMap((event) => icsEventLines(event, now)),
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

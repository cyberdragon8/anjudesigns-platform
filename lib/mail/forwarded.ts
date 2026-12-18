// Reads a forwarded email, so a designer can forward mail from Outlook, Gmail or Apple Mail to a project's
// address and the original sender, date and words are recorded rather than the designer's forward.
// Pure functions, unit tested.

import { parseMailbox, type Mailbox } from "./address";

export type Forwarded = { from: Mailbox; date: Date | null; subject: string | null; to: string | null; body: string; note: string };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ZONES: Record<string, string> = { AEST: "+10:00", AEDT: "+11:00", ACST: "+09:30", ACDT: "+10:30", AWST: "+08:00", NZST: "+12:00", NZDT: "+13:00", UTC: "+00:00", GMT: "+00:00", BST: "+01:00" };

/**
 * Reads the loose dates mail programs write in a forwarded header, such as "Mon, 4 Jan 2027 at 9:12 AM",
 * "Monday, 4 January 2027 9:12 am", "4 January 2027 at 9:12:00 am AEST" or "Jan 4, 2027, 9:12 AM".
 * Without a time zone it is read as Brisbane time.
 */
export function parseLooseDate(value: string | null | undefined): Date | null {
  const v = (value ?? "").replace(/\s+/g, " ").trim();
  if (!v) return null;
  const monthAt = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase());
  let day: number, month: number, year: number;
  const dmy = v.match(/\b(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]{3,9})\.?,? (\d{4})\b/);
  const mdy = v.match(/\b([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/);
  const iso = v.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  const slash = v.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (dmy && monthAt(dmy[2]) >= 0) [day, month, year] = [Number(dmy[1]), monthAt(dmy[2]), Number(dmy[3])];
  else if (mdy && monthAt(mdy[1]) >= 0) [day, month, year] = [Number(mdy[2]), monthAt(mdy[1]), Number(mdy[3])];
  else if (iso) [day, month, year] = [Number(iso[3]), Number(iso[2]) - 1, Number(iso[1])];
  // Australian order: day first.
  else if (slash) [day, month, year] = [Number(slash[1]), Number(slash[2]) - 1, Number(slash[3])];
  else return null;

  const time = v.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?m\.?)?/i);
  let hour = time ? Number(time[1]) : 0;
  const minute = time ? Number(time[2]) : 0;
  const ampm = time?.[4]?.toLowerCase().replace(/\./g, "");
  if (ampm === "pm" && hour < 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;

  const numeric = v.match(/(?:GMT|UTC)?\s?([+-])(\d{2}):?(\d{2})\b/);
  const named = v.match(/\b(AEST|AEDT|ACST|ACDT|AWST|NZST|NZDT|UTC|GMT|BST)\b/);
  const offset = numeric ? `${numeric[1]}${numeric[2]}:${numeric[3]}` : named ? ZONES[named[1]] : "+10:00";
  const pad = (n: number) => String(n).padStart(2, "0");
  if (month < 0 || month > 11 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const date = new Date(`${year}-${pad(month + 1)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00${offset}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const MARKERS = [/^-{2,}\s*Forwarded message\s*-{2,}$/i, /^Begin forwarded message:?$/i, /^-{2,}\s*Original Message\s*-{2,}$/i, /^_{10,}$/, /^From:\s/i];

/**
 * Finds the forwarded email inside a forward. Returns null when the text does not look like a forward, so the
 * caller can record it as written. `note` is anything the person wrote above the forwarded part.
 */
export function parseForwarded(text: string): Forwarded | null {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const unquote = (line: string) => line.replace(/^>\s?/, "");
  for (let i = 0; i < lines.length; i++) {
    const line = unquote(lines[i]).trim();
    if (!MARKERS.some((re) => re.test(line))) continue;
    // A bare "From:" line only counts when it starts a header block.
    let start = /^From:\s/i.test(line) ? i : i + 1;
    while (start < lines.length && !unquote(lines[start]).trim()) start++;
    const headers: Record<string, string> = {};
    let j = start;
    let last: string | null = null;
    for (; j < lines.length; j++) {
      const raw = unquote(lines[j]);
      if (!raw.trim()) break;
      const header = raw.match(/^\s*\*?(From|Sent|Date|Subject|To|Cc)\*?:\s*(.*)$/i);
      if (header) {
        last = header[1].toLowerCase();
        headers[last] = header[2].trim();
      } else if (last && /^\s/.test(raw)) headers[last] += ` ${raw.trim()}`;
      else break;
    }
    if (!headers.from) continue;
    const from = parseMailbox(headers.from) ?? parseMailbox(headers.from.match(/\[mailto:([^\]]+)\]/)?.[1]) ?? nameOnly(headers.from);
    if (!from) continue;
    const body = lines
      .slice(j)
      .map(unquote)
      .join("\n")
      .trim();
    const note = lines
      .slice(0, i)
      .join("\n")
      .trim();
    return { from, date: parseLooseDate(headers.date ?? headers.sent), subject: headers.subject ?? null, to: headers.to ?? null, body, note };
  }
  return null;
}

// Outlook sometimes writes "From: Jordan Lee" with the address hidden. Keep the name, with no address.
function nameOnly(value: string): Mailbox | null {
  const name = value.replace(/<[^>]*>|\[mailto:[^\]]*\]/g, "").trim();
  return name ? { name, email: "" } : null;
}

/** Whether a subject says it is a forward. */
export function isForwardSubject(subject: string | null | undefined): boolean {
  return /^\s*(fw|fwd)\s*:/i.test(subject ?? "");
}

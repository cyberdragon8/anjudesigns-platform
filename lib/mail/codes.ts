// Project codes such as AD-0042, and the [AD-0042] tag on email subjects. Pure functions, unit tested.

const CODE = /^[A-Z]{1,5}-\d{4,6}$/;
const TAG = /\[([A-Za-z]{1,5}-\d{4,6})\]/;

/** The studio name's initials, for example "Anju Designs" gives AD. A one word name gives its first two letters. */
export function defaultPrefix(studioName: string): string {
  const words = studioName
    .normalize("NFKD")
    .replace(/[^A-Za-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "PR";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase().padEnd(2, "X");
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

/** A prefix as typed in settings: letters only, upper case, one to five of them. Null when it cannot be used. */
export function cleanPrefix(value: string | null | undefined): string | null {
  const v = (value ?? "").trim().toUpperCase();
  return /^[A-Z]{1,5}$/.test(v) ? v : null;
}

/** The code for a number, always at least four digits: AD-0042. */
export function formatProjectCode(prefix: string, n: number): string {
  return `${prefix}-${String(Math.max(1, Math.floor(n))).padStart(4, "0")}`;
}

export function isProjectCode(value: string | null | undefined): value is string {
  return CODE.test(value ?? "");
}

/** Adds [AD-0042] to the end of a subject, once. */
export function tagSubject(subject: string, code: string | null | undefined): string {
  const clean = subject.replace(/\s+/g, " ").trim();
  if (!code) return clean;
  if (clean.toUpperCase().includes(`[${code.toUpperCase()}]`)) return clean;
  return `${clean} [${code}]`;
}

/** The project code tagged in a subject, upper case, or null. */
export function codeFromSubject(subject: string | null | undefined): string | null {
  return (subject ?? "").match(TAG)?.[1]?.toUpperCase() ?? null;
}

/** A subject without Re:, Fwd: and code tags, for grouping replies into one thread and for display. */
export function baseSubject(subject: string | null | undefined): string {
  let s = (subject ?? "").replace(/\s+/g, " ").trim();
  for (;;) {
    const next = s
      .replace(/^(re|fw|fwd|aw|sv|antw)\s*(\[\d+\])?\s*:\s*/i, "")
      .replace(TAG, "")
      .replace(/\s+/g, " ")
      .trim();
    if (next === s) break;
    s = next;
  }
  return s || "(No Subject)";
}

/**
 * Takes private links out of an email before a copy is kept, such as a signing link that would let anyone who
 * reads it sign. A link counts as private when part of its path or query looks like a token.
 */
export function redactPrivateLinks(text: string): string {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return text.replace(/\bhttps?:\/\/[^\s<>"]+/g, (url) => {
    const rest = url.replace(/^https?:\/\/[^/]+/, "");
    // Record ids are not secrets: opening them still needs a sign in. Long random strings are.
    const secret = [...rest.matchAll(/[/=]([A-Za-z0-9_-]{20,})/g)].some((m) => !uuid.test(m[1]));
    return secret ? "[private link removed]" : url;
  });
}

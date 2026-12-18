// Email addresses: reading "Name <address>", building the studio's reply addresses, and working out what an
// address on an inbound domain points at. Pure functions, unit tested.

export type Mailbox = { name: string | null; email: string };

const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/;

export function isEmail(value: string | null | undefined): boolean {
  return EMAIL.test((value ?? "").trim());
}

/** Reads one address such as `Jordan Lee <jordan@example.com>` or `jordan@example.com`. Null when it has no address. */
export function parseMailbox(value: string | null | undefined): Mailbox | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const angle = raw.match(/^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/);
  if (angle) {
    const name = angle[1].trim().replace(/^"(.*)"$/, "$1").replace(/\\"/g, '"').trim();
    const email = angle[2].toLowerCase();
    return isEmail(email) ? { name: name || null, email } : null;
  }
  const bare = raw.replace(/^mailto:/i, "").toLowerCase();
  return isEmail(bare) ? { name: null, email: bare } : null;
}

/** Splits a typed list of addresses on commas and semicolons, ignoring those inside quoted names or angle brackets. */
export function splitAddresses(value: string | string[] | null | undefined): string[] {
  const parts: string[] = [];
  for (const chunk of Array.isArray(value) ? value : [value ?? ""]) {
    let current = "";
    let quoted = false;
    let angled = false;
    for (const ch of chunk ?? "") {
      if (ch === '"') quoted = !quoted;
      if (ch === "<") angled = true;
      if (ch === ">") angled = false;
      if ((ch === "," || ch === ";") && !quoted && !angled) {
        parts.push(current);
        current = "";
      } else current += ch;
    }
    parts.push(current);
  }
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** The valid addresses in a list, once each. */
export function parseMailboxList(value: string | string[] | null | undefined): Mailbox[] {
  const seen = new Set<string>();
  const out: Mailbox[] = [];
  for (const part of splitAddresses(value)) {
    const box = parseMailbox(part);
    if (box && !seen.has(box.email)) {
      seen.add(box.email);
      out.push(box);
    }
  }
  return out;
}

/** The parts of a typed list that are not valid addresses. */
export function invalidAddresses(value: string): string[] {
  return splitAddresses(value).filter((p) => !parseMailbox(p));
}

/** "Jordan Lee <jordan@example.com>", or the bare address. Quotes and angle brackets in names are removed. */
export function formatMailbox(box: Mailbox): string {
  const name = box.name?.replace(/[<>"\r\n]/g, "").trim();
  if (!name) return box.email;
  return /[,;:@()]/.test(name) ? `"${name}" <${box.email}>` : `${name} <${box.email}>`;
}

export function domainOf(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1).toLowerCase();
}

/** A tidy domain as typed in settings, such as reply.studio.com.au. Null when it is not a domain. */
export function cleanDomain(value: string | null | undefined): string | null {
  const v = (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
  return /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(v) ? v : null;
}

const TOKEN = /^[a-z0-9]{24}$/;
const CODE_PART = /^[a-z]{1,5}-\d{4,6}$/;

/**
 * The addresses a studio's mail uses. On the studio's own reply domain: inbox@, the project's code and a thread
 * address. On the platform's shared domain, the studio's slug goes in front so the address still finds the studio.
 */
export type AddressBook = { domain: string; shared: boolean; slug: string };

export function threadAddress(book: AddressBook, code: string | null | undefined, token: string): string {
  return `${(code ?? "mail").toLowerCase()}.${token.toLowerCase()}@${book.domain}`;
}

export function projectAddress(book: AddressBook, code: string): string {
  return `${book.shared ? `${book.slug}.` : ""}${code.toLowerCase()}@${book.domain}`;
}

export function studioInboxAddress(book: AddressBook): string {
  return `${book.shared ? book.slug : "inbox"}@${book.domain}`;
}

export type InboundTarget =
  | { kind: "thread"; token: string }
  | { kind: "legacy"; token: string }
  | { kind: "project"; code: string; slug: string | null }
  | { kind: "studio"; slug: string | null };

/**
 * What one address on an inbound domain points at. `shared` is true for the platform's shared domain, where the
 * studio is named by its slug, and false for a studio's own reply domain, where any other address reaches the
 * studio's general inbox. Addresses on other domains return null.
 */
export function parseInboundAddress(address: string, domains: { shared: string | null; own: string[] }): ({ domain: string } & InboundTarget) | null {
  const box = parseMailbox(address);
  if (!box) return null;
  const domain = domainOf(box.email);
  const shared = domains.shared?.toLowerCase() === domain;
  if (!shared && !domains.own.map((d) => d.toLowerCase()).includes(domain)) return null;
  const local = box.email.slice(0, box.email.lastIndexOf("@")).toLowerCase();

  const legacy = local.match(/^orders\+([a-z0-9]{24})$/);
  if (legacy) return { domain, kind: "legacy", token: legacy[1] };
  const parts = local.split(".");
  if (parts.length >= 2 && TOKEN.test(parts[parts.length - 1])) return { domain, kind: "thread", token: parts[parts.length - 1] };

  if (shared) {
    if (parts.length === 2 && CODE_PART.test(parts[1])) return { domain, kind: "project", code: parts[1].toUpperCase(), slug: parts[0] };
    if (parts.length === 1 && /^[a-z0-9][a-z0-9-]*$/.test(parts[0]) && !CODE_PART.test(parts[0])) return { domain, kind: "studio", slug: parts[0] };
    return null;
  }
  if (parts.length === 1 && CODE_PART.test(parts[0])) return { domain, kind: "project", code: parts[0].toUpperCase(), slug: null };
  // Anything else on a studio's own domain, such as inbox@ or projects@, reaches the studio's general inbox.
  return { domain, kind: "studio", slug: null };
}

/** Reads Message-ID style lists such as "<a@x> <b@y>" into bare ids without angle brackets. */
export function parseMessageIds(value: string | null | undefined): string[] {
  const ids = (value ?? "").match(/<[^<>\s]+>/g)?.map((id) => id.slice(1, -1)) ?? [];
  if (!ids.length && value?.trim() && !/\s/.test(value.trim())) ids.push(value.trim());
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))].slice(0, 50);
}

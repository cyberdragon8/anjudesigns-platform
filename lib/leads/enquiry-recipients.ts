// Who is told about a new website enquiry: every studio admin, plus any extra addresses named in
// ENQUIRY_NOTIFY_EMAILS (comma separated), such as a team member who is not on the platform yet.
// Each address is emailed once, whatever its capitals. Pure, so it is unit tested.

export type NoticeRecipient = { name: string; email: string };

const EMAIL = /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/;

/** A greeting name from an address with no name saved: "rebecca@example.com" becomes "Rebecca". */
function nameFromAddress(email: string): string {
  const local = email.split("@")[0].split(/[._+-]/)[0] ?? "";
  return local ? local[0].toUpperCase() + local.slice(1).toLowerCase() : "";
}

export function enquiryNoticeRecipients(admins: NoticeRecipient[], extra: string | null | undefined): NoticeRecipient[] {
  const seen = new Set<string>();
  const out: NoticeRecipient[] = [];
  const add = (r: NoticeRecipient) => {
    const key = r.email.trim().toLowerCase();
    if (!EMAIL.test(key) || seen.has(key)) return;
    seen.add(key);
    out.push({ name: r.name, email: r.email.trim() });
  };
  admins.forEach(add);
  for (const raw of (extra ?? "").split(",")) {
    const email = raw.trim();
    if (email) add({ name: nameFromAddress(email), email });
  }
  return out;
}

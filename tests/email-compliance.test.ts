import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyFooter, FOOTER_SLOT, footerHtml, footerText, formatAbn, identityLines } from "@/lib/email/footer";
import { allKinds, defaultSubscribed, getKind, isKindId, messageKinds, optionalKinds, optionalKindsFor, reasonLine, requireKind } from "@/lib/email/kinds";
import { logCsv, logHref, readLogParams } from "@/lib/email/log-view";
import { addEvent, composeSms, decide, EMAIL_LOG_RETENTION_MONTHS, emailLogRetentionCutoff, isStopMessage, isSubscribed, nextLogStatus, noState, redactCodes, redactForLog, skipLabels, SMS_STOP_LINE, statusLabel, type LogStatus } from "@/lib/email/rules";
import { readUnsubscribeToken, UNSUBSCRIBE_VALID_DAYS, unsubscribeHeaders, unsubscribeToken, unsubscribeUrls } from "@/lib/email/unsubscribe-token";

const secret = "test-secret-for-unsubscribe-links";
const studioId = "11111111-1111-4111-8111-111111111111";
const kind = (id: string) => requireKind(id);

// Every source file that could send a message.
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

describe("the kinds registry", () => {
  it("gives every kind a unique id, a name, an audience and a reason", () => {
    expect(new Set(allKinds.map((k) => k.id)).size).toBe(allKinds.length);
    for (const k of allKinds) {
      expect(k.name.trim(), k.id).not.toBe("");
      expect(k.audience.length, k.id).toBeGreaterThan(0);
      expect(k.reason.trim(), k.id).not.toBe("");
      expect(["service", "optional"], k.id).toContain(k.class);
      expect(/[–—]/.test(`${k.name}${k.reason}${k.description ?? ""}`), k.id).toBe(false);
      expect(/\bAI\b/.test(`${k.name}${k.reason}${k.description ?? ""}`), k.id).toBe(false);
    }
  });

  it("gives every optional kind a description and a consent rule, and no service kind either", () => {
    for (const k of optionalKinds) {
      expect(k.description, k.id).toBeTruthy();
      expect(k.consent, k.id).toBeTruthy();
    }
    for (const k of allKinds.filter((k) => k.class === "service")) expect(k.consent, k.id).toBeUndefined();
  });

  it("classes the messages people need as service and the ones they can do without as optional", () => {
    for (const id of ["sign_in_code", "passkey_added", "team_invite", "portal_invite", "signing_request", "agreement_request", "portal_message", "invoice", "payment_receipt", "supplier_order", "project_mail", "enquiry_acknowledgement", "enquiry_notice", "presentation_ready"]) expect(kind(id).class, id).toBe("service");
    for (const id of ["presentation_reminder", "payment_reminder", "payment_reminder_final", "weekly_summary", "monthly_summary", "mail_digest", "follow_up_nudge", "signing_reminder", "marketing"]) expect(kind(id).class, id).toBe("optional");
  });

  it("has the payment reminder kinds ready for finance, optional and for clients", () => {
    for (const id of ["payment_reminder", "payment_reminder_final"]) {
      expect(isKindId(id)).toBe(true);
      expect(kind(id).class).toBe("optional");
      expect(kind(id).audience).toEqual(["client"]);
      expect(kind(id).sender).toBe("studio");
    }
  });

  it("knows which optional kinds each audience can be sent", () => {
    expect(optionalKindsFor("studio_user").map((k) => k.id).sort()).toEqual(["mail_digest", "monthly_summary", "weekly_summary"]);
    expect(optionalKindsFor("client").map((k) => k.id)).toContain("presentation_reminder");
    expect(optionalKindsFor("supplier")).toEqual([]);
  });

  it("writes the reason line with the studio's name", () => {
    expect(reasonLine(kind("presentation_reminder"), "Harbour Interiors")).toBe("You are receiving this because Harbour Interiors is waiting on your feedback for your project.");
    expect(reasonLine(kind("weekly_summary"), "Harbour Interiors")).toBe("You are receiving this because the weekly project summary is on for your account.");
    for (const k of allKinds) expect(reasonLine(k, "Harbour Interiors"), k.id).not.toContain("{studio}");
  });

  it("rejects a kind that is not in the registry", () => {
    expect(getKind("newsletter")).toBeUndefined();
    expect(() => requireKind("newsletter")).toThrow(/Unknown message kind/);
    expect(isKindId("newsletter")).toBe(false);
  });
});

describe("every caller names its kind", () => {
  const files = [...sourceFiles("app"), ...sourceFiles("lib"), ...sourceFiles("workflows")];
  const calls: { file: string; fn: string; kinds: string[] }[] = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/\b(sendEmail|sendSms)\(\{/g)) {
      // The start of the call's object, where the kind is always written first.
      const head = text.slice(match.index, match.index + 500);
      const line = head.match(/kind:[^\n]*/)?.[0] ?? "";
      // Either one kind, or a choice between two: kind: reminder ? "a" : "b".
      const single = line.match(/kind:\s*"([a-z_]+)"/);
      const either = line.match(/\?\s*"([a-z_]+)"\s*:\s*"([a-z_]+)"/);
      calls.push({ file, fn: match[1], kinds: single ? [single[1]] : either ? [either[1], either[2]] : [] });
    }
  }

  it("finds the callers", () => {
    expect(calls.length).toBeGreaterThan(20);
    expect(calls.some((c) => c.fn === "sendSms")).toBe(true);
  });

  it("passes a kind from the registry on every call", () => {
    for (const call of calls) {
      expect(call.kinds.length, `${call.file}: ${call.fn} without a kind`).toBeGreaterThan(0);
      for (const id of call.kinds) expect(isKindId(id), `${call.file}: unknown kind "${id}"`).toBe(true);
    }
  });

  it("uses the kinds that have a sender today", () => {
    const used = new Set(calls.flatMap((c) => c.kinds));
    for (const id of ["sign_in_code", "passkey_added", "team_invite", "portal_invite", "presentation_ready", "presentation_reminder", "portal_message", "signing_request", "agreement_request", "supplier_order", "project_mail", "weekly_summary", "monthly_summary", "mail_digest", "delivery_notice", "trade_booking", "enquiry_acknowledgement", "enquiry_notice", "signing_reminder", "signing_outcome_notice", "payment_reminder", "payment_reminder_final"]) expect(used, id).toContain(id);
  });

  it("sends nothing around sendEmail", () => {
    // The mail and text providers are only ever called from these two files, so nothing can skip the footer, the checks or the log.
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      if (!file.endsWith(join("lib", "email", "index.ts"))) expect(/\.emails\.send\(/.test(text), file).toBe(false);
      if (!file.endsWith(join("lib", "sms", "index.ts"))) expect(/api\.messagemedia\.com/.test(text), file).toBe(false);
    }
  });

  it("has no optional kind that is sent without a studio", () => {
    expect(messageKinds.filter((k) => k.class === "optional").every((k) => k.consent)).toBe(true);
  });
});

describe("the footer", () => {
  const identity = { name: "Harbour Interiors Pty Ltd", abn: "12345678901", address: "Level 1, 10 Example Street, Brisbane QLD 4000", email: "hello@harbour.example", phone: "07 5550 0100" };
  const reason = "You are receiving this because Harbour Interiors shared a presentation for your project with you.";

  it("formats an ABN and leaves anything else as typed", () => {
    expect(formatAbn("12345678901")).toBe("12 345 678 901");
    expect(formatAbn("12 345 678 901")).toBe("12 345 678 901");
    expect(formatAbn("not yet")).toBe("not yet");
    expect(formatAbn(null)).toBe("");
  });

  it("names the business, ABN, address and a contact", () => {
    expect(identityLines(identity)).toEqual(["Harbour Interiors Pty Ltd, ABN 12 345 678 901", "Level 1, 10 Example Street, Brisbane QLD 4000", "Contact: hello@harbour.example or 07 5550 0100"]);
    expect(identityLines({ name: "Harbour Interiors" })).toEqual(["Harbour Interiors"]);
    expect(identityLines({ name: "Harbour Interiors", phone: "07 5550 0100" })).toEqual(["Harbour Interiors", "Contact: 07 5550 0100"]);
  });

  it("puts the sender and the reason on a service email, with no unsubscribe link", () => {
    const text = footerText({ identity, reason });
    expect(text).toContain("Sent by Harbour Interiors Pty Ltd, ABN 12 345 678 901");
    expect(text).toContain("Level 1, 10 Example Street, Brisbane QLD 4000");
    expect(text).toContain(reason);
    expect(text.toLowerCase()).not.toContain("unsubscribe");
    const html = footerHtml({ identity, reason });
    expect(html).toContain("Harbour Interiors Pty Ltd, ABN 12 345 678 901");
    expect(html.toLowerCase()).not.toContain("unsubscribe");
  });

  it("adds a working unsubscribe link to an optional email", () => {
    const url = "https://app.example.test/unsubscribe/abc.def";
    expect(footerText({ identity, reason, unsubscribeUrl: url })).toContain(`Unsubscribe from these emails: ${url}`);
    expect(footerHtml({ identity, reason, unsubscribeUrl: url })).toContain(`<a href="${url}"`);
  });

  it("escapes what a studio typed", () => {
    const html = footerHtml({ identity: { name: `Harbour <script>alert(1)</script> & Co`, address: `"Quoted"` }, reason: "Because <b>." });
    expect(html).not.toContain("<script>");
    expect(html).toContain("Harbour &lt;script&gt;alert(1)&lt;/script&gt; &amp; Co");
    expect(html).toContain("Because &lt;b&gt;.");
  });

  it("fills the slot in a laid out email and goes under a plain one", () => {
    const laidOut = applyFooter({ html: `<table><tr><td>${FOOTER_SLOT}</td></tr></table>`, text: "Hello\n\n" }, { identity, reason });
    expect(laidOut.html).not.toContain(FOOTER_SLOT);
    expect(laidOut.html).toContain("data-message-footer");
    expect(laidOut.text).toBe(`Hello\n\n${footerText({ identity, reason })}`);
    const plain = applyFooter({ html: "<div>Hi Sam</div>", text: "Hi Sam" }, { identity, reason });
    expect(plain.html.startsWith("<div>Hi Sam</div>")).toBe(true);
    expect(plain.html).toContain("Harbour Interiors Pty Ltd");
    expect(plain.html.match(/data-message-footer/g)).toHaveLength(1);
  });

  it("has no dashes or emoji", () => {
    const text = footerText({ identity, reason, unsubscribeUrl: "https://app.example.test/unsubscribe/abc" });
    expect(/[–—]/.test(text)).toBe(false);
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false);
  });
});

describe("unsubscribe links", () => {
  const target = { studioId, channel: "email" as const, address: "sam@client.example", kind: "presentation_reminder" };
  const sent = new Date("2026-06-01T00:00:00Z");
  const days = (n: number) => new Date(sent.getTime() + n * 86_400_000);

  it("reads back what was signed", () => {
    const token = unsubscribeToken({ ...target, address: "Sam@Client.Example" }, { now: sent, secret });
    const read = readUnsubscribeToken(token, { now: days(1), secret });
    expect(read).toEqual({ ok: true, target, issuedAt: sent });
  });

  it("carries the channel for a text", () => {
    const token = unsubscribeToken({ ...target, channel: "sms", address: "+61400000000" }, { now: sent, secret });
    const read = readUnsubscribeToken(token, { now: sent, secret });
    expect(read.ok && read.target.channel).toBe("sms");
  });

  it("refuses a link that was changed, cut short or signed with another secret", () => {
    const token = unsubscribeToken(target, { now: sent, secret });
    const [payload, signature] = token.split(".");
    const other = Buffer.from(JSON.stringify({ s: studioId, c: "e", a: "someone.else@client.example", k: "presentation_reminder", t: Math.floor(sent.getTime() / 1000) })).toString("base64url");
    for (const bad of [`${other}.${signature}`, `${payload}.${signature.slice(0, -2)}xx`, payload, `${token}.extra`, "", "not-a-token", null, undefined, "a".repeat(2000)]) {
      expect(readUnsubscribeToken(bad, { now: sent, secret }), String(bad).slice(0, 30)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(readUnsubscribeToken(token, { now: sent, secret: "another-secret" })).toEqual({ ok: false, reason: "invalid" });
  });

  it("works for well over the 30 days the law asks for, then expires", () => {
    expect(UNSUBSCRIBE_VALID_DAYS).toBeGreaterThanOrEqual(30);
    const token = unsubscribeToken(target, { now: sent, secret });
    expect(readUnsubscribeToken(token, { now: days(30), secret }).ok).toBe(true);
    expect(readUnsubscribeToken(token, { now: days(UNSUBSCRIBE_VALID_DAYS - 1), secret }).ok).toBe(true);
    expect(readUnsubscribeToken(token, { now: days(UNSUBSCRIBE_VALID_DAYS + 1), secret })).toEqual({ ok: false, reason: "expired" });
  });

  it("builds the page address and the one click headers", () => {
    const urls = unsubscribeUrls("https://app.example.test", "abc.def");
    expect(urls).toEqual({ page: "https://app.example.test/unsubscribe/abc.def", oneClick: "https://app.example.test/api/unsubscribe?token=abc.def" });
    expect(unsubscribeHeaders(urls.oneClick)).toEqual({ "List-Unsubscribe": "<https://app.example.test/api/unsubscribe?token=abc.def>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
  });
});

describe("whether a message may be sent", () => {
  it("always sends a service message, whatever the person has turned off", () => {
    for (const k of allKinds.filter((k) => k.class === "service")) {
      expect(decide(k, { choice: false, all: false, legacy: false, flag: "complained", consent: null }), k.id).toEqual({ send: true });
    }
  });

  it("sends reminders about a person's own project until they unsubscribe", () => {
    expect(decide(kind("presentation_reminder"), noState)).toEqual({ send: true });
    expect(decide(kind("payment_reminder"), { ...noState, consent: "invited_client" })).toEqual({ send: true });
    expect(decide(kind("presentation_reminder"), { ...noState, choice: false })).toEqual({ send: false, reason: "unsubscribed" });
    expect(decide(kind("payment_reminder_final"), { ...noState, all: false })).toEqual({ send: false, reason: "unsubscribed" });
  });

  it("lets stopping everything win over one kind being on", () => {
    expect(decide(kind("weekly_summary"), { ...noState, choice: true, all: false })).toEqual({ send: false, reason: "unsubscribed" });
  });

  it("keeps a kind that is off by default off until it is turned on", () => {
    expect(defaultSubscribed(kind("mail_digest"))).toBe(false);
    expect(decide(kind("mail_digest"), noState)).toEqual({ send: false, reason: "not_opted_in" });
    expect(decide(kind("mail_digest"), { ...noState, choice: true })).toEqual({ send: true });
  });

  it("reads a choice made in the older stores, and lets a newer choice replace it", () => {
    expect(decide(kind("monthly_summary"), { ...noState, legacy: false })).toEqual({ send: false, reason: "unsubscribed" });
    expect(decide(kind("weekly_summary"), { ...noState, legacy: false })).toEqual({ send: false, reason: "unsubscribed" });
    expect(decide(kind("mail_digest"), { ...noState, legacy: true })).toEqual({ send: true });
    expect(decide(kind("monthly_summary"), { ...noState, legacy: false, choice: true })).toEqual({ send: true });
    expect(decide(kind("mail_digest"), { ...noState, legacy: true, choice: false })).toEqual({ send: false, reason: "unsubscribed" });
  });

  it("needs express consent for marketing", () => {
    expect(decide(kind("marketing"), noState)).toEqual({ send: false, reason: "no_consent" });
    expect(decide(kind("marketing"), { ...noState, consent: "invited_client" })).toEqual({ send: false, reason: "no_consent" });
    expect(decide(kind("marketing"), { ...noState, consent: "added_by_studio" })).toEqual({ send: false, reason: "no_consent" });
    // Asking to be contacted about an enquiry is not asking for news and offers.
    expect(decide(kind("marketing"), { ...noState, consent: "enquiry_contact" })).toEqual({ send: false, reason: "no_consent" });
    expect(decide(kind("marketing"), { ...noState, consent: "enquiry_form" })).toEqual({ send: true });
    expect(decide(kind("marketing"), { ...noState, consent: "enquiry_form", choice: false })).toEqual({ send: false, reason: "unsubscribed" });
  });

  it("never sends an optional message to an address that bounced or complained", () => {
    for (const k of optionalKinds) {
      expect(decide(k, { ...noState, choice: true, consent: "enquiry_form", flag: "bounced" }), k.id).toEqual({ send: false, reason: "suppressed_bounced" });
      expect(decide(k, { ...noState, choice: true, consent: "enquiry_form", flag: "complained" }), k.id).toEqual({ send: false, reason: "suppressed_complained" });
    }
  });

  it("shows the switch as the person left it, even while their address is flagged", () => {
    expect(isSubscribed(kind("weekly_summary"), { ...noState, flag: "bounced" })).toBe(true);
    expect(isSubscribed(kind("weekly_summary"), { ...noState, choice: false, flag: "bounced" })).toBe(false);
  });

  it("has words for every reason a message was held back", () => {
    expect(skipLabels.unsubscribed).toBe("Not Sent, Unsubscribed");
    expect(statusLabel("skipped", "unsubscribed")).toBe("Not Sent, Unsubscribed");
    expect(statusLabel("skipped", "suppressed_bounced")).toBe("Not Sent, Address Bounced");
    expect(statusLabel("delivered")).toBe("Delivered");
    expect(statusLabel("complained")).toBe("Marked as Spam");
  });
});

describe("what is kept of a message", () => {
  it("keeps no wording and no code for a sign in code", () => {
    const kept = redactForLog(kind("sign_in_code"), { subject: "482913 Is Your Studio Anju Sign In Code", text: "Your Studio Anju sign in code is 482913. It expires in 10 minutes.", html: "<p>482913</p>" });
    expect(kept.subject).toBe("Your Studio Anju Sign In Code");
    expect(kept.html).toBeNull();
    expect(JSON.stringify(kept)).not.toContain("482913");
    expect(kept.text).toBe("Sign In Code sent. The code is not kept.");
  });

  it("takes codes out of a line of text", () => {
    expect(redactCodes("Use 123456 to sign in")).toBe("Use [code removed] to sign in");
    expect(redactCodes("Order 42 of 2026")).toBe("Order 42 of 2026");
  });

  it("takes signing and unsubscribe links out of the text and the HTML, and leaves ordinary links", () => {
    const signing = "https://app.studioanju.com.au/sign/k3J9xQp2LmN8vB4cT7wZ1aY6";
    const unsubscribe = `https://app.studioanju.com.au/unsubscribe/${unsubscribeToken({ studioId, channel: "email", address: "sam@client.example", kind: "presentation_reminder" }, { secret })}`;
    const project = `https://app.studioanju.com.au/projects/${studioId}`;
    const kept = redactForLog(kind("signing_request"), {
      subject: "Please   Sign: Agreement",
      text: `Open it here:\n${signing}\n\nYour project: ${project}\nUnsubscribe: ${unsubscribe}`,
      html: `<a href="${signing}">Read and Sign</a><a href="${project}">Project</a><a href="${unsubscribe}">Unsubscribe</a><img src="https://app.studioanju.com.au/brand/studio-anju-icon.png">`,
    });
    expect(kept.subject).toBe("Please Sign: Agreement");
    for (const copy of [kept.text!, kept.html!]) {
      expect(copy).not.toContain("k3J9xQp2LmN8vB4cT7wZ1aY6");
      expect(copy).not.toContain("/unsubscribe/");
      expect(copy).toContain("[private link removed]");
      expect(copy).toContain(project);
    }
    expect(kept.html).toContain("studio-anju-icon.png");
  });
});

describe("the status of a logged message", () => {
  it("moves forward as the provider reports", () => {
    expect(nextLogStatus("queued", "sent")).toBe("sent");
    expect(nextLogStatus("sent", "delivered")).toBe("delivered");
    expect(nextLogStatus("delivered", "complained")).toBe("complained");
    expect(nextLogStatus("sent", "bounced")).toBe("bounced");
    expect(nextLogStatus("queued", "failed")).toBe("failed");
  });

  it("never goes backwards", () => {
    expect(nextLogStatus("delivered", "sent")).toBe("delivered");
    expect(nextLogStatus("bounced", "delivered")).toBe("bounced");
    expect(nextLogStatus("failed", "sent")).toBe("failed");
    expect(nextLogStatus("complained", "delivered")).toBe("complained");
  });

  it("leaves a skipped message alone, since it was never sent", () => {
    for (const incoming of ["sent", "delivered", "bounced", "complained", "failed"] as LogStatus[]) expect(nextLogStatus("skipped", incoming)).toBe("skipped");
    expect(nextLogStatus("queued", "skipped")).toBe("skipped");
    expect(nextLogStatus("sent", "skipped")).toBe("sent");
  });

  it("builds the timeline in order and ignores a repeated update", () => {
    const t0 = new Date("2026-06-01T00:00:00Z");
    const t1 = new Date("2026-06-01T00:00:05Z");
    let events = addEvent([], "queued", t0);
    events = addEvent(events, "sent", t0);
    events = addEvent(events, "delivered", t1);
    events = addEvent(events, "delivered", t1);
    expect(events.map((e) => e.status)).toEqual(["queued", "sent", "delivered"]);
    expect(events[2].at).toBe(t1.toISOString());
    expect(addEvent(events, "bounced", t1, "Mailbox full")[3]).toEqual({ status: "bounced", at: t1.toISOString(), detail: "Mailbox full" });
  });

  it("keeps entries for 12 months", () => {
    expect(EMAIL_LOG_RETENTION_MONTHS).toBe(12);
    expect(emailLogRetentionCutoff(new Date("2026-12-19T00:00:00Z")).toISOString()).toBe("2025-12-19T00:00:00.000Z");
  });
});

describe("text messages", () => {
  it("start with the studio's name, once", () => {
    expect(composeSms("Harbour Interiors", '"Living Room" is ready for you to view.', false)).toBe('Harbour Interiors: "Living Room" is ready for you to view.');
    expect(composeSms("Harbour Interiors", "Harbour Interiors: your delivery is booked.", false)).toBe("Harbour Interiors: your delivery is booked.");
  });

  it("end with how to opt out when they are optional, and only then", () => {
    const reminder = composeSms("Harbour Interiors", 'A reminder that "Living Room" is ready for you to view.', true);
    expect(reminder.endsWith(SMS_STOP_LINE)).toBe(true);
    expect(reminder).toBe('Harbour Interiors: A reminder that "Living Room" is ready for you to view. Reply STOP to opt out');
    expect(composeSms("Harbour Interiors", "Your presentation is ready.", false)).not.toContain("STOP");
  });

  it("keep the opt out line when the text is long", () => {
    const long = composeSms("Harbour Interiors", "word ".repeat(200), true);
    expect(long.length).toBeLessThanOrEqual(459);
    expect(long.endsWith(SMS_STOP_LINE)).toBe(true);
  });

  it("recognise a reply asking to stop", () => {
    for (const text of ["STOP", "stop", " Stop please", "UNSUBSCRIBE", "opt out", "Stopall"]) expect(isStopMessage(text), text).toBe(true);
    for (const text of ["Thanks, see you then", "Do not stop the order", ""]) expect(isStopMessage(text), text).toBe(false);
  });
});

describe("the email log screens", () => {
  it("reads filters from the address and writes them back", () => {
    const params = readLogParams({ q: "sam", status: ["delivered", "sent"], page: "2", other: "x" });
    expect(params.q).toBe("sam");
    expect(params.status).toBe("delivered");
    expect(logHref("/settings/email/log", params, { open: "abc", page: undefined })).toBe("/settings/email/log?q=sam&status=delivered&open=abc");
    expect(logHref("/settings/email/log", {})).toBe("/settings/email/log");
  });

  it("writes a CSV that a spreadsheet will not run as a formula", () => {
    const csv = logCsv([
      { createdAt: new Date("2026-06-01T00:00:00Z"), channel: "email", kind: "presentation_reminder", messageClass: "optional", toAddresses: ["sam@client.example"], toAddress: "sam@client.example", ccCount: 0, subject: '=HYPERLINK("x"), "quoted"', projectName: "Hill Street", status: "skipped", skipReason: "unsubscribed", error: null, providerId: null, triggeredByName: null },
    ]);
    const [head, row] = csv.split("\r\n");
    expect(head).toBe("Date (UTC),Channel,Kind,Class,To,Copied To,Subject,Project,Status,Error,Provider Id,Sent By");
    expect(row).toContain(`"'=HYPERLINK(""x""), ""quoted"""`);
    expect(row).toContain("Presentation Reminder,Optional,sam@client.example");
    expect(row).toContain('"Not Sent, Unsubscribed"');
    expect(row.endsWith("Sent Automatically")).toBe(true);
  });
});

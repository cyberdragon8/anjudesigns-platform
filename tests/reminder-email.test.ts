import { beforeEach, describe, expect, it, vi } from "vitest";
import { getKind } from "@/lib/email/kinds";
import { decide, noState, skipLabels } from "@/lib/email/rules";
import type { ReminderEmail } from "@/lib/finance/reminders";

// Payment reminders go through the shared sender as optional messages: one person at a time, each with their own
// unsubscribe link, and held back when the client has opted out. Everyone here is made up.

type Sent = Record<string, unknown>;
type Result = { ok: boolean; logId: string | null; id: string | null; skipped?: string };
const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn<(input: Sent) => Promise<Result>>(async () => ({ ok: true, logId: "log-1", id: "m-1" })),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/db/audit", () => ({ audit: vi.fn() }));
vi.mock("@/lib/payments/stripe", () => ({ cardPaymentsEnabled: () => false }));
vi.mock("@/lib/email", () => {
  const same = (v: string) => v;
  return { sendEmail: mocks.sendEmail, escapeHtml: same, para: same, note: same, quote: same, button: (href: string, label: string) => `${label}: ${href}`, layout: (title: string, body: string, opts: Record<string, unknown> = {}) => `${title}\n${body}\n${JSON.stringify(opts)}` };
});

import { deliverReminder } from "@/lib/finance/reminder-queries";

const studioId = "11111111-1111-4111-8111-111111111111";
const invoiceId = "22222222-2222-4222-8222-222222222222";
const projectId = "33333333-3333-4333-8333-333333333333";
const email: ReminderEmail = { subject: "A Friendly Reminder About INV-0042", text: "Hi Alex,\n\nYour invoice is due on Friday.\n\nAmount Owing: $1,100", paragraphs: ["Hi Alex,", "Your invoice is due on Friday."], summary: [{ label: "Amount Owing", value: "$1,100" }], payLink: null, onlineUrl: null, bankDetails: null };
const base = { studioId, invoiceId, projectId, final: false, to: "alex@client.example", copyTo: [] as string[], studioName: "Harbour Interiors", email };

beforeEach(() => mocks.sendEmail.mockClear());

describe("payment reminder kinds", () => {
  it("are optional, for clients, in the studio's name", () => {
    for (const id of ["payment_reminder", "payment_reminder_final"]) expect(getKind(id)).toMatchObject({ class: "optional", audience: ["client"], sender: "studio", consent: "inferred" });
  });

  it("are held back from someone who has unsubscribed or whose address is flagged", () => {
    const kind = getKind("payment_reminder")!;
    expect(decide(kind, noState)).toEqual({ send: true });
    expect(decide(kind, { ...noState, choice: false })).toEqual({ send: false, reason: "unsubscribed" });
    expect(decide(kind, { ...noState, all: false })).toEqual({ send: false, reason: "unsubscribed" });
    expect(decide(kind, { ...noState, flag: "bounced" })).toEqual({ send: false, reason: "suppressed_bounced" });
    expect(skipLabels.unsubscribed).toBe("Not Sent, Unsubscribed");
  });
});

describe("delivering a payment reminder", () => {
  it("sends to exactly one person with the kind, the studio, the project and the invoice", async () => {
    expect(await deliverReminder(base)).toEqual({ ok: true });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const sent = mocks.sendEmail.mock.calls[0][0];
    expect(sent).toMatchObject({ kind: "payment_reminder", studioId, to: "alex@client.example", subject: email.subject, text: email.text, fromName: "Harbour Interiors", related: { type: "invoice", id: invoiceId }, project: { studioId, projectId } });
    expect(sent.cc).toBeUndefined();
    expect(sent.bcc).toBeUndefined();
  });

  it("uses the final kind for the final notice", async () => {
    await deliverReminder({ ...base, final: true });
    expect(mocks.sendEmail.mock.calls[0][0].kind).toBe("payment_reminder_final");
  });

  it("writes no footer, reason or unsubscribe wording of its own", async () => {
    await deliverReminder(base);
    const sent = mocks.sendEmail.mock.calls[0][0];
    expect(sent.reason).toBeUndefined();
    for (const body of [sent.text, sent.html]) {
      expect(body).not.toMatch(/You (are receiving|received) this/);
      expect(body).not.toMatch(/unsubscribe/i);
    }
  });

  it("sends each copy address its own separate email after the client's, never as Cc", async () => {
    expect(await deliverReminder({ ...base, final: true, copyTo: ["Accounts@Harbour.example", "dana@harbour.example", "accounts@harbour.example", "ALEX@client.example"] })).toEqual({ ok: true });
    const calls = mocks.sendEmail.mock.calls.map(([sent]) => sent);
    expect(calls.map((c) => c.to)).toEqual(["alex@client.example", "accounts@harbour.example", "dana@harbour.example"]);
    for (const sent of calls) {
      expect(typeof sent.to).toBe("string");
      expect(sent.cc).toBeUndefined();
      expect(sent.kind).toBe("payment_reminder_final");
      expect(sent.studioId).toBe(studioId);
      expect(sent.related).toEqual({ type: "invoice", id: invoiceId });
    }
    // Replies from the client go to the first copy address, as before.
    expect(calls[0].replyTo).toBe("Accounts@Harbour.example");
    expect(calls[1]).toMatchObject({ subject: `Copy: ${email.subject}`, project: { studioId, projectId, timeline: false }, reason: "You are receiving this because Harbour Interiors sends a copy of each payment reminder to this address." });
    expect(calls[1].text).toContain("A copy of the reminder sent to alex@client.example.");
  });

  it("reports a reminder held back by the client's choice, and sends no copies of it", async () => {
    mocks.sendEmail.mockResolvedValueOnce({ ok: false, logId: "log-2", id: null, skipped: "unsubscribed" });
    expect(await deliverReminder({ ...base, copyTo: ["accounts@harbour.example"] })).toEqual({ ok: false, skipped: "unsubscribed" });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("still counts the client's reminder as sent when a copy fails", async () => {
    mocks.sendEmail.mockResolvedValueOnce({ ok: true, logId: "log-1", id: "m-1" }).mockRejectedValueOnce(new Error("provider down"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await deliverReminder({ ...base, copyTo: ["accounts@harbour.example"] })).toEqual({ ok: true });
    quiet.mockRestore();
  });

  it("lets a failed send to the client throw, so it is recorded as failed and tried again", async () => {
    mocks.sendEmail.mockRejectedValueOnce(new Error("provider down"));
    await expect(deliverReminder(base)).rejects.toThrow("provider down");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { getKind, optionalKindsFor } from "@/lib/email/kinds";
import { decide, noState } from "@/lib/email/rules";

// The agreement request and its reminder both go through the shared sender. The request is a service message.
// The reminder is optional: one person at a time, so it carries their own unsubscribe link. Everyone here is made up.

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn<(input: Record<string, unknown>) => Promise<{ ok: boolean; logId: string | null; id: string | null; skipped?: string }>>(async () => ({ ok: true, logId: "log-1", id: "m-1" })),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/email", () => {
  const same = (v: string) => v;
  return { sendEmail: mocks.sendEmail, escapeHtml: same, para: same, note: same, quote: same, button: (href: string, label: string) => `${label}: ${href}`, layout: (title: string, body: string) => `${title}\n${body}` };
});

import { emailAgreementRequest } from "@/lib/proposals/notify";

const studioId = "11111111-1111-4111-8111-111111111111";
const agreementId = "22222222-2222-4222-8222-222222222222";
const base = { studioId, agreementId, to: "alex@example.com", name: "Alex Example", studioName: "Harbour Interiors", title: "Interior Design Agreement", siteAddress: "12 Sample Street", link: "https://app.example.test/sign/token", expiresAt: new Date("2027-01-10T00:00:00Z") };

beforeEach(() => mocks.sendEmail.mockClear());

describe("the signing reminder kind", () => {
  it("is optional, for clients and enquirers, sent in the studio's name, and on unless the person stops it", () => {
    const kind = getKind("signing_reminder")!;
    expect(kind).toMatchObject({ class: "optional", audience: ["client", "enquirer"], sender: "studio", consent: "inferred" });
    expect(kind.description).toBeTruthy();
    expect(decide(kind, noState)).toEqual({ send: true });
    expect(decide(kind, { ...noState, choice: false })).toEqual({ send: false, reason: "unsubscribed" });
    expect(decide(kind, { ...noState, flag: "bounced" })).toEqual({ send: false, reason: "suppressed_bounced" });
    for (const audience of ["client", "enquirer"] as const) expect(optionalKindsFor(audience).map((k) => k.id)).toContain("signing_reminder");
    expect(optionalKindsFor("studio_user").map((k) => k.id)).not.toContain("signing_reminder");
  });

  it("keeps the request itself a service message", () => {
    expect(getKind("agreement_request")).toMatchObject({ class: "service", audience: ["client", "enquirer"], sender: "studio" });
  });
});

describe("agreement emails", () => {
  it("sends the request as agreement_request with the studio, the agreement and the studio's own message", async () => {
    expect(await emailAgreementRequest({ ...base, message: "Thank you for meeting with us.\nWe start once it is signed." })).toBe(true);
    const sent = mocks.sendEmail.mock.calls[0][0];
    expect(sent).toMatchObject({ kind: "agreement_request", studioId, to: "alex@example.com", subject: "Please Sign: Interior Design Agreement", fromName: "Harbour Interiors", related: { type: "agreement", id: agreementId } });
    expect(sent.text).toContain("Harbour Interiors has prepared your Interior Design Agreement for 12 Sample Street.");
    expect(sent.text).toContain("Thank you for meeting with us.\nWe start once it is signed.");
    expect(sent.text).toContain(base.link);
  });

  it("sends the reminder as signing_reminder to exactly one person, without the studio's message", async () => {
    expect(await emailAgreementRequest({ ...base, reminder: true, message: "Thank you for meeting with us." })).toBe(true);
    const sent = mocks.sendEmail.mock.calls[0][0];
    expect(sent).toMatchObject({ kind: "signing_reminder", studioId, to: "alex@example.com", subject: "Reminder, Please Sign: Interior Design Agreement", related: { type: "agreement", id: agreementId } });
    expect(typeof sent.to).toBe("string");
    expect(sent.cc).toBeUndefined();
    expect(sent.bcc).toBeUndefined();
    expect(sent.text).toContain("is waiting for you to read and sign");
    expect(sent.text).not.toContain("Thank you for meeting with us.");
  });

  it("writes no footer, reason or unsubscribe wording of its own", async () => {
    await emailAgreementRequest(base);
    await emailAgreementRequest({ ...base, reminder: true });
    for (const [sent] of mocks.sendEmail.mock.calls) {
      expect(sent.reason).toBeUndefined();
      for (const body of [sent.text, sent.html]) {
        expect(body).not.toMatch(/You (are receiving|received) this/);
        expect(body).not.toMatch(/unsubscribe/i);
      }
    }
  });

  it("reports a reminder held back by the person's choice as not sent", async () => {
    mocks.sendEmail.mockResolvedValueOnce({ ok: false, logId: "log-2", id: null, skipped: "unsubscribed" });
    expect(await emailAgreementRequest({ ...base, reminder: true })).toBe(false);
  });

  it("reports a failed send without throwing", async () => {
    mocks.sendEmail.mockRejectedValueOnce(new Error("provider down"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await emailAgreementRequest(base)).toBe(false);
    quiet.mockRestore();
  });
});

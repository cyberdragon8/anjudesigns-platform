import { beforeEach, describe, expect, it, vi } from "vitest";
import { enquirySchema } from "@/lib/validation/enquiry";

// The enquiry emails go through the shared sender, which adds the footer and the reason line from the kind, and
// the enquirer's tick on the form is recorded as where their consent came from. Everyone here is made up.

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn<(input: Record<string, unknown>) => Promise<{ ok: boolean; logId: string | null; id: string | null }>>(async () => ({ ok: true, logId: "log-1", id: "m-1" })),
  recordConsent: vi.fn<(input: Record<string, unknown>) => Promise<void>>(async () => {}),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/db/audit", () => ({ audit: vi.fn() }));
vi.mock("@/lib/email/preferences", () => ({ recordConsent: mocks.recordConsent }));
vi.mock("@/lib/email/index", () => ({ sendEmail: mocks.sendEmail }));

import { sendEnquiryAcknowledgement, sendEnquiryNotice } from "@/lib/email/enquiry";
import { getKind } from "@/lib/email/kinds";
import { enquiryConsent, recordEnquiryConsent } from "@/lib/leads/enquiry-intake";
import { decide, noState } from "@/lib/email/rules";

const enquiry = enquirySchema.parse({ enquiryId: "3f1c2a9e-5b7d-4c1a-9e2f-0a1b2c3d4e5f", fullName: "Rowan Example", email: "Rowan@Example.com", message: "We would love help with the living areas.", consent: true });
const studioId = "11111111-1111-4111-8111-111111111111";
const leadId = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  mocks.sendEmail.mockClear();
  mocks.recordConsent.mockClear();
});

describe("enquiry emails", () => {
  it("registers both kinds as service messages for the right audience", () => {
    expect(getKind("enquiry_acknowledgement")).toMatchObject({ class: "service", audience: ["enquirer"], sender: "studio" });
    expect(getKind("enquiry_notice")).toMatchObject({ class: "service", audience: ["studio_user"], sender: "platform" });
  });

  it("thanks the enquirer through the shared sender, with no footer or reason of its own", async () => {
    expect(await sendEnquiryAcknowledgement({ studioId, leadId, to: enquiry.email, enquiry, studioName: "Harbour Interiors", replyTo: "hello@harbour.example", projectsUrl: "https://studioanju.com.au/projects" })).toBe(true);
    const sent = mocks.sendEmail.mock.calls[0][0];
    expect(sent).toMatchObject({ kind: "enquiry_acknowledgement", studioId, to: "rowan@example.com", fromName: "Harbour Interiors", replyTo: "hello@harbour.example", related: { type: "lead", id: leadId } });
    expect(sent.reason).toBeUndefined();
    for (const body of [sent.text, sent.html]) {
      expect(body).not.toMatch(/You (are receiving|received) this/);
      expect(body).not.toMatch(/unsubscribe/i);
      expect(body).not.toMatch(/[–—]/);
    }
  });

  it("tells a studio admin through the shared sender, with replies going to the enquirer", async () => {
    expect(await sendEnquiryNotice({ studioId, leadId, to: "dana@harbour.example", adminName: "Dana Admin", studioName: "Harbour Interiors", enquiry, link: "https://app.example.test/leads/x" })).toBe(true);
    const sent = mocks.sendEmail.mock.calls[0][0];
    expect(sent).toMatchObject({ kind: "enquiry_notice", studioId, to: "dana@harbour.example", replyTo: "rowan@example.com", related: { type: "lead", id: leadId } });
    expect(sent.text).not.toMatch(/You (are receiving|received) this/);
  });

  it("still thanks the enquirer when the studio has no reply address, without promising a reply to this email", async () => {
    expect(await sendEnquiryAcknowledgement({ studioId, leadId, to: enquiry.email, enquiry, studioName: "Harbour Interiors", replyTo: null, projectsUrl: "https://studioanju.com.au/projects" })).toBe(true);
    const sent = mocks.sendEmail.mock.calls[0][0];
    expect(sent.replyTo).toBeUndefined();
    expect(sent.text).not.toContain("reply to this email");
    expect(sent.text).toContain("We will be in touch shortly.");
  });

  it("reports a failed send without throwing", async () => {
    mocks.sendEmail.mockRejectedValueOnce(new Error("provider down"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendEnquiryAcknowledgement({ studioId, leadId, to: enquiry.email, enquiry, studioName: "Harbour Interiors", projectsUrl: "https://studioanju.com.au/projects" })).toBe(false);
    quiet.mockRestore();
  });
});

describe("enquiry consent", () => {
  const withTick = enquirySchema.parse({ enquiryId: "3f1c2a9e-5b7d-4c1a-9e2f-0a1b2c3d4e5f", fullName: "Rowan Example", email: "rowan@example.com", message: "Hello there.", consent: true, marketingConsent: true });
  const marketing = getKind("marketing")!;

  it("records an enquiry without the news and offers tick as contact only, which cannot receive marketing", async () => {
    await recordEnquiryConsent(studioId, enquiry);
    const recorded = mocks.recordConsent.mock.calls[0][0];
    expect(recorded).toEqual({ studioId, address: "rowan@example.com", source: "enquiry_contact", detail: 'Ticked on the website enquiry form: "I agree to be contacted about my enquiry." The box for news and offers was not ticked.' });
    expect(decide(marketing, { ...noState, consent: enquiryConsent(enquiry).source })).toEqual({ send: false, reason: "no_consent" });
  });

  it("records the news and offers tick with its wording, and only then may marketing be sent", async () => {
    await recordEnquiryConsent(studioId, withTick);
    const recorded = mocks.recordConsent.mock.calls[0][0];
    expect(recorded).toEqual({ studioId, address: "rowan@example.com", source: "enquiry_form", detail: 'Ticked on the website enquiry form: "I agree to be contacted about my enquiry." Also ticked: "I would also like to receive news and offers by email. I can unsubscribe at any time."' });
    expect(decide(marketing, { ...noState, consent: enquiryConsent(withTick).source })).toEqual({ send: true });
    // They can still stop it afterwards.
    expect(decide(marketing, { ...noState, consent: "enquiry_form", choice: false })).toEqual({ send: false, reason: "unsubscribed" });
  });

  it("still sends the service messages about the enquiry either way", () => {
    for (const consent of ["enquiry_contact", "enquiry_form"] as const) expect(decide(getKind("enquiry_acknowledgement")!, { ...noState, consent })).toEqual({ send: true });
  });

  it("never throws when the record cannot be written", async () => {
    mocks.recordConsent.mockRejectedValueOnce(new Error("no table yet"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(recordEnquiryConsent(studioId, enquiry)).resolves.toBeUndefined();
    quiet.mockRestore();
  });
});

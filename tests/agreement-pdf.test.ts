import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { renderAgreementPdf } from "@/lib/documents/agreement-pdf";
import { defaultProposalSettings } from "@/lib/proposals/defaults";
import { newAgreementContent, renderAgreement } from "@/lib/proposals/render";

// Fictional details only.
const content = newAgreementContent({
  settings: { ...defaultProposalSettings, studio: { ...defaultProposalSettings.studio, legalName: "Example Interiors Pty Ltd", address: "1 Studio Lane, Exampleton QLD 4000", website: "example.com", signatories: ["Designer One"] } },
  type: "full_interior_design",
  facts: { clientName: "Alex Example", contactName: "", email: "alex@example.com", phone: "", siteAddress: "12 Sample Street, Exampleton QLD 4000", rooms: ["Living Room", "Kitchen"], budgetCents: 120_000_00 },
  gstRegistered: true,
  depositBps: 5000,
  feeCents: 9_000_00,
});
const doc = renderAgreement({ ...content, date: "2026-12-18" }, "full_interior_design");
const branding = { primaryColor: "#1a1714", accentColor: "#c4453f", logo: null };
// A one pixel PNG, standing in for a drawn signature.
const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("agreement PDF", () => {
  it("renders the whole agreement with its terms and signature blocks", async () => {
    const pdf = await renderAgreementPdf({ doc, studioName: "Example Interiors", branding });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(5000);
  }, 30_000);

  it("adds the client's signature and a certificate page once signed", async () => {
    const unsigned = await renderAgreementPdf({ doc, studioName: "Example Interiors", branding });
    const signed = await renderAgreementPdf({
      doc,
      studioName: "Example Interiors",
      branding,
      signed: {
        typedName: "Alex Example",
        dateText: "18 December 2026",
        drawnSignature: pixel,
        certificate: {
          signerName: "Alex Example",
          signerEmail: "alex@example.com",
          typedName: "Alex Example",
          signedAtText: "18 December 2026 at 9:41 am Brisbane time",
          ipText: "203.0.113.x",
          deviceText: "Safari on iPhone",
          documentHash: "a".repeat(64),
          agreedText: "I have read and accept the terms of this agreement.",
          drawnSignature: pixel,
        },
      },
    });
    expect(signed.subarray(0, 5).toString()).toBe("%PDF-");
    expect(signed.length).toBeGreaterThan(unsigned.length);
  }, 30_000);
});

import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { parseBody, renderProposalPdf } from "@/lib/documents/proposal-pdf";

describe("parseBody", () => {
  it("splits paragraphs and groups bullet lines", () => {
    expect(parseBody("First line\nsame paragraph\n\n- one\n- two\n\nLast")).toEqual([
      { type: "p", text: "First line same paragraph" },
      { type: "ul", items: ["one", "two"] },
      { type: "p", text: "Last" },
    ]);
  });
});

describe("renderProposalPdf", () => {
  it("produces a PDF file", async () => {
    const pdf = await renderProposalPdf({
      content: { title: "Interior Design Proposal", sections: [{ heading: "Scope of Work", body: "Intro.\n\n- Concept\n- Selection" }] },
      studioName: "Anju Designs",
      clientName: "Priya Raman",
      siteAddress: null,
      dateText: "14 Dec 2026",
      primaryColor: "#1a1714",
      accentColor: "#c4453f",
      logo: null,
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
  });
});

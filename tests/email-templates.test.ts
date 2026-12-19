import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyFooter, FOOTER_SLOT, SENDER_SLOT, senderLabel } from "@/lib/email/footer";
import { allKinds, getKind, reasonLine } from "@/lib/email/kinds";
import { button, facts, layout, letter } from "@/lib/email/layout";
import { allSamples, sampleById, sampleKinds, sampleList, UNSENT_KINDS } from "@/lib/email/samples";
import { enquiryAcknowledgementEmail, enquiryNoticeEmail } from "@/lib/email/templates";
import { enquiryReplyTo, studioSiteUrl } from "@/lib/leads/enquiry";
import { sampleEnquiry } from "@/lib/email/samples";

// Every email the platform sends is built from a template with sample data and checked here: it renders, it has a
// preheader, its buttons are square, the footer goes in, and nothing a client or the public receives mentions AI.

const samples = allSamples();
const identity = { name: "Harbour Interiors Pty Ltd", abn: "12345678901", address: "Level 1, 10 Example Street, Brisbane QLD 4000", email: "hello@harbour.example" };
const finished = (s: (typeof samples)[number]) => {
  const kind = getKind(s.kind)!;
  return applyFooter({ html: s.html, text: s.text }, { identity, reason: reasonLine(kind, "Harbour Interiors"), unsubscribeUrl: kind.class === "optional" ? "https://app.example.test/unsubscribe/abc" : null, sender: senderLabel(kind, "Harbour Interiors") });
};
const CLIENT_FACING = new Set(["client", "supplier", "trade", "enquirer"]);
// Same rule as the client facing wording test: AI as a word of its own, A.I. or artificial intelligence.
const mentionsAi = (text: string) => /(?<![\w-])AI(?![\w-])|\bA\.I\.|artificial intelligence/i.test(text.replace(/<[^>]+>/g, " "));
const preheaderOf = (html: string) => html.match(/<div style="display:none;[^"]*">([^<&]*)/)?.[1]?.trim() ?? "";

describe("every email kind", () => {
  it("has a sample for every kind that is sent, and only the unsent kinds are left out", () => {
    const covered = new Set<string>([...sampleKinds, ...UNSENT_KINDS]);
    for (const kind of allKinds) expect(covered.has(kind.id), kind.id).toBe(true);
    expect(samples.length).toBeGreaterThanOrEqual(sampleKinds.length);
    expect(new Set(sampleList.map((s) => s.id)).size).toBe(sampleList.length);
  });

  it("really is unsent where it says so: no sender uses those kinds", () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : /\.tsx?$/.test(n) ? [join(dir, n)] : []));
    // The start of every sendEmail call, where its kind is named.
    const calls = [...files("app"), ...files("lib"), ...files("workflows")].flatMap((p) => [...readFileSync(p, "utf8").matchAll(/sendEmail\(\{[\s\S]{0,600}/g)].map((m) => m[0]));
    expect(calls.length).toBeGreaterThan(15);
    for (const id of UNSENT_KINDS) for (const call of calls) expect(new RegExp(`kind:[^,\\n]*"${id}"`).test(call), id).toBe(false);
  });

  for (const sample of samples) {
    describe(sample.label, () => {
      const kind = getKind(sample.kind)!;
      const message = finished(sample);

      it("renders a whole document with a subject, a text version and a preheader", () => {
        expect(sample.html.startsWith("<!doctype html>")).toBe(true);
        expect(sample.html).toContain('<meta name="color-scheme" content="light dark">');
        expect(sample.subject.trim().length).toBeGreaterThan(3);
        expect(sample.text.trim().length).toBeGreaterThan(10);
        expect(preheaderOf(sample.html).length, "preheader").toBeGreaterThan(8);
      });

      it("has square buttons, and at most one", () => {
        const buttons = message.html.match(/class="sa-btn"[^>]*>/g) ?? [];
        expect(buttons.length).toBeLessThanOrEqual(1);
        for (const radius of message.html.matchAll(/border-radius:\s*(\d+)px/g)) expect(Number(radius[1]), "corner radius").toBeLessThanOrEqual(2);
        expect(message.html).not.toMatch(/border-radius:\s*(999|50%)/);
      });

      it("carries the footer with the sender, the reason and, when optional, the unsubscribe link", () => {
        expect(message.html).not.toContain(FOOTER_SLOT);
        expect(message.html).not.toContain(SENDER_SLOT);
        expect(message.html).toContain("data-message-footer");
        expect(message.html).toContain("Harbour Interiors Pty Ltd, ABN 12 345 678 901");
        expect(message.text).toContain("Sent by Harbour Interiors Pty Ltd");
        expect(message.html.includes("Unsubscribe")).toBe(kind.class === "optional");
      });

      it("keeps to the house style: no dashes, no emoji, and a Title Case subject", () => {
        for (const text of [sample.subject, sample.text, sample.html]) {
          expect(/[–—]/.test(text)).toBe(false);
          expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false);
        }
        // Words of four letters or more start with a capital. Subjects that carry what someone typed, such as an
        // event title, a support subject or an item name, keep their words as typed.
        const subject = sample.subject;
        if (!["supplier_order", "project_mail", "trade_booking", "support_request", "client_activity_notice"].includes(sample.id)) for (const word of subject.match(/\b[a-z][a-z]{3,}\b/g) ?? []) expect(["with", "from", "into"].includes(word), `${word} in "${sample.subject}"`).toBe(true);
      });

      if (kind.audience.some((a) => CLIENT_FACING.has(a))) {
        it("never mentions AI to a client, enquirer, supplier or trade", () => {
          expect(mentionsAi(message.html)).toBe(false);
          expect(mentionsAi(message.text)).toBe(false);
          expect(mentionsAi(sample.subject)).toBe(false);
        });
      }
    });
  }
});

describe("the shared layout", () => {
  it("uses the hosted wordmark with its size and alt text, and leaves room for the studio's name", () => {
    const html = layout("Hello", "<p>Body</p>", { preheader: "A short line" });
    expect(html).toMatch(/<img class="sa-logo-light" src="https:\/\/[^"]+\/brand\/studio-anju-logo-email\.png" width="140" height="36" alt="Studio Anju"/);
    expect(html).toContain(SENDER_SLOT);
    expect(html).toContain("max-width:600px");
    expect(html).toContain("@media (prefers-color-scheme:dark)");
  });

  it("names the studio beside the wordmark only when a studio sends it and the name adds something", () => {
    expect(senderLabel({ sender: "studio" }, "Harbour Interiors")).toBe("Harbour Interiors");
    expect(senderLabel({ sender: "studio" }, "Studio Anju")).toBeNull();
    expect(senderLabel({ sender: "platform" }, "Harbour Interiors")).toBeNull();
    expect(senderLabel({ sender: "studio" }, "your studio")).toBeNull();
    const html = applyFooter({ html: layout("Hi", "", { preheader: "x" }), text: "Hi" }, { identity, reason: "Because.", sender: "Harbour <Interiors>" }).html;
    expect(html).toContain("Harbour &lt;Interiors&gt;");
  });

  it("makes a square button that Outlook draws, with a plain link under it when asked", () => {
    const html = button("https://app.example.test/x?a=1&b=2", "Open It", { fallback: true });
    expect(html).toContain('bgcolor="#141311"');
    expect(html).toContain("text-transform:uppercase");
    expect(html).toContain("Or open this link: ");
    expect(html).toContain("https://app.example.test/x?a=1&amp;b=2");
    expect(button("https://x.test", "Go")).not.toContain("Or open this link");
  });

  it("lays key facts out in two columns and leaves out rows with no value", () => {
    const html = facts([["Invoice", "INV-1"], ["Due", null], ["Amount", "$10 <b>"]]);
    expect(html.match(/<tr>/g)).toHaveLength(2);
    expect(html).toContain("$10 &lt;b&gt;");
    expect(facts([["Nothing", ""]])).toBe("");
  });

  it("gives a person's own message the same footer and a preheader, without the wordmark", () => {
    const html = letter("<p>Hi Sam</p>", { preheader: "Hi Sam" });
    expect(html).toContain(FOOTER_SLOT);
    expect(html).not.toContain("studio-anju-logo");
  });
});

describe("enquiry emails", () => {
  const ack = (over: Partial<Parameters<typeof enquiryAcknowledgementEmail>[0]> = {}) =>
    enquiryAcknowledgementEmail({ enquiry: sampleEnquiry, studioName: "Studio Anju", contact: { phone: "0412345678", email: "hello@studioanju.com.au" }, projectsUrl: "https://studioanju.com.au/projects", canReply: true, ...over });

  it("thanks the enquirer by first name and restates what they asked about, with only an excerpt of a long message", () => {
    const email = ack();
    expect(email.subject).toBe("Thank You for Your Enquiry, Rowan");
    for (const part of ["Hi Rowan,", "Full Interior Design", "Paddington", "Living, Kitchen and Main Bedroom", "In 3 to 6 Months", "0412 345 678", "hello@studioanju.com.au", "https://studioanju.com.au/projects"]) expect(email.html, part).toContain(part);
    expect(email.html).not.toContain(sampleEnquiry.message);
    expect(email.text).not.toContain(sampleEnquiry.message);
    expect(email.html).not.toContain("$50,000");
  });

  it("promises a reply time only when the studio has stated one", () => {
    expect(ack().text).toContain("We will be in touch shortly.");
    expect(ack({ replyWithin: "two business days" }).text).toContain("We aim to reply within two business days.");
    expect(ack({ replyWithin: "two business days" }).text).not.toContain("in touch shortly");
  });

  it("only invites a reply when replies reach the studio, and leaves out contact details it does not have", () => {
    const quiet = ack({ canReply: false, contact: {} });
    expect(quiet.text).not.toContain("reply to this email");
    expect(quiet.html).not.toContain("To Reach Us");
  });

  it("gives the studio every answer in a table, the whole message and a button to the lead", () => {
    const email = enquiryNoticeEmail({ adminName: "Dana Admin", studioName: "Studio Anju", enquiry: sampleEnquiry, link: "https://app.example.test/leads/abc" });
    expect(email.subject).toBe("New Enquiry From Rowan Hartley");
    for (const part of ["Rowan Hartley", "rowan@example.com", "0412 345 678", "Paddington", "Full Interior Design", "Living, Kitchen and Main Bedroom", "$50,000 to $100,000", "In 3 to 6 Months", "Instagram", "https://studioanju.com.au/contact", "OPEN THE LEAD".toLowerCase()]) expect(email.html.toLowerCase(), part).toContain(part.toLowerCase());
    expect(email.html).toContain("https://app.example.test/leads/abc");
    expect(email.text).toContain(sampleEnquiry.message);
  });

  it("sends replies to the studio's own email, then its sending address, then the platform's, and copes with none", () => {
    expect(enquiryReplyTo({ studioEmail: "hello@studioanju.com.au", sendingAddress: "projects@studioanju.com.au", platformEmail: "support@studioanju.com.au" })).toEqual({ address: "hello@studioanju.com.au", source: "studio" });
    expect(enquiryReplyTo({ studioEmail: " ", sendingAddress: "projects@studioanju.com.au", platformEmail: "support@studioanju.com.au" })).toEqual({ address: "projects@studioanju.com.au", source: "sending_address" });
    expect(enquiryReplyTo({ studioEmail: "not an email", sendingAddress: null, platformEmail: "support@studioanju.com.au" })).toEqual({ address: "support@studioanju.com.au", source: "platform" });
    expect(enquiryReplyTo({})).toBeNull();
  });

  it("points at the studio's public site", () => {
    expect(studioSiteUrl("studioanju.com.au")).toBe("https://studioanju.com.au");
    expect(studioSiteUrl(undefined)).toBe("https://studioanju.com.au");
  });

  it("has a sample for the preview page", () => {
    expect(sampleById("enquiry_acknowledgement")?.subject).toContain("Thank You");
    expect(sampleById("nope")).toBeNull();
  });
});

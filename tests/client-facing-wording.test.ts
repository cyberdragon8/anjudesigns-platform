import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { helpArticles } from "@/content/help/registry";
import { defaultClauses, defaultProposalSettings } from "@/lib/proposals/defaults";
import { RENDER_CAPTION } from "@/lib/renders/prompt";

// Nothing a client, an enquirer, a supplier, a trade or the public can see may mention AI. The studio's own
// screens may (Ask AI, AI Usage and so on), so this test reads only the sources behind what leaves the studio:
// the client portal, the public presentation, signing and unsubscribe pages, the enquiry endpoint, every email and
// text message, the PDFs, the agreement wording, public metadata and the help articles clients can open.
//
// The privacy policy and the terms are the one exception. They must say plainly that some content is processed by
// AI services, so they are on the allow list and are checked for that disclosure instead.

const LEGAL_PAGES = ["app/privacy/page.tsx", "app/terms/page.tsx"];

// Whole folders that hold only what clients and the public see, or the text that is sent to them.
const FOLDERS = [
  "app/(app)/portal",
  "app/(auth)",
  "app/present",
  "app/sign",
  "app/unsubscribe",
  "app/api/unsubscribe",
  "app/api/public",
  "components/portal",
  "components/signatures",
  "lib/documents",
  "lib/email",
  "lib/metadata",
  "lib/moodboards",
  "lib/portal",
  "lib/presentations",
  "lib/schedules",
  "lib/signatures",
  "lib/sms",
  "lib/variations",
];

// Single files: the public shell, what a client sees of a presentation and an agreement, the wording of emails to
// suppliers and trades, the purchase order, the agreement's standard terms and the caption under a render.
const FILES = [
  "app/layout.tsx",
  "app/page.tsx",
  "app/manifest.ts",
  "app/not-found.tsx",
  "app/error.tsx",
  "app/global-error.tsx",
  "components/presentations/deck.tsx",
  "components/presentations/walk-the-home.tsx",
  "components/plans/walkthrough.tsx",
  "components/plans/walk-camera.tsx",
  "components/proposals/agreement-view.tsx",
  "lib/mail/signature.ts",
  "lib/mail/templates.ts",
  "lib/orders/compose.ts",
  "lib/orders/po-pdf.tsx",
  "lib/proposals/defaults.ts",
  "lib/proposals/notify.ts",
  "lib/proposals/pdf.ts",
  "lib/proposals/render.ts",
  "lib/renders/prompt.ts",
  // The photo tour as a client walks through it, in a presentation and on the portal.
  "components/tour/tour-viewer.tsx",
  "components/tour/tour-viewer-loader.tsx",
  "components/tour/tour-mini-plan.tsx",
  "lib/tour/view.ts",
  // The schedule as a spreadsheet. It is a studio document, but a file can be passed on.
  "lib/selection/export.ts",
  "lib/selection/export-xlsx.ts",
  "lib/schedules/build.ts",
];

// Files that send email or texts but whose other wording is only ever shown to the signed-in studio. Their
// messages are still covered: each sends through a template in lib/email or one of the files above.
const STUDIO_SCREENS_THAT_SEND: string[] = [];

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return filesUnder(path);
    return /\.(ts|tsx|mdx)$/.test(name) ? [path] : [];
  });
}

// Comments are for engineers and never reach anyone, so they are left out of the check.
const withoutComments = (text: string) =>
  text
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\w\\])\/\/.*$/gm, "$1");

// "AI" as a word of its own (not part of an identifier such as AI_MOCK), "A.I." and "artificial intelligence".
const mentions = (text: string) => [...text.matchAll(/(?<![\w-])AI(?![\w-])|\bA\.I\.|artificial intelligence/gi)].filter((m) => m[0] !== "ai" && m[0] !== "Ai" && m[0] !== "aI").map((m) => text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, " "));

const senders = [...filesUnder("app"), ...filesUnder("lib"), ...filesUnder("workflows")].filter((path) => /\b(sendEmail|sendSms)\(\{/.test(readFileSync(path, "utf8")));
const sources = [...new Set([...FOLDERS.flatMap(filesUnder), ...FILES, ...senders])].filter((path) => !LEGAL_PAGES.includes(path) && !STUDIO_SCREENS_THAT_SEND.includes(path)).sort();
const clientArticles = helpArticles.filter((a) => a.audience !== "studio");

describe("nothing a client or the public sees mentions AI", () => {
  it("finds the sources to check", () => {
    expect(sources.length).toBeGreaterThan(60);
    for (const path of [...FILES, ...STUDIO_SCREENS_THAT_SEND]) expect(existsSync(path), `${path} has moved: update this list`).toBe(true);
    for (const dir of FOLDERS) expect(filesUnder(dir).length, `${dir} has moved: update this list`).toBeGreaterThan(0);
    // Every file that sends an email or a text is in, however it is added later.
    expect(senders.length).toBeGreaterThan(10);
    for (const expected of ["lib/proposals/notify.ts", "lib/finance/reminder-queries.ts", "lib/email/enquiry.ts", "lib/presentations/notify.ts", "lib/signatures/notify.ts", "lib/mail/send.ts"]) expect(sources, expected).toContain(expected);
    expect(clientArticles.length).toBeGreaterThan(5);
  });

  it("has no mention in the portal, the public pages, emails, texts, PDFs, agreement wording or metadata", () => {
    const found = sources.flatMap((path) => mentions(withoutComments(readFileSync(path, "utf8"))).map((near) => `${path}: ...${near}...`));
    expect(found).toEqual([]);
  });

  it("has no mention in the help articles a client can open, or in their titles and summaries", () => {
    const found = clientArticles.flatMap((a) => {
      const path = join("content", "help", `${a.slug}.mdx`);
      expect(existsSync(path), path).toBe(true);
      return [...mentions(readFileSync(path, "utf8")), ...mentions(`${a.title}\n${a.summary}`)].map((near) => `${path}: ...${near}...`);
    });
    expect(found).toEqual([]);
  });

  it("has none in the standard agreement wording a client reads and signs", () => {
    const wording = [defaultProposalSettings.projectText, defaultProposalSettings.feeText, ...defaultClauses.flatMap((c) => [c.heading, c.body]), ...Object.values(defaultProposalSettings.types).flatMap((t) => [t.serviceName, t.deliverables, ...t.scope.flatMap((s) => [s.heading, s.body])])];
    expect(wording.length).toBeGreaterThan(20);
    expect(wording.flatMap(mentions)).toEqual([]);
  });

  it("calls a render an indicative visualisation under the picture a client sees", () => {
    expect(RENDER_CAPTION).toMatch(/^Indicative visualisation/);
    expect(mentions(RENDER_CAPTION)).toEqual([]);
    expect(readFileSync("components/presentations/deck.tsx", "utf8")).toContain("{RENDER_CAPTION}");
  });

  it("recognises a mention, and leaves identifiers and ordinary words alone", () => {
    for (const text of ["Drafted by AI", "AI generated images", "an A.I. tool", "uses artificial intelligence", "Artificial Intelligence"]) expect(mentions(text).length, text).toBe(1);
    for (const text of ["AI_MOCK", "lib/ai/mail", "aiUsage", "said again", "MAIL", "available", "detail", "ai-mock"]) expect(mentions(text), text).toEqual([]);
    expect(mentions(withoutComments("const a = 1; // AI writes this\n/* AI */ const b = 'https://example.com/x';"))).toEqual([]);
    expect(mentions(withoutComments('const text = "Written by AI"; // a note'))).toHaveLength(1);
  });

  it("keeps the required disclosure on the legal pages, which are the only exception", () => {
    expect(LEGAL_PAGES).toEqual(["app/privacy/page.tsx", "app/terms/page.tsx"]);
    for (const path of LEGAL_PAGES) expect(sources, path).not.toContain(path);
    expect(mentions(readFileSync("app/privacy/page.tsx", "utf8")).length).toBeGreaterThan(0);
  });
});

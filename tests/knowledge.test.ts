import { describe, expect, it } from "vitest";
import { answerLinks, sourceCards, typeOfHref } from "@/lib/ask/cards";
import { exampleQuestions, looksLikeQuestion } from "@/lib/ask/question";
import { mockRetrieve } from "@/lib/ask/mock";
import { contextBlock, parseFollowUps } from "@/lib/ask/prompt";
import { financeFigures, sourcesOf, taskMatches } from "@/lib/ask/records";
import { compactMessages, conversationTitle } from "@/lib/assistant/compact";
import { audiencesFor, canRead, readable, viewerFor } from "@/lib/knowledge/access";
import { chunkDoc, chunkText, contentHash, estimateTokens, MAX_TOKENS, OVERLAP_TOKENS, splitSections, tidy } from "@/lib/knowledge/chunk";
import { billDoc, invoiceDoc, lessonDoc, mailDoc, roomDocs, stripQuoted, supplierDocs, type RoomInput } from "@/lib/knowledge/docs";
import { keywordQuery, mergeResults } from "@/lib/knowledge/merge";
import type { KnowledgeDoc, KnowledgeHit } from "@/lib/knowledge/types";

const admin = { role: "studio_admin" as const };
const designer = { role: "designer" as const };
const client = { role: "client" as const };

const paragraph = (n: number) => Array.from({ length: n }, (_, i) => `Sentence ${i} talks about oak joinery and linen curtains for the lounge.`).join(" ");

describe("chunking", () => {
  it("keeps a short record as one passage", () => {
    expect(chunkText("Project: Test\nStage: Brief")).toEqual(["Project: Test\nStage: Brief"]);
    expect(chunkText("   ")).toEqual([]);
  });

  it("splits at headings and packs short sections together", () => {
    expect(splitSections("Intro\n## Brief\nWarm timber\n## Scope\nThree rooms").map((s) => s.heading)).toEqual([null, "Brief", "Scope"]);
    const chunks = chunkText("Intro\n## Brief\nWarm timber\n## Scope\nThree rooms");
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain("## Brief");
  });

  it("cuts a long section into passages of at most about 800 tokens, repeating the heading with overlap", () => {
    const text = `## Transcript\n${paragraph(400)}`;
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) {
      expect(c.startsWith("## Transcript")).toBe(true);
      expect(estimateTokens(c)).toBeLessThanOrEqual(MAX_TOKENS + OVERLAP_TOKENS);
    }
    // Each passage after the first starts with words from the end of the one before.
    const tailOfFirst = chunks[0].split(" ").slice(-3).join(" ");
    expect(chunks[1]).toContain(tailOfFirst);
    // Nothing is lost: every sentence is in some passage.
    for (const i of [0, 137, 399]) expect(chunks.some((c) => c.includes(`Sentence ${i} talks`))).toBe(true);
  });

  it("tidies spacing and drops stray markup", () => {
    expect(tidy("a  <b>bold</b>\n\n\n\nb")).toBe("a bold \n\nb".replace(" \n", "\n"));
  });
});

describe("hashing", () => {
  const doc: KnowledgeDoc = { sourceType: "task", sourceId: "t1", projectId: "p1", visibility: "team", title: "Order rug", url: "/projects/p1/tasks/t1", text: "Task: Order rug" };

  it("is stable for the same passage and changes when anything changes", () => {
    const a = chunkDoc(doc)[0].contentHash;
    expect(chunkDoc(doc)[0].contentHash).toBe(a);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(chunkDoc({ ...doc, text: "Task: Order rugs" })[0].contentHash).not.toBe(a);
    expect(chunkDoc({ ...doc, visibility: "costs" })[0].contentHash).not.toBe(a);
    expect(chunkDoc({ ...doc, title: "Order the rug" })[0].contentHash).not.toBe(a);
    expect(contentHash({ ...doc, projectId: null })).not.toBe(contentHash(doc));
  });

  it("numbers each record's passages from 0", () => {
    const chunks = chunkDoc({ ...doc, text: `## Notes\n${paragraph(300)}` });
    expect(chunks.map((c) => c.chunkIndex)).toEqual(chunks.map((_, i) => i));
  });
});

describe("who may read what", () => {
  it("gives designers costs but never finance, and admins everything", () => {
    expect(audiencesFor(designer)).toEqual(["client", "team", "catalogue", "costs"]);
    expect(audiencesFor(admin)).toEqual(["client", "team", "catalogue", "costs", "finance", "admin"]);
    expect(audiencesFor({ platformRole: "super_admin", role: "designer" })).toContain("finance");
    expect(audiencesFor(null)).toEqual([]);
  });

  it("never hands a designer an invoice or bill passage", () => {
    const invoice = chunkDoc(invoiceDoc({ id: "i1", projectId: "p1", projectName: "House", clientName: "A Client", kind: "deposit", status: "in_xero", title: "Deposit", number: "INV-1", issueDate: "2026-12-01", dueDate: "2026-12-15", totalCents: 500000, paidCents: 0 }));
    const bill = chunkDoc(billDoc({ id: "b1", projectId: "p1", projectName: "House", supplierName: "Supplier", reference: "S-9", status: "approved", issueDate: "2026-12-01", dueDate: "2026-12-30", totalCents: 120000, paidCents: 0 }));
    const viewer = viewerFor(designer);
    expect(readable([...invoice, ...bill], viewer)).toEqual([]);
    expect(readable([...invoice, ...bill], viewerFor(admin))).toHaveLength(2);
  });

  it("never hands a client trade cost, and only their own projects", () => {
    const room: RoomInput = {
      id: "r1",
      projectId: "p1",
      projectName: "House",
      name: "Lounge",
      type: "living",
      notes: null,
      budgetCents: 2000000,
      gstInclusive: true,
      lengthMm: 5000,
      widthMm: 4000,
      totals: { sellCents: 330000, costCents: 198000, marginExGstCents: 120000 },
      items: [
        {
          name: "Sofa",
          quantity: 1,
          category: "sofa",
          docCode: "FF-01",
          notes: null,
          shortlisted: 2,
          selected: { productName: "Linen Sofa", variantName: "Oat", brand: "Maker", supplierName: "Supplier", leadTimeDays: 42, available: true, discontinued: false, sellCents: 330000, costCents: 198000, marginExGstCents: 120000 },
        },
      ],
    };
    const [team, costs] = roomDocs(room);
    // The team document has client prices and nothing about trade cost or margin.
    expect(team.visibility).toBe("team");
    expect(team.text).toContain("$3,300");
    expect(team.text).not.toMatch(/trade|margin|\$1,980|\$1,200/i);
    expect(costs.visibility).toBe("costs");
    expect(costs.text).toContain("$1,980");

    const chunks = [...chunkDoc(team), ...chunkDoc(costs), { visibility: "client", projectId: null }];
    const theirs = viewerFor(client, ["p1"]);
    expect(readable(chunks, theirs)).toEqual([{ visibility: "client", projectId: null }]);
    expect(canRead({ visibility: "client", projectId: "p2" }, theirs)).toBe(false);
    expect(canRead({ visibility: "client", projectId: "p1" }, theirs)).toBe(true);
    expect(readable(chunks, viewerFor(designer))).toHaveLength(3);
  });

  it("keeps supplier discounts and pricing rules out of the supplier passage", () => {
    const [supplier, terms] = supplierDocs({ id: "s1", name: "Supplier", website: null, contactName: null, orderEmail: null, phone: null, leadTimeDays: 30, freightNote: null, notes: null, active: true, productCount: 12, defaultDiscountBps: 3500, accountNumber: "A1", rules: [{ matchType: "brand", matchValue: "Maker", discountBps: 4000 }] });
    expect(supplier.visibility).toBe("catalogue");
    expect(supplier.text).not.toMatch(/discount|35%|40%/i);
    expect(terms.visibility).toBe("costs");
    expect(terms.text).toContain("40%");
  });
});

describe("lesson passages", () => {
  it("link to the step, and keep admin only lessons from designers", () => {
    const base = { id: "team.invite", module: "team", moduleTitle: "Your Team", slug: "invite", title: "Invite a Designer", caption: "Choose Add Person.", line: null };
    const forAll = lessonDoc({ ...base, forDesigners: true });
    const adminOnly = lessonDoc({ ...base, forDesigners: false });
    expect(forAll.url).toBe("/learn/team/invite");
    expect(readable(chunkDoc(adminOnly), viewerFor(designer))).toEqual([]);
    expect(readable(chunkDoc(adminOnly), viewerFor(admin))).toHaveLength(1);
    expect(readable(chunkDoc(forAll), viewerFor(designer))).toHaveLength(1);
  });
});

describe("email passages", () => {
  it("keep each message's own words and drop quoted replies", () => {
    expect(stripQuoted("Thanks, Tuesday works.\n\nOn Mon, 1 Dec 2026, Studio wrote:\n> Does Tuesday suit?")).toBe("Thanks, Tuesday works.");
    const doc = mailDoc({ id: "m1", projectId: "p1", projectName: "House", subject: "Delivery day", kind: "supplier", status: "needs_reply", summary: null, messages: [{ direction: "in", from: "Supplier", sentAt: null, body: "Can we deliver Friday?\n> old" }] });
    expect(doc.text).toContain("Needs a reply");
    expect(doc.text).toContain("Can we deliver Friday?");
    expect(doc.text).not.toContain("old");
    expect(doc.url).toBe("/projects/p1/mail?thread=m1");
  });
});

describe("merging search results", () => {
  const hit = (id: string, sourceId = id, extra: Partial<KnowledgeHit> = {}): KnowledgeHit => ({ id, sourceType: "task", sourceId, projectId: null, projectName: null, visibility: "team", title: id, url: `/x/${id}`, text: id, ...extra });

  it("ranks a passage found both ways above passages found one way", () => {
    const merged = mergeResults([hit("a"), hit("b"), hit("c")], [hit("c"), hit("d")]);
    expect(merged[0].id).toBe("c");
    expect(merged.map((h) => h.id).sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps at most two passages from one record, and the limit", () => {
    const merged = mergeResults([hit("a1", "a"), hit("a2", "a"), hit("a3", "a"), hit("b")], [], { limit: 3 });
    expect(merged.map((h) => h.id)).toEqual(["a1", "a2", "b"]);
  });

  it("lifts titles holding a searched word and the project being looked at", () => {
    const merged = mergeResults([hit("x"), hit("y", "y", { title: "Lounge rug" })], [], { query: "rug for the lounge" });
    expect(merged[0].id).toBe("y");
    const byProject = mergeResults([hit("x"), hit("y", "y", { projectId: "p1" })], [], { projectId: "p1" });
    expect(byProject[0].id).toBe("y");
  });

  it("builds an OR word query without punctuation", () => {
    expect(keywordQuery("What's due, this week?")).toBe("what | due | this | week");
    expect(keywordQuery("!!")).toBeNull();
  });
});

describe("source cards", () => {
  const known = sourcesOf([{ id: "1", sourceType: "mail", sourceId: "t1", projectId: "p1", projectName: "Hill House", visibility: "team", title: "Delivery day", url: "/projects/p1/mail?thread=t1", text: "" }]);

  it("shows one card per record the answer links to, enriched from what was found", () => {
    const answer = "The supplier asked about [Friday](/projects/p1/mail?thread=t1). See [Hill House](/projects/p1) and [Friday again](/projects/p1/mail?thread=t1). Also [a chair](/catalogue/c1).";
    expect(answerLinks(answer).map((l) => l.href)).toEqual(["/projects/p1/mail?thread=t1", "/projects/p1", "/catalogue/c1"]);
    expect(sourceCards(answer, known)).toEqual([
      { href: "/projects/p1/mail?thread=t1", type: "mail", title: "Delivery day", project: "Hill House" },
      { href: "/projects/p1", type: "project", title: "Hill House", project: null },
    ]);
  });

  it("works out a record kind from its link", () => {
    expect(typeOfHref("/projects/p1/tasks/t1")).toBe("task");
    expect(typeOfHref("/help/search")).toBe("help");
    expect(typeOfHref("/projects/p1/schedule")).toBe("room");
    expect(typeOfHref("/dashboard")).toBe("page");
  });

  it("are never made from links in answers that found nothing", () => {
    expect(sourceCards("I could not find that in Studio Anju.", known)).toEqual([]);
  });
});

describe("the empty panel and questions", () => {
  it("chooses example questions by role", () => {
    expect(exampleQuestions({ kind: "other" }, { finance: true }).join(" ")).toMatch(/invoice/i);
    expect(exampleQuestions({ kind: "other" }, { finance: false }).join(" ")).not.toMatch(/invoice|bill/i);
    expect(exampleQuestions({ kind: "project", projectName: "Hill House" }, { finance: false })[0]).toContain("Hill House");
    for (const q of [...exampleQuestions({ kind: "other" }, { finance: true }), ...exampleQuestions({ kind: "other" }, { finance: false })]) expect(/[–—]/.test(q)).toBe(false);
  });

  it("tells questions from names", () => {
    expect(looksLikeQuestion("who is the electrician")).toBe(true);
    expect(looksLikeQuestion("Hill House")).toBe(false);
  });
});

describe("mock retrieval", () => {
  it("always finds the Search article first, the same way each time", () => {
    const a = mockRetrieve("how do I add a supplier", "designer");
    expect(a[0]).toMatchObject({ sourceType: "help", url: "/help/search" });
    expect(mockRetrieve("how do I add a supplier", "designer")).toEqual(a);
  });
});

describe("prompt pieces", () => {
  it("numbers the records given to the model and says when there are none", () => {
    expect(contextBlock([])).toContain("none");
    const block = contextBlock([{ kind: "Task", title: "Order rug", project: "Hill House", href: "/projects/p1/tasks/t1", text: "Due Friday" }]);
    expect(block).toContain("[1] Task: Order rug (project Hill House)");
    expect(block).toContain("href: /projects/p1/tasks/t1");
  });

  it("reads follow ups as at most three tidy questions without dashes", () => {
    expect(parseFollowUps("1. What is late?\n- Which rooms are over budget — and why?\n\nok\nWho is the builder?\nOne more question here?")).toEqual(["What is late?", "Which rooms are over budget , and why?", "Who is the builder?"]);
  });
});

describe("saved conversations", () => {
  it("keep only what was shown, and take their title from the first question", () => {
    const messages = [
      { id: "1", role: "user", parts: [{ type: "text", text: "Which emails need a reply?" }] },
      {
        id: "2",
        role: "assistant",
        parts: [
          { type: "data-sources", data: [] },
          { type: "tool-emailsNeedingReply", state: "output-available", output: { threads: ["lots"] } },
          { type: "text", text: "Two do." },
          { type: "tool-suggestAction", state: "output-available", output: { label: "Open Mail", href: "/mail" } },
        ],
      },
    ];
    const kept = compactMessages(messages);
    expect(kept[1].parts.map((p) => (p as { type: string }).type)).toEqual(["data-sources", "text", "tool-suggestAction"]);
    expect(conversationTitle(kept)).toBe("Which emails need a reply?");
    expect(conversationTitle([{ role: "user", parts: [{ type: "text", text: "x".repeat(120) }] }])).toHaveLength(80);
  });
});

describe("exact tools", () => {
  it("pick tasks by due date", () => {
    expect(taskMatches({ dueDate: "2026-12-18" }, "2026-12-19", { overdue: true })).toBe(true);
    expect(taskMatches({ dueDate: "2026-12-30" }, "2026-12-19", { dueWithinDays: 7 })).toBe(false);
    expect(taskMatches({ dueDate: null }, "2026-12-19", { dueWithinDays: 7 })).toBe(false);
  });

  it("sum what clients and suppliers are owed", () => {
    const f = financeFigures({
      invoices: [
        { id: "i1", projectId: "p1", status: "in_xero", dueDate: "2026-12-01", totalCents: 100000, amountPaidCents: 0, title: "Deposit", clientName: "C", xeroNumber: "INV-1" },
        { id: "i2", projectId: "p1", status: "paid", dueDate: "2026-12-01", totalCents: 50000, amountPaidCents: 50000, title: "Final", clientName: "C", xeroNumber: null },
        { id: "i3", projectId: "p1", status: "part_paid", dueDate: "2026-12-30", totalCents: 80000, amountPaidCents: 30000, title: "Progress", clientName: "C", xeroNumber: null },
      ],
      bills: [{ id: "b1", projectId: "p1", status: "approved", dueDate: "2026-12-10", totalCents: 20000, amountPaidCents: 0, supplierName: "S", supplierReference: "R1" }],
      projectNames: new Map([["p1", "Hill House"]]),
      projectId: null,
      today: "2026-12-19",
    });
    expect(f).toMatchObject({ clientsOwe: "$1,500", clientsOweOverdue: "$1,000", openInvoices: 2, overdueInvoices: 1, studioOwesSuppliers: "$200", overdueBills: 1 });
    expect(f.invoices[0]).toMatchObject({ invoice: "INV-1", project: "Hill House", overdue: true, href: "/projects/p1/money" });
  });
});

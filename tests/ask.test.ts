import { readUIMessageStream } from "ai";
import { describe, expect, it } from "vitest";
import { isAppHref, parseInline, parseMarkdown } from "@/lib/ask/markdown";
import { MOCK_HELP, mockAnswerChunks, mockAskStream } from "@/lib/ask/mock";
import { askInstructions } from "@/lib/ask/prompt";
import { looksLikeQuestion, pageKind, starterQuestions } from "@/lib/ask/question";
import { forViewer, matchHelp, mdxToText, shapeBudget, shapeFigures, shapeProduct, shapeSupplier, withoutCosts } from "@/lib/ask/shape";
import { helpArticles } from "@/content/help/registry";
import type { AskUIMessage } from "@/lib/ask/types";
import { summariseBudget } from "@/lib/pricing/budget";
import { tallyApprovals, waitingSlotIds } from "@/lib/projects/next-step";

describe("looksLikeQuestion", () => {
  it("offers Ask AI for questions", () => {
    expect(looksLikeQuestion("is the sofa in stock?")).toBe(true);
    expect(looksLikeQuestion("What is waiting on the client")).toBe(true);
    expect(looksLikeQuestion("what's late on the Hill project")).toBe(true);
    expect(looksLikeQuestion("how do I add a supplier")).toBe(true);
    expect(looksLikeQuestion("Compare the two lounge schemes")).toBe(true);
    for (const word of ["which", "where", "when", "why", "can", "show", "find", "list"]) expect(looksLikeQuestion(`${word} oak chairs`), word).toBe(true);
  });

  it("leaves plain searches alone", () => {
    expect(looksLikeQuestion("oak armchair under 2k")).toBe(false);
    expect(looksLikeQuestion("Reading Nook")).toBe(false);
    expect(looksLikeQuestion("showroom chairs")).toBe(false);
    expect(looksLikeQuestion("find")).toBe(false);
    expect(looksLikeQuestion("?")).toBe(false);
    expect(looksLikeQuestion("   ")).toBe(false);
  });
});

describe("starter questions", () => {
  it("name the project on a project page", () => {
    const questions = starterQuestions({ kind: "project", projectName: "Hillside House" });
    expect(questions[0]).toBe("What is still waiting on the client for Hillside House?");
    expect(questions.every((q) => !/[–—]/.test(q))).toBe(true);
  });

  it("read the kind of page from its path", () => {
    expect(pageKind("/projects/0b7c6c8e-4d43-4a5b-9a39-2f8b8f9d3c11/schedule")).toBe("project");
    expect(pageKind("/projects")).toBe("other");
    expect(pageKind("/catalogue/abc")).toBe("catalogue");
    expect(pageKind("/suppliers")).toBe("suppliers");
    expect(starterQuestions({ kind: "catalogue" }).length).toBeGreaterThan(2);
  });
});

describe("answer formatting", () => {
  it("reads paragraphs, lists, bold and links", () => {
    const blocks = parseMarkdown("Two items are late.\n\n- **Sofa** in [Lounge](/projects/p1/schedule)\n- Rug\n\n1. First\n2. Second");
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "list", "list"]);
    const list = blocks[1];
    expect(list.type === "list" && list.items[0]).toEqual([
      { type: "bold", children: [{ type: "text", text: "Sofa" }] },
      { type: "text", text: " in " },
      { type: "link", href: "/projects/p1/schedule", children: [{ type: "text", text: "Lounge" }] },
    ]);
    expect(blocks[2].type === "list" && blocks[2].ordered).toBe(true);
  });

  it("keeps only links inside the app and never passes markup through", () => {
    expect(isAppHref("/help/search")).toBe(true);
    expect(isAppHref("//evil.example")).toBe(false);
    expect(isAppHref("https://evil.example")).toBe(false);
    expect(isAppHref("/\\evil.example")).toBe(false);
    expect(isAppHref("javascript:alert(1)")).toBe(false);
    expect(parseInline("[Click](https://evil.example) now")).toEqual([{ type: "text", text: "Click now" }]);
    expect(parseInline("<img src=x onerror=alert(1)>")).toEqual([{ type: "text", text: "<img src=x onerror=alert(1)>" }]);
  });

  it("copes with an answer cut off part way through streaming", () => {
    expect(parseInline("See [Search and Qu")).toEqual([{ type: "text", text: "See [Search and Qu" }]);
    expect(parseInline("**Sofa")).toEqual([{ type: "text", text: "**Sofa" }]);
  });
});

describe("tool answers hide trade cost and margin", () => {
  const card = {
    id: "p1",
    name: "Oak Chair",
    brand: "Maker",
    category: "Chairs",
    productType: null,
    supplierId: "s1",
    supplierName: "Timber Co",
    supplierDiscountBps: 3000,
    minRetailCents: 60_000,
    maxRetailCents: 60_000,
    minTradeCents: 42_000,
    image: null,
  };

  it("gives products a client price, supplier and link, and trade only to people who may see costs", () => {
    const hidden = shapeProduct(card, false);
    expect(hidden).toMatchObject({ name: "Oak Chair", supplier: "Timber Co", price: "$600", href: "/catalogue/p1", supplierHref: "/suppliers/s1" });
    expect(JSON.stringify(hidden)).not.toMatch(/420|30%|trade|discount/i);
    expect(shapeProduct(card, true)).toMatchObject({ tradeFrom: "$420", supplierDiscount: "30%" });
  });

  it("leaves margin and the most to spend with suppliers out of the budget", () => {
    const summary = summariseBudget({ budgetCents: 110_000_00, gstInclusive: true, targetMarginBps: 2500, roomBudgets: [50_000_00] });
    const hidden = shapeBudget(summary, false);
    expect(hidden).toMatchObject({ hasBudget: true, budgetIncGst: "$110,000", allocatedToRooms: "$50,000" });
    expect(hidden).not.toHaveProperty("targetMargin");
    expect(hidden).not.toHaveProperty("mostToSpendWithSuppliers");
    expect(shapeBudget(summary, true)).toHaveProperty("targetMargin", "$25,000");
  });

  it("shows a selected product's cost and margin only to people who may see costs", () => {
    const figures = { sellCents: 100_00, costCents: 60_00, marginExGstCents: 36_36 };
    expect(shapeFigures(figures, 2, false)).toEqual({ price: "$100", lineTotal: "$200" });
    expect(shapeFigures(figures, 2, true)).toMatchObject({ tradeCost: "$60", marginExGst: "$72.72" });
  });

  it("leaves supplier discounts out", () => {
    const supplier = { id: "s1", name: "Timber Co", defaultDiscountBps: 3500, leadTimeDays: 42, active: true, productCount: 12 };
    expect(shapeSupplier(supplier, false)).toEqual({ id: "s1", name: "Timber Co", href: "/suppliers/s1", leadTime: "42 days", leadTimeDays: 42, active: true, productCount: 12 });
    expect(shapeSupplier(supplier, true)).toHaveProperty("tradeDiscount", "35%");
  });

  it("removes any cost field at any depth as a second check", () => {
    const answer = {
      name: "Hillside",
      selected: { spendIncGst: "$9,000", marginExGst: "$2,000", tradeCostIncGst: "$6,000" },
      rooms: [{ name: "Lounge", items: [{ tradeCost: "$1", price: "$2", discontinued: false }] }],
      supplierDiscount: "30%",
      markupPercent: 20,
    };
    const hidden = forViewer(answer, false);
    expect(hidden).toEqual({ name: "Hillside", selected: { spendIncGst: "$9,000" }, rooms: [{ name: "Lounge", items: [{ price: "$2", discontinued: false }] }] });
    expect(forViewer(answer, true)).toBe(answer);
    expect(withoutCosts(["a", 1, null])).toEqual(["a", 1, null]);
  });
});

describe("help lookups", () => {
  it("finds the right article from plain words", () => {
    expect(matchHelp(helpArticles, "how do I propose schemes for a room")[0]?.slug).toBe("room-schemes");
    expect(matchHelp(helpArticles, "ask the assistant a question")[0]?.slug).toBe("search");
    expect(matchHelp(helpArticles, "the")).toEqual([]);
  });

  it("turns an article's components into plain lines", () => {
    const text = mdxToText('Intro.\n\n<Flow label="x" steps={[\n  { title: "Open", text: "Cmd K.", icon: "search" },\n]} />\n\n<Steps>\n<Step title="New Project">\nOpens the form.\n</Step>\n</Steps>');
    expect(text).toContain("- Open: Cmd K.");
    expect(text).toContain("**New Project**");
    expect(text).toContain("Opens the form.");
    expect(text).not.toMatch(/<|icon:/);
  });
});

describe("instructions", () => {
  const base = { studioName: "Test Studio", userName: "Dana Designer", today: "2026-12-18", projectId: null, pathname: "/dashboard" };

  it("tell the model never to reveal costs to people who may not see them", () => {
    expect(askInstructions({ ...base, canSeeCosts: false })).toContain("may not see trade cost");
    expect(askInstructions({ ...base, canSeeCosts: true })).toContain("may see trade cost");
  });

  it("point at the project being looked at, and contain no em or en dashes", () => {
    const text = askInstructions({ ...base, canSeeCosts: true, projectId: "p-123", pathname: "/projects/p-123" });
    expect(text).toContain("project id p-123");
    expect(/[–—]/.test(text)).toBe(false);
  });
});

describe("the mock answer", () => {
  it("is always the same and links to a help article", () => {
    const a = mockAnswerChunks("What is late?").join("");
    expect(a).toBe(mockAnswerChunks("What is late?").join(""));
    expect(a).toContain(`[${MOCK_HELP.title}](/help/${MOCK_HELP.slug})`);
    expect(a).toContain("You asked: **What is late?**");
    expect(/[–—]/.test(a)).toBe(false);
  });

  it("streams as a full answer with sources, a suggested button and follow ups, without any network call", async () => {
    let last: AskUIMessage | undefined;
    for await (const message of readUIMessageStream<AskUIMessage>({ stream: mockAskStream("How do I search?", "designer") })) last = message;
    if (!last) throw new Error("No answer streamed");
    const text = last.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("");
    expect(text).toContain("This is a sample answer");
    expect(text).toContain("(/help/search)");
    const tools = last.parts.filter((p) => p.type.startsWith("tool-")).map((p) => p.type);
    expect(tools).toEqual(["tool-suggestAction"]);
    const sources = last.parts.find((p) => p.type === "data-sources");
    expect(sources && "data" in sources ? sources.data[0] : null).toMatchObject({ type: "help", url: "/help/search", title: MOCK_HELP.title });
    const followups = last.parts.find((p) => p.type === "data-followups");
    expect(followups && "data" in followups ? followups.data : []).toHaveLength(3);
    const action = last.parts.find((p) => p.type === "tool-suggestAction");
    expect(action && "output" in action ? action.output : null).toMatchObject({ label: "Open Search Help", href: "/help/search" });
  });
});

describe("items waiting on the client", () => {
  it("names the same items the tally counts as waiting", () => {
    const items = [
      { presentationId: "pr1", sectionId: "sec1", slotId: "sofa" },
      { presentationId: "pr1", sectionId: "sec1", slotId: "rug" },
      { presentationId: "pr1", sectionId: "sec2", slotId: "lamp" },
    ];
    const decisions = [{ sectionId: "sec1", slotId: "sofa", decision: "approved" as const, createdAt: new Date("2026-12-01") }];
    expect(tallyApprovals(items, decisions)).toEqual({ items: 3, approved: 1, declined: 0, waiting: 2 });
    expect(waitingSlotIds(items, decisions)).toEqual(["rug", "lamp"]);
  });
});

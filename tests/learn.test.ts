import { describe, expect, it } from "vitest";
import { getArticle } from "@/content/help/registry";
import { allSteps, journey, modules, modulesFor } from "@/content/learn/modules";
import { anchorExists, runLearnCheck } from "@/lib/learn/check";
import { checkLessonText, fleschKincaidGrade, sentences, syllables, words } from "@/lib/learn/readability";
import { fillRoute, matchRoute, routeParams, stepsForRoute } from "@/lib/learn/routes";

describe("readability", () => {
  it("counts syllables in everyday words", () => {
    expect(syllables("cat")).toBe(1);
    expect(syllables("click")).toBe(1);
    expect(syllables("project")).toBe(2);
    expect(syllables("make")).toBe(1);
    expect(syllables("budget")).toBe(2);
    expect(syllables("presentation")).toBe(4);
  });

  it("counts words and sentences", () => {
    expect(words("Click New Project.")).toEqual(["Click", "New", "Project"]);
    expect(words("It's the client's.")).toEqual(["Its", "the", "clients"]);
    expect(sentences("One. Two! Three?")).toBe(3);
    expect(sentences("No full stop")).toBe(1);
  });

  it("scores simple text low and dense text high", () => {
    expect(fleschKincaidGrade("Click New Project to start.")).toBeLessThan(4);
    expect(fleschKincaidGrade("")).toBe(0);
    const dense = "Comprehensive organisational documentation necessitates considerable administrative consideration regarding implementation responsibilities.";
    expect(fleschKincaidGrade(dense)).toBeGreaterThan(12);
  });

  it("flags long captions, dashes and hard reading", () => {
    expect(checkLessonText("Click New Lead to add an enquiry by hand.")).toEqual([]);
    expect(checkLessonText("One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.").map((p) => p.kind)).toContain("too-long");
    expect(checkLessonText("Add a room — then a sofa.").map((p) => p.kind)).toContain("dash");
    expect(checkLessonText("Click Save.", "Then go on – quickly.").map((p) => p.kind)).toContain("dash");
    expect(checkLessonText("Administrative documentation necessitates organisational consideration.").map((p) => p.kind)).toContain("grade");
  });
});

describe("lesson registry", () => {
  it("has thirteen modules with unique step ids", () => {
    expect(modules).toHaveLength(13);
    const ids = allSteps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of allSteps) expect(s.id).toBe(`${s.module}.${s.slug}`);
  });

  it("links every step to a real help article and keeps captions plain", () => {
    for (const s of allSteps) {
      expect(getArticle(s.help), s.id).toBeDefined();
      expect(checkLessonText(s.caption, s.line), s.id).toEqual([]);
    }
  });

  it("opens a real module from every journey stage", () => {
    expect(journey).toHaveLength(12);
    for (const j of journey) {
      const m = modules.find((x) => x.id === j.module);
      expect(m, j.stage).toBeDefined();
      if (j.step) expect(m!.steps.some((s) => s.slug === j.step), j.stage).toBe(true);
    }
  });

  it("keeps Finance and Team from designers", () => {
    const designer = modulesFor("designer").map((m) => m.id);
    expect(designer).not.toContain("finance");
    expect(designer).not.toContain("team");
    expect(designer).toContain("getting-around");
    expect(modulesFor("studio_admin").map((m) => m.id)).toContain("finance");
    expect(modulesFor("client")).toEqual([]);
    for (const m of modulesFor("designer")) for (const s of m.steps) expect(s.roles).toContain("designer");
  });
});

describe("routes", () => {
  it("matches the most specific pattern", () => {
    const patterns = ["/projects/[projectId]", "/projects/new", "/projects/[projectId]/schedule"];
    expect(matchRoute("/projects/new", patterns)).toBe("/projects/new");
    expect(matchRoute("/projects/abc", patterns)).toBe("/projects/[projectId]");
    expect(matchRoute("/projects/abc/schedule", patterns)).toBe("/projects/[projectId]/schedule");
    expect(matchRoute("/elsewhere", patterns)).toBeNull();
  });

  it("fills params and reports missing ones", () => {
    expect(routeParams("/projects/[projectId]/rooms/[roomId]/schemes")).toEqual(["projectId", "roomId"]);
    expect(fillRoute("/projects/[projectId]/schedule", { projectId: "p1" })).toBe("/projects/p1/schedule");
    expect(fillRoute("/projects/[projectId]/rooms/[roomId]/schemes", { projectId: "p1" })).toBeNull();
  });

  it("finds the steps for a page by role", () => {
    expect(stepsForRoute("/finance", "designer")).toEqual([]);
    expect(stepsForRoute("/finance", "studio_admin").length).toBeGreaterThan(0);
  });
});

describe("learn check", () => {
  const mod = (target: string, route = "/a", pending = false) => ({
    id: "m",
    title: "M",
    summary: "A short one.",
    icon: "x",
    roles: ["studio_admin" as const],
    minutes: 1,
    pendingCapture: pending,
    steps: [{ id: "m.s", slug: "s", module: "m", title: "S", roles: ["studio_admin" as const], route, target, caption: "Click Save.", help: "h", version: 1, capture: { state: "", themes: ["light" as const], kind: "still" as const } }],
  });
  const base = { routes: ["/a", "/b"], exempt: { "/b": "reason" }, helpSlugs: ["h"] };

  it("finds literal and template anchors", () => {
    const sources = [
      { path: "a.tsx", text: `<div data-guide="x.y" />` },
      { path: "b.tsx", text: "<a data-guide={`nav.${item.icon}`} />" },
      { path: "nav.tsx", text: "const icons = {\n  leads: Handshake,\n}" },
    ];
    expect(anchorExists("x.y", sources)).toBe(true);
    expect(anchorExists("nav.leads", sources)).toBe(true);
    expect(anchorExists("nav.nothing", sources)).toBe(false);
    expect(anchorExists("x.z", sources)).toBe(false);
  });

  it("passes a sound registry and fails a missing anchor, page or help article", () => {
    const sources = [{ path: "a.tsx", text: `<div data-guide="x.y" />` }];
    expect(runLearnCheck({ ...base, modules: [mod("x.y")], sources }).errors).toEqual([]);
    expect(runLearnCheck({ ...base, modules: [mod("x.gone")], sources }).errors.join()).toMatch(/anchor "x.gone"/);
    expect(runLearnCheck({ ...base, routes: ["/a", "/b", "/c"], modules: [mod("x.y")], sources }).errors.join()).toMatch(/\/c: signed in page with no Learn step/);
    expect(runLearnCheck({ ...base, helpSlugs: [], modules: [mod("x.y")], sources }).errors.join()).toMatch(/help article/);
  });

  it("does not check the anchors of a module pending capture", () => {
    expect(runLearnCheck({ ...base, modules: [mod("wizard.not.yet", "/a", true)], sources: [] }).errors).toEqual([]);
  });
});

import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { projectNavigation } from "@/lib/projects/navigation";

// Every page of a project sits in exactly one area of the project navigation, whichever branch added it. A new
// folder under the project needs a place in lib/projects/navigation.ts before this passes.

const root = "app/(app)/projects/[projectId]";
const folders = readdirSync(root).filter((name) => statSync(join(root, name)).isDirectory());
const counts = { showCosts: true, rooms: 2, itemsToChoose: 3, unreadMessages: 1, unreadMail: 4, openAlerts: 5, openTasks: 6, documents: 7 };
const groups = projectNavigation("/projects/p1", counts);
const pages = groups.flatMap((g) => g.pages);
const area = (key: string) => groups.find((g) => g.key === key)!;
const names = (key: string) => area(key).pages.map((p) => p.label);
const page = (label: string) => pages.find((p) => p.label === label)!;

describe("project navigation", () => {
  it("has the six areas, with the money area named Budget so it never reads the same as its Money page", () => {
    expect(groups.map((g) => g.label)).toEqual(["Overview", "Design", "Client", "Delivery", "Budget", "Project"]);
    for (const g of groups.filter((g) => g.pages.length > 1)) expect(g.pages.map((p) => p.label), g.label).not.toContain(g.label);
    expect(names("money")).toContain("Money");
  });

  it("puts every page in the area it belongs to", () => {
    expect(names("overview")).toEqual(["Overview"]);
    expect(names("design")).toEqual(["Rooms", "Selections", "Inspiration", "Moodboard", "Plans", "Renders", "Finishes", "Samples", "Fit Check"]);
    expect(names("client")).toEqual(["Presentations", "Proposal", "Variations", "Messages", "Email", "Meeting Notes"]);
    expect(names("delivery")).toEqual(["Ordering", "Receiving", "Calendar", "Site Visits", "Price Alerts"]);
    expect(names("money")).toEqual(["Money", "Time"]);
    expect(names("project")).toEqual(["Tasks", "Documents", "Activity"]);
  });

  it("gives every page a unique key, name, address and a line about it", () => {
    for (const field of ["key", "label", "href"] as const) expect(new Set(pages.map((p) => p[field])).size, field).toBe(pages.length);
    for (const p of pages) {
      expect(p.description.length, p.label).toBeGreaterThan(10);
      expect(p.href.startsWith("/projects/p1"), p.label).toBe(true);
      expect(/\bAI\b/.test(`${p.label} ${p.description}`), p.label).toBe(false);
    }
  });

  it("places every folder under a project in exactly one page", () => {
    const claimed = pages.flatMap((p) => p.match);
    expect(new Set(claimed).size, "a folder is claimed by two pages").toBe(claimed.length);
    for (const folder of folders) expect(claimed, `${folder} has no place in the project navigation`).toContain(folder);
    for (const name of claimed.filter(Boolean)) expect(folders, `${name} is in the navigation but has no folder`).toContain(name);
  });

  it("highlights the parent for pages further in", () => {
    const owner = (folder: string) => pages.find((p) => p.match.includes(folder))?.label;
    expect(statSync(join(root, "mail", "log")).isDirectory()).toBe(true);
    expect(owner("mail")).toBe("Email");
    expect(statSync(join(root, "tasks", "[taskId]")).isDirectory()).toBe(true);
    expect(owner("tasks")).toBe("Tasks");
    expect(owner("schemes")).toBe("Rooms");
    expect(owner("visit")).toBe("Site Visits");
    expect(owner("edit")).toBe("Overview");
    expect(owner("")).toBe("Overview");
  });

  it("shows a number only for what is waiting on someone, and reads every count out in words", () => {
    expect(page("Tasks")).toMatchObject({ count: 6, countText: "6 open tasks", attention: true });
    expect(page("Email")).toMatchObject({ count: 4, countText: "4 unread conversations", attention: true });
    expect(page("Price Alerts")).toMatchObject({ count: 5, attention: true });
    expect(page("Selections")).toMatchObject({ count: 3, attention: true });
    expect(page("Rooms")).toMatchObject({ count: 2, countText: "2 rooms" });
    expect(page("Rooms").attention).toBeUndefined();
    expect(page("Documents").attention).toBeUndefined();
    expect(projectNavigation("/projects/p1", { ...counts, openTasks: 1 }).flatMap((g) => g.pages).find((p) => p.key === "tasks")?.countText).toBe("1 open task");
  });

  it("keeps Ordering and Money for people who see costs", () => {
    const without = projectNavigation("/projects/p1", { ...counts, showCosts: false }).flatMap((g) => g.pages).map((p) => p.label);
    expect(without).not.toContain("Ordering");
    expect(without).not.toContain("Money");
    expect(without).toContain("Time");
    expect(without).toContain("Receiving");
  });
});

import { describe, expect, it } from "vitest";
import { currentByPath, resolveTab, tabHref } from "@/lib/section/tabs";

const tabs = ["overview", "projects", "suppliers"] as const;

describe("section tabs", () => {
  it("reads the tab from the address, falling back to the first", () => {
    expect(resolveTab("projects", tabs)).toBe("projects");
    expect(resolveTab(" Projects ", tabs)).toBe("projects");
    expect(resolveTab("#suppliers", tabs)).toBe("suppliers");
    expect(resolveTab(undefined, tabs)).toBe("overview");
    expect(resolveTab("<script>", tabs)).toBe("overview");
  });

  it("maps old names to where they live now", () => {
    expect(resolveTab("suppliers-and-spend", tabs, { "suppliers-and-spend": "suppliers" })).toBe("suppliers");
  });

  it("builds addresses that keep the rest, with no tab for the first", () => {
    expect(tabHref("/reports", "overview", tabs)).toBe("/reports");
    expect(tabHref("/reports", "overview", tabs, { period: "month", tab: "projects" })).toBe("/reports?period=month");
    expect(tabHref("/reports", "projects", tabs, { period: "custom", from: "2026-01-01", to: "2026-03-31", sort: "x:y", stage: undefined }, ["sort"])).toBe("/reports?period=custom&from=2026-01-01&to=2026-03-31&tab=projects");
  });

  it("finds the section a path is under", () => {
    const hrefs = ["/settings/team", "/settings/email", "/settings/email/log"];
    expect(currentByPath("/settings/team/123", hrefs)).toBe("/settings/team");
    expect(currentByPath("/settings/email/log", hrefs)).toBe("/settings/email/log");
    expect(currentByPath("/settings/email/", hrefs)).toBe("/settings/email");
    expect(currentByPath("/settings/teams", hrefs)).toBeNull();
  });
});

import { legacyReportHref, reportHref, resolveReportTab } from "@/lib/reports/tabs";

describe("report tabs", () => {
  const period = { key: "month" as const, from: "2026-12-01", to: "2026-12-31", label: "December 2026" };

  it("reads a report tab, falling back to the overview", () => {
    expect(resolveReportTab("client-decisions")).toBe("client-decisions");
    expect(resolveReportTab("leads-and-proposals")).toBe("overview");
    expect(resolveReportTab(null)).toBe("overview");
  });

  it("builds a report's address with its period", () => {
    expect(reportHref("overview", period)).toBe("/reports?period=month");
    expect(reportHref("projects", period, { stage: "brief", compare: undefined })).toBe("/reports?period=month&stage=brief&tab=projects");
    expect(reportHref("projects", { key: "custom", from: "2026-01-01", to: "2026-03-31", label: "" })).toBe("/reports?period=custom&from=2026-01-01&to=2026-03-31&tab=projects");
  });

  it("sends old report addresses to their tab", () => {
    expect(legacyReportHref("studio-performance", {})).toBe("/reports?tab=studio-performance");
    expect(legacyReportHref("projects", { stage: "brief", period: "fy" })).toBe("/reports?stage=brief&period=fy&tab=projects");
    expect(legacyReportHref("not-a-report", { period: "fy" })).toBe("/reports?period=fy");
  });
});

import { leadTabHref, resolveLeadTab } from "@/lib/leads/tabs";

describe("lead tabs", () => {
  it("opens the overview by default, and All Leads for the old board and list addresses", () => {
    expect(resolveLeadTab(undefined, undefined)).toEqual({ tab: "overview", view: "board" });
    expect(resolveLeadTab(undefined, "list")).toEqual({ tab: "all", view: "list" });
    expect(resolveLeadTab(undefined, "board")).toEqual({ tab: "all", view: "board" });
    expect(resolveLeadTab("sent")).toEqual({ tab: "sent", view: "board" });
    expect(resolveLeadTab("proposal_sent").tab).toBe("sent");
    expect(resolveLeadTab("nonsense").tab).toBe("overview");
  });

  it("builds tab addresses", () => {
    expect(leadTabHref("overview")).toBe("/leads");
    expect(leadTabHref("all")).toBe("/leads?tab=all");
    expect(leadTabHref("all", "list")).toBe("/leads?view=list&tab=all");
    expect(leadTabHref("lost", "list")).toBe("/leads?tab=lost");
  });
});

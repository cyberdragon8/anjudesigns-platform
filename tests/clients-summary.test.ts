import { describe, expect, it } from "vitest";
import { clientState, isPracticeClient, latestProject, matchesFilter, owedBy, sortClients, suburbOf, totalValue, type ClientProject } from "@/lib/clients/summary";

const project = (over: Partial<ClientProject>): ClientProject => ({ id: "p", name: "Sample Project", stage: "brief", budgetCents: null, updatedAt: "2026-12-01T00:00:00.000Z", isPractice: false, ...over });

describe("clients summary", () => {
  it("finds the suburb in an address", () => {
    expect(suburbOf("12 Sample Street, Paddington QLD 4064")).toBe("Paddington");
    expect(suburbOf("12 Sample Street, New Farm, QLD 4005")).toBe("New Farm");
    expect(suburbOf("12 Sample Street")).toBeNull();
    expect(suburbOf(null)).toBeNull();
  });

  it("tells current, past and practice clients apart", () => {
    expect(clientState([])).toBe("none");
    expect(clientState([project({ stage: "complete" })])).toBe("past");
    expect(clientState([project({ stage: "complete" }), project({ stage: "ordering" })])).toBe("active");
    expect(clientState([project({ isPractice: true })])).toBe("none");
    expect(isPracticeClient([project({ isPractice: true })])).toBe(true);
    expect(isPracticeClient([project({ isPractice: true }), project({})])).toBe(false);
    expect(isPracticeClient([])).toBe(false);
  });

  it("adds up value and picks the latest project, leaving out practice projects", () => {
    const list = [project({ id: "a", budgetCents: 10_000_00, updatedAt: "2026-11-01" }), project({ id: "b", budgetCents: null, updatedAt: "2026-12-01" }), project({ id: "c", budgetCents: 99_000_00, isPractice: true, updatedAt: "2026-12-10" })];
    expect(totalValue(list)).toBe(10_000_00);
    expect(latestProject(list)?.id).toBe("b");
  });

  it("works out what is owed and overdue", () => {
    const owed = owedBy(
      [
        { projectId: "a", totalCents: 1000, paidCents: 400, dueDate: "2026-12-01" },
        { projectId: "a", totalCents: 500, paidCents: 0, dueDate: "2026-12-31" },
        { projectId: "a", totalCents: 300, paidCents: 300, dueDate: "2026-11-01" },
      ],
      "2026-12-20",
    );
    expect(owed).toEqual({ owedCents: 1100, overdueCents: 600, invoicedCents: 1800, paidCents: 700 });
  });

  it("filters and sorts", () => {
    const rows = [
      { name: "beta", state: "active" as const, valueCents: 100, owedCents: 0, lastActivity: "2026-12-01" },
      { name: "Alpha", state: "past" as const, valueCents: 500, owedCents: 50, lastActivity: "2026-10-01" },
      { name: "Gamma", state: "none" as const, valueCents: 0, owedCents: 0, lastActivity: null },
    ];
    expect(rows.filter((r) => matchesFilter(r, "active")).map((r) => r.name)).toEqual(["beta"]);
    expect(rows.filter((r) => matchesFilter(r, "past")).map((r) => r.name)).toEqual(["Alpha"]);
    expect(rows.filter((r) => matchesFilter(r, "owes")).map((r) => r.name)).toEqual(["Alpha"]);
    expect(sortClients(rows, "name").map((r) => r.name)).toEqual(["Alpha", "beta", "Gamma"]);
    expect(sortClients(rows, "value").map((r) => r.name)).toEqual(["Alpha", "beta", "Gamma"]);
    expect(sortClients(rows, "activity").map((r) => r.name)).toEqual(["beta", "Alpha", "Gamma"]);
  });
});

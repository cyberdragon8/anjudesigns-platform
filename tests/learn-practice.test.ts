import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { stepsChangedOn } from "@/components/help/lesson-updates";
import { invoices } from "@/lib/db/schema";
import { isMissingTable } from "@/lib/learn/db-errors";
import { notPractice, notPracticeProject } from "@/lib/learn/practice";

const dialect = new PgDialect();
const text = (q: Parameters<PgDialect["sqlToQuery"]>[0]) => dialect.sqlToQuery(q);

describe("practice exclusion", () => {
  it("keeps practice projects out of project queries", () => {
    const q = text(notPractice());
    expect(q.sql).toBe('"projects"."is_practice" = $1');
    expect(q.params).toEqual([false]);
  });

  it("keeps rows of practice projects out of other tables, and keeps rows with no project", () => {
    const q = text(notPracticeProject(invoices.projectId));
    expect(q.sql).toBe('not exists (select 1 from "projects" where "projects"."id" = "invoices"."project_id" and "projects"."is_practice")');
  });
});

describe("missing table guard", () => {
  it("knows a missing table or column, even wrapped", () => {
    expect(isMissingTable({ code: "42P01" })).toBe(true);
    expect(isMissingTable(new Error("wrapped", { cause: { code: "42703" } }))).toBe(true);
    expect(isMissingTable({ code: "23505" })).toBe(false);
    expect(isMissingTable(null)).toBe(false);
  });
});

describe("What's New lesson links", () => {
  it("lists only the steps changed on that day", () => {
    expect(stepsChangedOn("1999-01-01")).toEqual([]);
    for (const s of stepsChangedOn("2026-12-19")) expect(s.changed).toBe("2026-12-19");
  });
});

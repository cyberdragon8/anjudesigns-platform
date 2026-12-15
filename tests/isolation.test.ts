import { getTableColumns, getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";

// Every table that holds a studio's data must carry the studio it belongs to, so every query can be limited
// to that studio. A new table without one fails here until it is either given the column or listed below
// with the reason it does not need it.
const shared: Record<string, string> = {
  users: "A person can belong to more than one studio. Access is through memberships.",
  sessions: "Sign in sessions, managed by the sign in library.",
  accounts: "Managed by the sign in library.",
  verifications: "One time codes, managed by the sign in library.",
  rate_limits: "Request counters keyed by address or person.",
  passkeys: "Belong to a person, not a studio. Managed by the sign in library.",
  studios: "The studios themselves.",
};

describe("studio isolation", () => {
  const tables = (Object.values(schema) as unknown[]).filter((value): value is PgTable => is(value, PgTable));

  it("finds the tables", () => {
    expect(tables.length).toBeGreaterThan(30);
  });

  it("has a studio on every table that is not deliberately shared", () => {
    const missing = tables.filter((table) => !("studioId" in getTableColumns(table)) && !(getTableName(table) in shared)).map(getTableName);
    expect(missing).toEqual([]);
  });

  it("requires the studio on every table except the two that also record platform level events", () => {
    const optional = tables.filter((table) => {
      const column = (getTableColumns(table) as Record<string, { notNull: boolean } | undefined>).studioId;
      return column && !column.notNull;
    });
    expect(optional.map(getTableName).sort()).toEqual(["audit_log", "support_requests"]);
  });

  it("does not list a table as shared that no longer exists", () => {
    const names = new Set(tables.map(getTableName));
    expect(Object.keys(shared).filter((name) => !names.has(name))).toEqual([]);
  });
});

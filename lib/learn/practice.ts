import { and, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { isMissingTable } from "./db-errors";

// The Practice Home: a made up project inside the studio where people can try things safely. It is left out of
// reports, finance, cash flow, the inbox and the dashboard counts, so it never changes a real figure.

export const PRACTICE_PROJECT_NAME = "Practice Home";

/** The made up studio the Learn pictures are taken in (scripts/learn-demo-seed.ts). Never sent anything. */
export const LEARN_DEMO_SLUG = "learn-demo";

/**
 * A condition that keeps practice projects out of a query on the projects table. Use it in every studio wide
 * figure: reports, finance, cash flow, the inbox and the dashboard.
 */
export function notPractice(): SQL {
  if (!practiceColumn()) return sql`true`;
  return eq(projects.isPractice, false);
}

/**
 * Whether the projects table has its is_practice column in this build. Always true once migration 0030 is in;
 * the check lets the app run against a database from before it while the migration waits to be applied.
 */
export const practiceColumn = () => "isPractice" in projects;

/** The same, for a query that reaches projects through a project id column on another table. */
export function notPracticeProject(projectIdColumn: SQL.Aliased | { getSQL(): SQL } | SQL): SQL {
  if (!practiceColumn()) return sql`true`;
  return sql`not exists (select 1 from ${projects} where ${projects.id} = ${projectIdColumn} and ${projects.isPractice})`;
}

/** The studio's Practice Home, or null when it has not been set up. */
export async function practiceProjectId(studioId: string): Promise<string | null> {
  if (!practiceColumn()) return null;
  try {
    const [row] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.studioId, studioId), eq(projects.isPractice, true)))
      .limit(1);
    return row?.id ?? null;
  } catch (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
}

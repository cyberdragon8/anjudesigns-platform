import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// Walk the Home sections need the "walkthrough" value on the section_kind enum (migration 0035_walkthrough).
// Until that migration has run the option is hidden, and nothing else changes. Once seen, the answer is kept for the life
// of the server, since a value is never taken off an enum.
export const WALKTHROUGH_KIND = "walkthrough";
let supported = false;

export async function walkthroughSupported(): Promise<boolean> {
  if (supported) return true;
  try {
    const rows = await db.execute(sql`select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'section_kind' and e.enumlabel = ${WALKTHROUGH_KIND} limit 1`);
    supported = rows.rows.length > 0;
  } catch {
    supported = false;
  }
  return supported;
}

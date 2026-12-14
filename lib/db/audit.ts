import "server-only";
import { db } from "./index";
import { auditLog } from "./schema";

export async function audit(entry: {
  studioId: string | null;
  userId: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
}) {
  await db.insert(auditLog).values(entry);
}

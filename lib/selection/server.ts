import "server-only";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { roomSlots, savedViews, scheduleCustomFields } from "@/lib/db/schema";
import { allFields, type FieldDef, type StoredField } from "./custom-fields";
import { readConfig, type SavedView } from "./views";

export type StudioField = StoredField & { id: string };

/** The studio's own schedule fields that are still in use, in the order they were set up. */
export async function listStudioFields(studioId: string): Promise<StudioField[]> {
  const rows = await db
    .select()
    .from(scheduleCustomFields)
    .where(and(eq(scheduleCustomFields.studioId, studioId), isNull(scheduleCustomFields.archivedAt)))
    .orderBy(asc(scheduleCustomFields.sortOrder), asc(scheduleCustomFields.createdAt));
  return rows.map((r) => ({ id: r.id, key: r.key, label: r.label, kind: r.kind, choices: r.choices ?? [], audiences: r.audiences ?? [], category: r.category }));
}

/** Every field an item can carry in this studio: the built in specification fields, then the studio's own. */
export async function loadFields(studioId: string): Promise<FieldDef[]> {
  return allFields(await listStudioFields(studioId));
}

/** The views saved on a project that this person can use: the team's, and their own. */
export async function listSavedViews(studioId: string, projectId: string, userId: string): Promise<SavedView[]> {
  const rows = await db
    .select()
    .from(savedViews)
    .where(and(eq(savedViews.studioId, studioId), eq(savedViews.projectId, projectId), or(eq(savedViews.scope, "team"), eq(savedViews.ownerId, userId))))
    .orderBy(asc(savedViews.name));
  return rows.map((r) => ({ id: r.id, name: r.name, scope: r.scope === "team" ? "team" : "personal", isDefault: r.isDefault, mine: r.ownerId === userId, config: readConfig(r.config) }));
}

/** Every document code in use on a project, with the item it is on. */
export async function projectCodes(studioId: string, projectId: string) {
  return db
    .select({ id: roomSlots.id, docCode: roomSlots.docCode, scheduleType: roomSlots.scheduleType, category: roomSlots.category })
    .from(roomSlots)
    .where(and(eq(roomSlots.studioId, studioId), eq(roomSlots.projectId, projectId)))
    .orderBy(asc(roomSlots.sortOrder), asc(roomSlots.createdAt));
}

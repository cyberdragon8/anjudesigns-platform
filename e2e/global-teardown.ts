import { del, list } from "@vercel/blob";
import { config } from "dotenv";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "../lib/db";
import { auditLog, studioBranding, studios, supportRequests, users, verifications } from "../lib/db/schema";
import { people, testStudios } from "./fixtures";

config({ path: ".env.local" });

// Removes everything the tests created so no test data is left in the database or the file store.
export default async function globalTeardown() {
  const emails = Object.values(people).map((p) => p.email);
  // Every test account uses this domain, including clients invited during the tests.
  const rows = await db.select({ id: users.id }).from(users).where(like(users.email, "%@studioanju.test"));
  const ids = rows.map((r) => r.id);

  const testStudioRows = await db.select({ id: studios.id }).from(studios).where(inArray(studios.slug, Object.values(testStudios)));
  for (const studio of testStudioRows) {
    const files = await list({ prefix: `studios/${studio.id}/` });
    if (files.blobs.length) await del(files.blobs.map((b) => b.url));
  }
  // Deleting a studio removes its clients, projects, rooms, documents and proposals.
  await db.delete(studios).where(inArray(studios.slug, Object.values(testStudios)));

  await db.delete(supportRequests).where(inArray(supportRequests.email, emails));
  if (ids.length) await db.delete(auditLog).where(inArray(auditLog.userId, ids));
  await db.delete(verifications).where(like(verifications.identifier, "%@studioanju.test"));
  await db.delete(users).where(like(users.email, "%@studioanju.test"));

  const [studio] = await db.select().from(studios).where(eq(studios.slug, "anju-designs")).limit(1);
  if (studio) await db.update(studioBranding).set({ primaryColor: "#1a1714", accentColor: "#c4453f" }).where(eq(studioBranding.studioId, studio.id));
}

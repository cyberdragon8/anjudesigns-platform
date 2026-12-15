import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { config } from "dotenv";
import { db } from "../lib/db";
import { memberships, studios, users } from "../lib/db/schema";
import { eq, inArray } from "drizzle-orm";
import { captureFile } from "../playwright.config";
import { people } from "./fixtures";

config({ path: ".env.local" });

export default async function globalSetup() {
  rmSync(captureFile, { force: true });

  const [studio] = await db.select().from(studios).where(eq(studios.slug, "anju-designs")).limit(1);
  if (!studio) throw new Error("Run pnpm db:seed first");

  const emails = Object.values(people).map((p) => p.email);
  await db.delete(users).where(inArray(users.email, emails));
  for (const person of Object.values(people)) {
    const id = randomUUID();
    await db.insert(users).values({ id, email: person.email, name: person.name, emailVerified: true });
    await db.insert(memberships).values({ studioId: studio.id, userId: id, role: person.role });
  }
}

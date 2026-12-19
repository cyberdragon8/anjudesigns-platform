import { randomUUID } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { config } from "dotenv";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "../lib/db";
import { clients, memberships, projectMembers, projects, studios, users } from "../lib/db/schema";
import { captureFile, smsCaptureFile } from "../playwright.config";
import { otherStudioProjectName, people, testStudios } from "./fixtures";

config({ path: ".env.local" });

export const stateFile = "/tmp/studioanju-e2e-state.json";

export default async function globalSetup() {
  rmSync(captureFile, { force: true });
  rmSync(smsCaptureFile, { force: true });

  const [anju] = await db.select().from(studios).where(eq(studios.slug, "studio-anju")).limit(1);
  if (!anju) throw new Error("Run pnpm db:seed first");

  // Start clean in case an earlier run was interrupted.
  await db.delete(studios).where(inArray(studios.slug, Object.values(testStudios)));
  await db.delete(users).where(like(users.email, "%@studioanju.test"));

  const [main] = await db.insert(studios).values({ name: "E2E Studio", slug: testStudios.main }).returning();
  const [other] = await db.insert(studios).values({ name: "E2E Other Studio", slug: testStudios.other }).returning();
  const [selections] = await db.insert(studios).values({ name: "E2E Selections Studio", slug: testStudios.selections }).returning();

  // Only clients on at least one project may sign in, so every test client is placed on a project in the
  // throwaway E2E studio. It never shows in their own studio's portal.
  const [accessClient] = await db.insert(clients).values({ studioId: main.id, name: "E2E Access Client" }).returning();
  const [accessProject] = await db.insert(projects).values({ studioId: main.id, clientId: accessClient.id, name: "E2E Client Access", budgetCents: 1_000_00 }).returning();

  for (const [key, person] of Object.entries(people)) {
    const id = randomUUID();
    await db.insert(users).values({ id, email: person.email, name: person.name, emailVerified: true });
    await db.insert(memberships).values({ studioId: key === "sel" ? selections.id : key.startsWith("pm") ? main.id : anju.id, userId: id, role: person.role });
    if (person.role === "client") await db.insert(projectMembers).values({ studioId: main.id, projectId: accessProject.id, userId: id });
  }

  const [otherClient] = await db.insert(clients).values({ studioId: other.id, name: "Other Studio Client" }).returning();
  const [otherProject] = await db.insert(projects).values({ studioId: other.id, clientId: otherClient.id, name: otherStudioProjectName, budgetCents: 99_000_00 }).returning();

  writeFileSync(stateFile, JSON.stringify({ mainStudioId: main.id, otherStudioId: other.id, otherProjectId: otherProject.id, otherClientId: otherClient.id }));
}

// Creates the first studio, its branding and its admin users. Safe to run more than once.
// Usage: SEED_ADMIN_EMAILS="first@example.com,second@example.com" pnpm db:seed
import { randomUUID } from "node:crypto";
import { config } from "dotenv";

config({ path: ".env.local" });

async function main() {
  const { db } = await import("../lib/db");
  const { memberships, studioBranding, studios, users } = await import("../lib/db/schema");
  const { eq } = await import("drizzle-orm");

  const [studio] = await db
    .insert(studios)
    .values({ name: "Studio Anju", slug: "studio-anju" })
    .onConflictDoUpdate({ target: studios.slug, set: { name: "Studio Anju" } })
    .returning();

  await db
    .insert(studioBranding)
    .values({
      studioId: studio.id,
      logoUrl: "/brand/studio-anju-logo.png",
      logoOnDarkUrl: "/brand/studio-anju-logo-white.png",
      markUrl: "/brand/studio-anju-mark.png",
    })
    .onConflictDoNothing();

  const emails = (process.env.SEED_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  for (const [i, email] of emails.entries()) {
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const name = email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const user =
      existing[0] ??
      (await db.insert(users).values({ id: randomUUID(), email, name, emailVerified: true, platformRole: i === 0 ? "super_admin" : null }).returning())[0];
    await db.insert(memberships).values({ studioId: studio.id, userId: user.id, role: "studio_admin" }).onConflictDoNothing();
    console.log(`Admin ready: ${email}`);
  }

  console.log(`Studio ready: ${studio.name}${emails.length ? "" : " (no SEED_ADMIN_EMAILS given, so no users were added)"}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

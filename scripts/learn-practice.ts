// pnpm learn:practice --studio <slug> [--reset]
//
// Sets up the Practice Home: a made up project, flagged as practice, where people can try everything Learn shows
// without touching a real client or a real figure. Practice projects are left out of reports, finance, cash flow,
// the inbox and the dashboard (see lib/learn/practice.ts).
//
// Safe to run more than once. An existing Practice Home is left as it is, so nobody loses what they tried,
// unless --reset is given, which removes the practice project (and only it) and makes a fresh one.
// It writes only rows it creates: one practice client, one practice project, its rooms and its schedule items.
import { config } from "dotenv";

config({ path: ".env.local" });

export const PRACTICE = {
  client: "Practice Client",
  project: "Practice Home",
  address: "1 Practice Lane, Sampleton",
  brief:
    "A made up home for practice. The client wants a warm, calm living room with room for six, a kitchen that feels lighter, and a main bedroom that is restful. Natural timber, soft linen and a little clay colour.",
  scope: "Furniture, lighting and soft furnishings for three rooms.",
  constraints: "Nothing here is real. Try anything.",
  rooms: [
    { name: "Living Room", type: "living", lengthMm: 6200, widthMm: 4400, heightMm: 2700, budgetCents: 18_000_00, items: ["Sofa", "Armchair", "Coffee Table", "Rug", "Floor Lamp"] },
    { name: "Kitchen", type: "kitchen", lengthMm: 4800, widthMm: 3600, heightMm: 2700, budgetCents: 9_000_00, items: ["Bar Stools", "Pendant Lights"] },
    { name: "Main Bedroom", type: "bedroom", lengthMm: 4600, widthMm: 4000, heightMm: 2700, budgetCents: 11_000_00, items: ["Bed", "Bedside Tables", "Bedside Lamps", "Throw"] },
  ],
} as const;

export async function setUpPractice(slug: string, opts: { reset?: boolean } = {}) {
  const { db } = await import("../lib/db");
  const { clients, projects, rooms, roomSlots, studios } = await import("../lib/db/schema");
  const { and, eq } = await import("drizzle-orm");

  const [studio] = await db.select().from(studios).where(eq(studios.slug, slug)).limit(1);
  if (!studio) throw new Error(`No studio with the slug "${slug}"`);

  const existing = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.studioId, studio.id), eq(projects.isPractice, true)));
  if (existing.length && !opts.reset) return { studioId: studio.id, projectId: existing[0].id, created: false };
  // Only practice projects are ever removed. Rooms and schedule items go with them.
  if (existing.length) await db.delete(projects).where(and(eq(projects.studioId, studio.id), eq(projects.isPractice, true)));

  let [client] = await db.select().from(clients).where(and(eq(clients.studioId, studio.id), eq(clients.name, PRACTICE.client))).limit(1);
  client ??= (await db.insert(clients).values({ studioId: studio.id, name: PRACTICE.client, notes: "Made up client for the Practice Home. Not a real person." }).returning())[0];

  const [project] = await db
    .insert(projects)
    .values({
      studioId: studio.id,
      clientId: client.id,
      name: PRACTICE.project,
      isPractice: true,
      stage: "selection",
      siteAddress: PRACTICE.address,
      brief: PRACTICE.brief,
      scope: PRACTICE.scope,
      constraints: PRACTICE.constraints,
      budgetCents: 38_000_00,
    })
    .returning();

  for (const [i, r] of PRACTICE.rooms.entries()) {
    const [room] = await db
      .insert(rooms)
      .values({ studioId: studio.id, projectId: project.id, name: r.name, type: r.type, lengthMm: r.lengthMm, widthMm: r.widthMm, heightMm: r.heightMm, budgetCents: r.budgetCents, sortOrder: i })
      .returning();
    await db.insert(roomSlots).values(r.items.map((name, j) => ({ studioId: studio.id, projectId: project.id, roomId: room.id, name, sortOrder: j })));
  }
  return { studioId: studio.id, projectId: project.id, created: true };
}

async function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf("--studio");
  const slug = i >= 0 ? args[i + 1] : undefined;
  if (!slug) {
    console.error("Usage: pnpm learn:practice --studio <studio slug> [--reset]");
    process.exit(1);
  }
  const result = await setUpPractice(slug, { reset: args.includes("--reset") });
  console.log(result.created ? `Practice Home created in ${slug}: ${result.projectId}` : `Practice Home already there in ${slug}: ${result.projectId} (use --reset for a fresh one)`);
  process.exit(0);
}

if (process.argv[1]?.endsWith("learn-practice.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

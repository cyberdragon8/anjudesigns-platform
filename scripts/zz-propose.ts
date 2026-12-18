import { randomUUID } from "node:crypto";
import { appendFileSync } from "node:fs";
import { config } from "dotenv";
config({ path: ".env.local" });
async function main() {
  const log = process.argv[2];
  const say = (m: string) => appendFileSync(log, m + "\n");
  const { db } = await import("../lib/db");
  const { rooms, roomSchemes, studios, users } = await import("../lib/db/schema");
  const { and, eq } = await import("drizzle-orm");
  const { planBatch, buildScheme } = await import("../lib/schemes/propose");
  const { renderScheme } = await import("../lib/schemes/render");
  const { getScheme } = await import("../lib/schemes/queries");
  const projectId = "a358a19a-c26c-4ef7-b1a9-ca2ae6ea903e";
  const [studio] = await db.select().from(studios).where(eq(studios.slug, "studio-anju"));
  const [room] = await db.select().from(rooms).where(and(eq(rooms.projectId, projectId), eq(rooms.name, "Master Bedroom")));
  const [mark] = await db.select().from(users).where(eq(users.email, "mark@strikecyber.au"));
  const batchId = randomUUID();
  await db.insert(roomSchemes).values([0, 1, 2].map((position) => ({ studioId: studio.id, projectId, roomId: room.id, batchId, position, createdBy: mark.id })));
  const t0 = Date.now();
  const { schemeIds, needs } = await planBatch(studio.id, batchId);
  say("needs: " + needs.map((n) => `${n.quantity}x ${n.name} [${n.productType}]`).join("; ") + ` (${Math.round((Date.now() - t0) / 1000)}s)`);
  await Promise.all(schemeIds.map((id) => buildScheme(studio.id, id, needs, null)));
  say(`built (${Math.round((Date.now() - t0) / 1000)}s)`);
  for (const id of schemeIds) {
    const s = (await getScheme(studio.id, projectId, id))!;
    say(`\n== ${s.name} [${s.status}] ${s.description}\n   total ${s.totals.sellCents / 100} margin ${s.totals.marginExGstCents / 100} vs budget ${room.budgetCents! / 100}`);
    for (const p of s.pieces) say(`   ${p.quantity}x ${p.name}: ${p.product ? `${p.product.name} (${p.product.supplierName}) $${p.product.figures.sellCents! / 100}` : "EMPTY"} | ${p.reason}`);
  }
  await Promise.all(schemeIds.map((id) => renderScheme(studio.id, id)));
  say(`rendered (${Math.round((Date.now() - t0) / 1000)}s)`);
  say("schemes page: /projects/" + projectId + "/rooms/" + room.id + "/schemes");
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });

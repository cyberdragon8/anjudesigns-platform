import { config } from "dotenv";
config({ path: ".env.local" });
async function main() {
  const max = Number(process.argv[2] ?? 200);
  const { db } = await import("../lib/db");
  const { studios, suppliers } = await import("../lib/db/schema");
  const { eq } = await import("drizzle-orm");
  const { describeMissingLooks } = await import("../lib/catalogue/looks");
  const [studio] = await db.select().from(studios).where(eq(studios.slug, "studio-anju"));
  const sups = await db.select().from(suppliers).where(eq(suppliers.studioId, studio.id));
  const per = Math.ceil(max / sups.length);
  let total = 0; const t0 = Date.now();
  for (const s of sups) {
    let n = 0;
    while (n < per) { const d = await describeMissingLooks(studio.id, s.id, Math.min(40, per - n)); n += d; if (d === 0) break; }
    total += n; console.log(s.name, n);
  }
  console.log("described", total, "in", Math.round((Date.now() - t0) / 1000), "s");
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });

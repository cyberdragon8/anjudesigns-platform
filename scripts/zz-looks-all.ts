import { appendFileSync } from "node:fs";
import { config } from "dotenv";
config({ path: ".env.local" });
async function main() {
  const log = process.argv[2];
  const say = (m: string) => appendFileSync(log, `${new Date().toISOString().slice(11, 19)} ${m}\n`);
  const { db } = await import("../lib/db");
  const { studios, suppliers } = await import("../lib/db/schema");
  const { eq } = await import("drizzle-orm");
  const { describeMissingLooks } = await import("../lib/catalogue/looks");
  const [studio] = await db.select().from(studios).where(eq(studios.slug, "studio-anju"));
  const queue = await db.select().from(suppliers).where(eq(suppliers.studioId, studio.id));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      let n = 0, idle = 0;
      while (idle < 2) { const d = await describeMissingLooks(studio.id, s.id, 40); n += d; idle = d === 0 ? idle + 1 : 0; if (n % 400 < 40 && d) say(`${s.name}: ${n}`); }
      say(`DONE ${s.name}: ${n}`);
    }
  }));
  say("ALL FINISHED");
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });

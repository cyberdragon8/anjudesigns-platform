import { db } from "@/lib/db";
import { memberships, studios, users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
async function main() {
const rows = await db.select({ studio: studios.name, email: users.email, role: memberships.role }).from(memberships).innerJoin(users, eq(users.id, memberships.userId)).innerJoin(studios, eq(studios.id, memberships.studioId));
for (const r of rows.filter((r) => r.role !== "client")) console.log(r.studio, "|", r.email, "|", r.role);
process.exit(0);
}
main();

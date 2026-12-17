import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { renders, roomSchemes } from "@/lib/db/schema";
import { generateRender } from "@/lib/renders/generate";

// Makes a render of a scheme from its pieces' supplier photos, so schemes can be compared by eye.
// Run inside the propose and re-pick jobs. A scheme that failed or has no products is not rendered.
export async function renderScheme(studioId: string, schemeId: string) {
  const [scheme] = await db.select().from(roomSchemes).where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.id, schemeId))).limit(1);
  if (!scheme || scheme.status === "failed" || scheme.status === "proposing") return;
  const [row] = await db
    .insert(renders)
    .values({ studioId, projectId: scheme.projectId, roomId: scheme.roomId, schemeId, baseKind: "none", notes: null, createdBy: scheme.createdBy })
    .returning({ id: renders.id });
  await generateRender(studioId, row.id);
}

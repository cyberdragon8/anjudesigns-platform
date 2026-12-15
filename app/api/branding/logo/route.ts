import { randomUUID } from "node:crypto";
import { del, put } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { studioBranding } from "@/lib/db/schema";
import { sniffImage } from "@/lib/inspiration/image-type";

const MAX_BYTES = 2 * 1024 * 1024;
const error = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

// Replaces one of the studio's logos. Only studio admins may, and the file's contents decide whether it is accepted.
export async function POST(request: Request) {
  const ctx = await getContext();
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_branding")) return error("Not allowed", 403);
  const data = await request.formData().catch(() => null);
  const file = data?.get("file");
  const which = data?.get("which") === "dark" ? "dark" : "light";
  if (!(file instanceof File)) return error("Choose a file to upload");
  if (file.size === 0 || file.size > MAX_BYTES) return error("The logo must be under 2 MB");
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffImage(bytes);
  // Vector files are refused because they can carry scripts.
  if (!type || type.contentType === "image/gif") return error("Upload a PNG, JPG or WebP");

  const pathname = `studios/${ctx.studio.id}/branding/${which}-${randomUUID()}.${type.extension}`;
  await put(pathname, bytes, { access: "private", contentType: type.contentType, addRandomSuffix: false });
  const [before] = await db.select().from(studioBranding).where(eq(studioBranding.studioId, ctx.studio.id)).limit(1);
  // The address changes with each upload so browsers and emails never show a stale logo.
  const url = `/api/branding/${ctx.studio.id}/${which}?v=${pathname.slice(-12, -4)}`;
  const values = which === "dark" ? { logoOnDarkUrl: url, logoOnDarkPath: pathname } : { logoUrl: url, logoPath: pathname };
  await db.insert(studioBranding).values({ studioId: ctx.studio.id, ...values }).onConflictDoUpdate({ target: studioBranding.studioId, set: { ...values, updatedAt: new Date() } });
  const old = which === "dark" ? before?.logoOnDarkPath : before?.logoPath;
  if (old) await del(old).catch(() => undefined);
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "branding.logo_replaced", targetType: "studio", targetId: ctx.studio.id, meta: { which } });
  return NextResponse.json({ ok: true, url });
}

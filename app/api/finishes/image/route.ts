import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { finishImagePrefix, MAX_FINISH_IMAGE_BYTES } from "@/lib/finishes/validation";
import { sniffImage } from "@/lib/inspiration/image-type";

const error = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

// Stores a picture for a finish in the private store and returns where it was put. The finish form saves that
// path with the finish. The file's contents decide whether it is accepted, not its name or stated type.
export async function POST(request: Request) {
  const ctx = await getContext();
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "suppliers.manage")) return error("Not allowed", 403);
  const data = await request.formData().catch(() => null);
  const file = data?.get("file");
  if (!(file instanceof File)) return error("Choose a picture to upload");
  if (file.size === 0 || file.size > MAX_FINISH_IMAGE_BYTES) return error("The picture must be under 8 MB");
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type || type.contentType === "image/gif") return error("Upload a JPG, PNG or WebP picture");
  const pathname = `${finishImagePrefix(ctx.studio.id)}${randomUUID()}.${type.extension}`;
  await put(pathname, bytes, { access: "private", contentType: type.contentType, addRandomSuffix: false });
  return NextResponse.json({ ok: true, pathname, contentType: type.contentType });
}

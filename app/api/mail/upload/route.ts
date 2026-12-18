import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { attachmentTypes, MAX_OUTBOUND_FILE_BYTES } from "@/lib/mail/attachments";

// Issues a short lived upload token so the browser can send a file for an email straight to the private store.
// Only studio admins and designers get one, and only for a path inside their own studio's mail folder.
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname) => {
        const ctx = await getContext();
        if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage")) throw new Error("Not allowed");
        if (!pathname.startsWith(`studios/${ctx.studio.id}/mail/uploads/${ctx.user.id}/`) || pathname.includes("..")) throw new Error("Invalid path");
        return { allowedContentTypes: Object.keys(attachmentTypes), maximumSizeInBytes: MAX_OUTBOUND_FILE_BYTES, addRandomSuffix: true };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}

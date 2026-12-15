import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { appOrigin } from "@/lib/presentations/notify";
import { xeroConfigured, xeroMocked } from "@/lib/xero/config";
import { authorizeUrl, newState, STATE_COOKIE } from "@/lib/xero/oauth";

// Starts connecting the studio to Xero. Only a studio admin can.
export async function GET() {
  const ctx = await getContext();
  const origin = await appOrigin();
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_accounting")) return NextResponse.redirect(`${origin}/sign-in`);
  if (!xeroConfigured()) return NextResponse.redirect(`${origin}/settings/accounting?xero=not-set-up`);

  const { state, cookie } = newState(ctx.studio.id, ctx.user.id);
  (await cookies()).set(STATE_COOKIE, cookie, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/xero", maxAge: 600 });
  const redirectUri = `${origin}/api/xero/callback`;
  // The pretend Xero has no sign in page, so it comes straight back as if the person had approved.
  return NextResponse.redirect(xeroMocked() ? `${redirectUri}?${new URLSearchParams({ code: "mock-code", state })}` : authorizeUrl(redirectUri, state));
}

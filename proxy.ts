import { NextResponse, type NextRequest } from "next/server";

const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "studioanju.com.au";
const appPaths = ["/present", "/sign", "/dashboard", "/inbox", "/leads", "/proposals", "/projects", "/clients", "/catalogue", "/suppliers", "/finishes", "/finance", "/reports", "/portal", "/messages", "/settings", "/help", "/sign-in", "/mail", "/time", "/calendar", "/arriving", "/supplier-payments"];
const protectedPaths = ["/dashboard", "/inbox", "/leads", "/proposals", "/projects", "/clients", "/catalogue", "/suppliers", "/finishes", "/finance", "/reports", "/portal", "/messages", "/settings", "/help", "/mail", "/time", "/calendar", "/arriving", "/supplier-payments"];
const sessionCookies = ["better-auth.session_token", "__Secure-better-auth.session_token"];

const under = (paths: string[], pathname: string) => paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));

// www serves the marketing site, app serves the product. Other hosts (local, previews) serve everything.
export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").toLowerCase();
  const { pathname, search } = request.nextUrl;

  if (host === `app.${rootDomain}` && pathname === "/") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  if ((host === rootDomain || host === `www.${rootDomain}`) && under(appPaths, pathname)) {
    return NextResponse.redirect(`https://app.${rootDomain}${pathname}${search}`);
  }
  // A quick check that a session cookie exists. The real session check happens on the server for every page and action.
  if (under(protectedPaths, pathname) && !sessionCookies.some((name) => request.cookies.has(name))) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|brand|favicon.ico|.well-known/workflow/).*)"],
};

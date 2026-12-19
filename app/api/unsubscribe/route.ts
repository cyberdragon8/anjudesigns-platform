import { applyUnsubscribe } from "@/lib/email/unsubscribe";

// Where unsubscribe requests are posted. Two things post here:
// - a mail program's own Unsubscribe button, using the List-Unsubscribe headers on every optional email. It sends
//   "List-Unsubscribe=One-Click" and expects a plain answer (RFC 8058). That is applied at once.
// - the buttons on the public unsubscribe page, which work without scripts and come back to the page.
// Opening this address with GET changes nothing, because mail scanners open links: it goes to the page instead.

const pagePath = (token: string, done?: string) => `/unsubscribe/${encodeURIComponent(token)}${done ? `?done=${done}` : ""}`;

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  return new Response(null, { status: 303, headers: { Location: pagePath(token) } });
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const form = await request.formData().catch(() => null);
  const field = (name: string) => {
    const value = form?.get(name);
    return typeof value === "string" ? value : null;
  };
  const token = url.searchParams.get("token") ?? field("token");
  const scope = field("scope");

  if (scope === "kind" || scope === "all" || scope === "resubscribe") {
    const view = await applyUnsubscribe(token, scope, "unsubscribe_link");
    return new Response(null, { status: 303, headers: { Location: pagePath(token ?? "", view.state === "ready" ? (scope === "resubscribe" ? "on" : "off") : undefined) } });
  }

  const view = await applyUnsubscribe(token, "kind", "one_click");
  if (view.state !== "ready") return new Response("This unsubscribe link does not work.", { status: view.state === "expired" ? 410 : 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response("You have been unsubscribed.", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

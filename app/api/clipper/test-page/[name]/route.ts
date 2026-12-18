import { testPagesOn } from "@/lib/clipper/fetch-page";
import { oakTablePage, pixelPng, plainPage, previewOnlyPage, tinyPdf } from "@/lib/clipper/test-pages";

// Pretend supplier pages for the browser tests. Switched on only by CLIPPER_TEST_PAGES=1 outside production.
// Everywhere else this route does not exist.

// The browser tests change the price to check Refresh From the Supplier Page.
const state = globalThis as unknown as { clipperTestPage?: { price: string; inStock: boolean } };
const current = () => (state.clipperTestPage ??= { price: "2450.00", inStock: true });

const html = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  if (!testPagesOn()) return new Response("Not found", { status: 404 });
  const { name } = await params;
  const origin = new URL(request.url).origin;
  if (name === "oak-table") return html(oakTablePage({ origin, ...current() }));
  if (name === "preview-only") return html(previewOnlyPage({ origin }));
  if (name === "plain") return html(plainPage());
  if (name === "refused") return html("<title>Access Denied</title>", 403);
  if (/^picture-\d\.png$/.test(name)) return new Response(new Uint8Array(pixelPng), { headers: { "Content-Type": "image/png" } });
  if (name.endsWith(".pdf")) return new Response(new Uint8Array(tinyPdf), { headers: { "Content-Type": "application/pdf" } });
  return new Response("Not found", { status: 404 });
}

export async function PUT(request: Request) {
  if (!testPagesOn()) return new Response("Not found", { status: 404 });
  const body = (await request.json().catch(() => null)) as { price?: unknown; inStock?: unknown } | null;
  const now = current();
  if (typeof body?.price === "string" && /^\d+\.\d{2}$/.test(body.price)) now.price = body.price;
  if (typeof body?.inStock === "boolean") now.inStock = body.inStock;
  return Response.json(now);
}

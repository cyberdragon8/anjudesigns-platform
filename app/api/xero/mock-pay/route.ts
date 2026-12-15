import { xeroMocked } from "@/lib/xero/config";
import { mockPay } from "@/lib/xero/mock";

// Only exists for the pretend Xero used in local work and browser tests: marks one of its invoices or
// bills as paid. With real Xero this address does not exist.
export async function POST(request: Request) {
  if (!xeroMocked()) return new Response("Not found", { status: 404 });
  const { xeroInvoiceId } = (await request.json().catch(() => ({}))) as { xeroInvoiceId?: string };
  return Response.json({ ok: Boolean(xeroInvoiceId && mockPay(xeroInvoiceId)) });
}

import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { basSummary, csvAmount, csvLine, gstFromInclusive, isLive } from "@/lib/finance/figures";
import { inRange, isIsoDate } from "@/lib/finance/periods";
import { getFinanceSettings, loadStudioFinance } from "@/lib/finance/queries";

// The GST summary for a period as a spreadsheet: one row per BAS period, then every invoice and bill counted.
// A guide for the studio's accountant. Studio finance never reaches clients.
export async function GET(request: Request) {
  const ctx = await getContext();
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs")) return new Response("Not found", { status: 404 });
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) return new Response("Choose a valid period", { status: 400 });

  const [settings, data] = await Promise.all([getFinanceSettings(ctx.studio.id), loadStudioFinance(ctx.studio.id)]);
  const range = { from, to };
  const gst = settings.gstRegistered;
  const bas = basSummary({ invoices: data.invoices, bills: data.bills, range, basPeriod: settings.basPeriod, gstRegistered: gst });
  const projectName = new Map(data.projects.map((p) => [p.id, p.name]));

  const lines = [
    csvLine([`GST summary for ${ctx.studio.name}, ${from} to ${to}. A guide only, by invoice and bill date, with GST as one eleventh of each total. Confirm with your accountant or Xero before lodging.`]),
    "",
    csvLine(["Period", "From", "To", "G1 Total Sales", "1A GST on Sales", "Purchases", "1B GST on Purchases", "Net GST"]),
    ...bas.rows.map((r) => csvLine([r.label, r.from, r.to, csvAmount(r.g1Cents), csvAmount(r.gstOnSalesCents), csvAmount(r.purchasesCents), csvAmount(r.gstOnPurchasesCents), csvAmount(r.netGstCents)])),
    csvLine(["Total", from, to, csvAmount(bas.totals.g1Cents), csvAmount(bas.totals.gstOnSalesCents), csvAmount(bas.totals.purchasesCents), csvAmount(bas.totals.gstOnPurchasesCents), csvAmount(bas.totals.netGstCents)]),
    "",
    csvLine(["Type", "Date", "Number", "Contact", "Project", "Total Including GST", "GST", "Total Before GST"]),
    ...data.invoices
      .filter((d) => isLive(d) && inRange(d.issueDate, range))
      .sort((a, b) => a.issueDate.localeCompare(b.issueDate))
      .map((d) => {
        const split = gstFromInclusive(d.totalCents, gst);
        return csvLine(["Client invoice", d.issueDate, d.xeroNumber ?? d.title, d.clientName, projectName.get(d.projectId) ?? "", csvAmount(split.incGst), csvAmount(split.gst), csvAmount(split.exGst)]);
      }),
    ...data.bills
      .filter((d) => isLive(d) && inRange(d.issueDate, range))
      .sort((a, b) => a.issueDate.localeCompare(b.issueDate))
      .map((d) => {
        const split = gstFromInclusive(d.totalCents, gst);
        return csvLine(["Supplier bill", d.issueDate, d.supplierReference, d.supplierName, projectName.get(d.projectId) ?? "", csvAmount(split.incGst), csvAmount(split.gst), csvAmount(split.exGst)]);
      }),
  ];

  return new Response(`${lines.join("\r\n")}\r\n`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="gst-${from}-to-${to}.csv"`, "Cache-Control": "private, no-store" },
  });
}

import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { listSuppliers } from "@/lib/catalogue/queries";
import { formatPercent } from "@/lib/pricing/money";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Suppliers" };

export default async function SuppliersPage() {
  const ctx = await requirePermission("suppliers.manage");
  const rows = await listSuppliers(ctx.studio.id);
  return (
    <>
      <PageHeader title="Suppliers" intro="Your trade suppliers, their discount terms and where their products come from." route="/suppliers">
        <Link href="/suppliers/new" className="bg-primary px-4 py-2 text-primary-foreground">
          Add Supplier
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <div className="rise border border-border bg-card p-8">
          <h2 className="text-2xl">Add Your First Supplier</h2>
          <p className="mt-2 max-w-xl text-muted-foreground">Record their trade discount, then bring in their products from their website or a price list.</p>
          <Link href="/suppliers/new" className="mt-6 inline-block bg-primary px-5 py-2.5 text-primary-foreground">
            Add Supplier
          </Link>
        </div>
      ) : (
        <div className="rise overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="border-b border-foreground text-sm">
                <th scope="col" className="py-2 pr-4 font-semibold">Supplier</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Trade Discount</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Lead Time</th>
                <th scope="col" className="py-2 pr-4 text-right font-semibold">Products</th>
                <th scope="col" className="py-2 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ supplier, productCount }) => (
                <tr key={supplier.id}>
                  <td className="py-3.5 pr-4">
                    <Link href={`/suppliers/${supplier.id}`} className="font-medium underline-offset-4 hover:underline">
                      {supplier.name}
                    </Link>
                  </td>
                  <td className="py-3.5 pr-4">{formatPercent(supplier.defaultDiscountBps)} off retail</td>
                  <td className="py-3.5 pr-4 text-muted-foreground">{supplier.leadTimeDays == null ? "Not set" : supplier.leadTimeDays === 1 ? "1 day" : `${supplier.leadTimeDays} days`}</td>
                  <td className="py-3.5 pr-4 text-right">
                    <Link href={`/catalogue?supplier=${supplier.id}`} className="underline-offset-4 hover:underline">
                      {productCount.toLocaleString("en-AU")}
                    </Link>
                  </td>
                  <td className="py-3.5 text-right text-muted-foreground">{supplier.active ? "In use" : "Not in use"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

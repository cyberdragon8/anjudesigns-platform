import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { listSuppliers } from "@/lib/catalogue/queries";
import { formatPercent } from "@/lib/pricing/money";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Suppliers" };

const primaryLink = "inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85";

export default async function SuppliersPage() {
  const ctx = await requirePermission("suppliers.manage");
  const rows = await listSuppliers(ctx.studio.id);
  return (
    <>
      <PageHeader title="Suppliers" intro="Your trade suppliers, their discount terms and where their products come from." route="/suppliers">
        <Link href="/suppliers/new" className={primaryLink}>
          <Plus aria-hidden className="size-4" />
          Add Supplier
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <Panel
          className="rise"
          title="Add Your First Supplier"
          description="Record their trade discount, then bring in their products from their website or a price list."
        >
          <Link href="/suppliers/new" className={primaryLink}>
            Add Supplier
          </Link>
        </Panel>
      ) : (
        <Panel flush className="rise overflow-hidden" bodyClassName="border-t-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-[15px]">
              <thead>
                <tr>
                  <th scope="col">Supplier</th>
                  <th scope="col">Trade Discount</th>
                  <th scope="col">Lead Time</th>
                  <th scope="col">Products</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ supplier, productCount }) => (
                  <tr key={supplier.id}>
                    <td>
                      <Link href={`/suppliers/${supplier.id}`} className="font-heading text-xl leading-tight underline-offset-4 hover:underline">
                        {supplier.name}
                      </Link>
                    </td>
                    <td>{formatPercent(supplier.defaultDiscountBps)} off retail</td>
                    <td className="text-muted-foreground">{supplier.leadTimeDays == null ? "Not set" : supplier.leadTimeDays === 1 ? "1 day" : `${supplier.leadTimeDays} days`}</td>
                    <td>
                      <Link href={`/catalogue?supplier=${supplier.id}`} className="underline decoration-foreground/25 underline-offset-4 transition-colors hover:decoration-foreground">
                        {productCount.toLocaleString("en-AU")}
                      </Link>
                    </td>
                    <td>
                      <Pill tone={supplier.active ? "good" : "neutral"}>{supplier.active ? "In use" : "Not in use"}</Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}

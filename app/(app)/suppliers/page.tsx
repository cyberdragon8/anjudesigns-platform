import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill, stackBody, stackCaption, stackCell, stackHead, stackRow, stackTable } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { listSuppliers } from "@/lib/catalogue/queries";
import { formatPercent } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";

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
            {/* On a phone each supplier becomes a stacked card, with the column names shown as small captions. */}
            <table className={cn("w-full min-w-[40rem] text-left text-[15px]", stackTable)}>
              <thead className={stackHead}>
                <tr>
                  <th scope="col">Supplier</th>
                  <th scope="col">Trade Discount</th>
                  <th scope="col">Lead Time</th>
                  <th scope="col">Products</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody className={stackBody}>
                {rows.map(({ supplier, productCount }) => (
                  <tr key={supplier.id} className={cn(stackRow, "max-sm:grid-cols-3")}>
                    <td className={cn(stackCell, "max-sm:col-span-2")}>
                      <Link href={`/suppliers/${supplier.id}`} className="font-heading text-xl leading-tight underline-offset-4 hover:underline max-sm:inline-flex max-sm:min-h-11 max-sm:items-center">
                        {supplier.name}
                      </Link>
                    </td>
                    <td data-label="Trade Discount" className={cn(stackCaption, "max-sm:row-start-2")}>{formatPercent(supplier.defaultDiscountBps)} off retail</td>
                    <td data-label="Lead Time" className={cn(stackCaption, "text-muted-foreground max-sm:row-start-2")}>{supplier.leadTimeDays == null ? "Not set" : supplier.leadTimeDays === 1 ? "1 day" : `${supplier.leadTimeDays} days`}</td>
                    <td data-label="Products" className={cn(stackCaption, "max-sm:row-start-2")}>
                      <Link href={`/catalogue?supplier=${supplier.id}`} className="underline decoration-foreground/25 underline-offset-4 transition-colors hover:decoration-foreground">
                        {productCount.toLocaleString("en-AU")}
                      </Link>
                    </td>
                    <td className={cn(stackCell, "max-sm:col-start-3 max-sm:row-start-1 max-sm:self-center max-sm:justify-self-end")}>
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

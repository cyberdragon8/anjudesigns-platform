import type { Metadata } from "next";
import Link from "next/link";
import { ProductForm } from "@/components/catalogue/product-form";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { listSuppliers } from "@/lib/catalogue/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Add Product" };

export default async function NewProductPage({ searchParams }: { searchParams: Promise<{ supplier?: string }> }) {
  const ctx = await requirePermission("suppliers.manage");
  const suppliers = (await listSuppliers(ctx.studio.id)).map((s) => ({ id: s.supplier.id, name: s.supplier.name }));
  const requested = (await searchParams).supplier;
  return (
    <>
      <PageHeader title="Add Product" intro="Add a single product by hand. For many products, import a price list instead." route="/catalogue/new" />
      <Panel className="rise max-w-4xl">
        {suppliers.length ? (
          <ProductForm
            productId={null}
            suppliers={suppliers}
            initial={{ supplierId: suppliers.find((s) => s.id === requested)?.id ?? "", name: "", brand: "", category: "", description: "", url: "", imageUrl: "", widthMm: "", depthMm: "", heightMm: "", materials: "", colour: "", sku: "", retail: "", trade: "" }}
          />
        ) : (
          <p>
            Add a supplier first.{" "}
            <Link href="/suppliers/new" className="underline underline-offset-4">
              Add Supplier
            </Link>
          </p>
        )}
      </Panel>
    </>
  );
}

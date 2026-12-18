import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CatalogueFilters } from "@/components/catalogue/filters";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { productTypeName, PRODUCT_TYPES } from "@/lib/catalogue/product-types";
import { allRules, listProductTypes, listProducts, listSuppliers } from "@/lib/catalogue/queries";
import { productImageSrc } from "@/lib/catalogue/upsert";
import { formatMoney, formatPercent } from "@/lib/pricing/money";
import { marginAtRetail, tradeCost } from "@/lib/pricing/trade";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Catalogue" };

type Search = { q?: string; supplier?: string; type?: string; status?: string; page?: string };

export default async function CataloguePage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requirePermission("suppliers.manage");
  const search = await searchParams;
  const supplierId = z.uuid().safeParse(search.supplier).success ? search.supplier : undefined;
  const [suppliers, categories, rules, result] = await Promise.all([
    listSuppliers(ctx.studio.id),
    listProductTypes(ctx.studio.id),
    allRules(ctx.studio.id),
    listProducts(ctx.studio.id, { q: search.q?.slice(0, 100), supplierId, productType: search.type?.slice(0, 40), status: search.status === "discontinued" ? "discontinued" : "current", page: Number(search.page) || 1 }),
  ]);
  const pageLink = (page: number) => {
    const params = new URLSearchParams(Object.entries(search).filter(([, v]) => v) as [string, string][]);
    params.set("page", String(page));
    return `/catalogue?${params.toString()}`;
  };

  return (
    <>
      <PageHeader title="Catalogue" intro="Every product from your suppliers, with what it costs you and what you keep." route="/catalogue">
        <Link href="/catalogue/import" className="underline underline-offset-4">
          Import a Price List
        </Link>
        <Link href="/catalogue/new" className="bg-primary px-4 py-2 text-primary-foreground">
          Add Product
        </Link>
      </PageHeader>

      {suppliers.length === 0 ? (
        <div className="rise border border-border bg-card p-8">
          <h2 className="text-2xl">Add a Supplier First</h2>
          <p className="mt-2 max-w-xl text-muted-foreground">Products belong to a supplier, so their trade discount can be applied.</p>
          <Link href="/suppliers/new" className="mt-6 inline-block bg-primary px-5 py-2.5 text-primary-foreground">
            Add Supplier
          </Link>
        </div>
      ) : (
        <>
          <CatalogueFilters suppliers={suppliers.map((s) => ({ id: s.supplier.id, name: s.supplier.name }))} types={PRODUCT_TYPES.filter((t) => categories.includes(t.key)).map((t) => ({ key: t.key, name: t.name }))} />
          <p role="status" className="mb-4 mt-8 text-sm text-muted-foreground">
            {result.total === 1 ? "1 product" : `${result.total.toLocaleString("en-AU")} products`}
            {result.pages > 1 ? `, page ${result.page} of ${result.pages}` : ""}
          </p>
          {result.rows.length === 0 ? (
            <p>No products match. Change the filters, or bring products in from a supplier&apos;s page.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
              {result.rows.map((p) => {
                const cost = tradeCost({ retailCents: p.minRetailCents, tradeCents: p.minTradeCents, brand: p.brand, category: p.category, supplierDiscountBps: p.supplierDiscountBps, rules: rules.filter((r) => r.supplierId === p.supplierId) });
                const margin = marginAtRetail(p.minRetailCents, cost.costCents);
                return (
                  <li key={p.id}>
                    <Link href={`/catalogue/${p.id}`} className="group block">
                      {productImageSrc(p) ? (
                        // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
                        <img src={productImageSrc(p)!} alt="" referrerPolicy="no-referrer" loading="lazy" className="aspect-square w-full rounded-2xl bg-white object-contain p-3 shadow-[var(--shadow-soft)] transition-transform duration-500 group-hover:-translate-y-0.5" />
                      ) : (
                        <span className="flex aspect-square w-full items-center justify-center rounded-2xl bg-muted text-sm text-muted-foreground">No image</span>
                      )}
                      <span className="mt-2 block font-medium leading-snug group-hover:underline group-hover:underline-offset-4">{p.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">{[p.supplierName, p.productType ? productTypeName(p.productType) : p.category].filter(Boolean).join(", ")}</span>
                      <span className="mt-1 block text-sm">
                        {p.minRetailCents == null ? "No price yet" : `${p.variantCount > 1 && p.maxRetailCents !== p.minRetailCents ? "From " : ""}${formatMoney(p.minRetailCents)} retail`}
                      </span>
                      {cost.costCents != null && margin ? (
                        <span className="block text-sm text-muted-foreground">
                          Costs you {formatMoney(cost.costCents)}, margin {formatPercent(margin.marginBps)}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {result.pages > 1 ? (
            <nav aria-label="Pages" className="mt-10 flex items-center justify-between border-t border-border pt-6 text-sm">
              {result.page > 1 ? (
                <Link href={pageLink(result.page - 1)} className="inline-flex min-h-11 items-center underline underline-offset-4">
                  Previous Page
                </Link>
              ) : (
                <span />
              )}
              {result.page < result.pages ? (
                <Link href={pageLink(result.page + 1)} className="inline-flex min-h-11 items-center underline underline-offset-4">
                  Next Page
                </Link>
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </>
  );
}

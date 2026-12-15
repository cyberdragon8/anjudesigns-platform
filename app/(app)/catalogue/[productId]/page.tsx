import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ProductForm, VariantPriceForm } from "@/components/catalogue/product-form";
import { HelpTip } from "@/components/help-tip";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { getProduct, listRules } from "@/lib/catalogue/queries";
import { productImageSrc } from "@/lib/catalogue/upsert";
import { formatTimestamp } from "@/lib/format";
import { formatMoney, formatPercent, moneyInputValue } from "@/lib/pricing/money";
import { basisLabels, marginAtRetail, tradeCost } from "@/lib/pricing/trade";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Product" };

const sourceText = { manual: "entered by hand", csv: "from a price list", scrape: "from the supplier's website" };

export default async function ProductPage({ params }: { params: Promise<{ productId: string }> }) {
  const ctx = await requirePermission("suppliers.manage");
  const { productId } = await params;
  const found = z.uuid().safeParse(productId).success ? await getProduct(ctx.studio.id, productId) : null;
  if (!found) notFound();
  const { product, supplier, variants, history } = found;
  const rules = await listRules(ctx.studio.id, supplier.id);
  const variantName = (id: string) => variants.find((v) => v.id === id)?.name ?? "";

  return (
    <>
      <Link href="/catalogue" className="text-sm underline underline-offset-4">
        Catalogue
      </Link>
      <div className="mt-6">
        <PageHeader title={product.name} intro={[supplier.name, product.brand, product.category].filter(Boolean).join(", ")} route="/catalogue/[productId]">
          {product.url ? (
            <a href={product.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              Open on Supplier Site
            </a>
          ) : null}
        </PageHeader>
      </div>

      {product.discontinuedAt ? (
        <p role="alert" className="mb-8 border-l-2 border-destructive bg-card p-4 font-medium">
          The supplier stopped listing this product on {formatTimestamp(product.discontinuedAt)}. Check with them before using it.
        </p>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
        <div>
          {productImageSrc(product) ? (
            // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
            <img src={productImageSrc(product)!} alt={product.name} referrerPolicy="no-referrer" className="w-full bg-muted object-contain" />
          ) : (
            <div className="flex aspect-square items-center justify-center bg-muted text-sm text-muted-foreground">No image</div>
          )}
          <p className="mt-3 text-sm text-muted-foreground">
            Added {sourceText[product.source]}
            {product.lastSeenAt ? `, last checked ${formatTimestamp(product.lastSeenAt)}` : ""}. {product.imageBlobPathname ? "The picture is stored in your library." : product.imageUrl ? "The picture is shown from the supplier's site until a copy is stored." : ""}
          </p>
        </div>

        <section>
          <h2 className="flex items-center gap-2 text-2xl">
            Prices and Margin <HelpTip tip="product.cost" />
          </h2>
          <ul className="mt-4 grid gap-6">
            {variants.map((v) => {
              const cost = tradeCost({ retailCents: v.retailCents, tradeCents: v.tradeCents, brand: product.brand, category: product.category, supplierDiscountBps: supplier.defaultDiscountBps, rules });
              const margin = marginAtRetail(v.retailCents, cost.costCents);
              return (
                <li key={v.id} className="border border-border bg-card p-5">
                  <p className="font-medium">
                    {v.name}
                    {v.sku ? <span className="font-normal text-muted-foreground">, code {v.sku}</span> : null}
                    {v.available ? null : <span className="font-normal text-destructive">, out of stock</span>}
                  </p>
                  <dl className="mt-3 grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <dt className="text-muted-foreground">Retail</dt>
                      <dd className="font-heading text-2xl">{formatMoney(v.retailCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Costs You</dt>
                      <dd className="font-heading text-2xl">{formatMoney(cost.costCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Margin at Retail</dt>
                      <dd className="font-heading text-2xl">{margin ? `${formatMoney(margin.marginCents)} (${formatPercent(margin.marginBps)})` : "Not set"}</dd>
                    </div>
                  </dl>
                  <p className="mb-5 mt-2 text-sm text-muted-foreground">
                    Cost based on: {basisLabels[cost.basis]}
                    {cost.discountBps ? `, ${formatPercent(cost.discountBps)} off retail` : ""}. Prices include GST.
                  </p>
                  <VariantPriceForm productId={product.id} variantId={v.id} label={v.name} initial={{ retail: moneyInputValue(v.retailCents), trade: moneyInputValue(v.tradeCents) }} />
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className="mt-16 border-t border-border pt-12">
        <h2 className="mb-6 text-2xl">Details</h2>
        <ProductForm
          productId={product.id}
          suppliers={[{ id: supplier.id, name: supplier.name }]}
          initial={{
            supplierId: supplier.id,
            name: product.name,
            brand: product.brand ?? "",
            category: product.category ?? "",
            description: product.description ?? "",
            url: product.url ?? "",
            imageUrl: product.imageUrl ?? "",
            widthMm: product.widthMm == null ? "" : String(product.widthMm),
            depthMm: product.depthMm == null ? "" : String(product.depthMm),
            heightMm: product.heightMm == null ? "" : String(product.heightMm),
            materials: product.materials ?? "",
            colour: product.colour ?? "",
            sku: "",
            retail: "",
            trade: "",
          }}
        />
      </section>

      {history.length ? (
        <section className="mt-16 border-t border-border pt-12">
          <h2 className="mb-4 text-2xl">Price History</h2>
          <div className="max-w-3xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-foreground">
                  <th scope="col" className="py-2 pr-4 font-semibold">Date</th>
                  <th scope="col" className="py-2 pr-4 font-semibold">Option</th>
                  <th scope="col" className="py-2 pr-4 text-right font-semibold">Retail</th>
                  <th scope="col" className="py-2 pr-4 text-right font-semibold">Trade Price</th>
                  <th scope="col" className="py-2 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-4">{formatTimestamp(h.capturedAt)}</td>
                    <td className="py-2 pr-4">{variantName(h.variantId)}</td>
                    <td className="py-2 pr-4 text-right">{formatMoney(h.retailCents)}</td>
                    <td className="py-2 pr-4 text-right">{h.tradeCents == null ? "By discount" : formatMoney(h.tradeCents)}</td>
                    <td className="py-2 text-muted-foreground">{sourceText[h.source]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}

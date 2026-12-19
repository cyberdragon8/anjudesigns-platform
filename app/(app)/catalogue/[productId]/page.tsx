import { ArrowUpRight } from "lucide-react";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ProductForm, VariantPriceForm } from "@/components/catalogue/product-form";
import { ProductSource } from "@/components/clipper/product-source";
import { RequestSampleButton } from "@/components/finishes/sample-request-form";
import { HelpTip } from "@/components/help-tip";
import { PageHeader } from "@/components/shell/page-header";
import { CollectionPicker, FavouriteButton } from "@/components/sourcing/favourite-button";
import { Panel, stackBody, stackCaption, stackCell, stackHead, stackRow, stackTable } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { productTypeName } from "@/lib/catalogue/product-types";
import { listRules } from "@/lib/catalogue/queries";
import { moreLikeThis } from "@/lib/catalogue/search";
import { listProjectsForPicker } from "@/lib/finishes/queries";
import { collectionsOf, isFavourite, listCollections } from "@/lib/sourcing/queries";
import { productImageSrc } from "@/lib/catalogue/upsert";
import { findProduct, recordTitle } from "@/lib/metadata/records";
import { formatTimestamp } from "@/lib/format";
import { formatMoney, formatPercent, moneyInputValue } from "@/lib/pricing/money";
import { basisLabels, marginAtRetail, tradeCost } from "@/lib/pricing/trade";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ productId: string }> }): Promise<Metadata> {
  return recordTitle("suppliers.manage", (await params).productId, findProduct, (found) => found.product.name, "Product");
}

const sourceText = { manual: "entered by hand", csv: "from a price list", scrape: "from the supplier's website" };

export default async function ProductPage({ params }: { params: Promise<{ productId: string }> }) {
  const ctx = await requirePermission("suppliers.manage");
  const { productId } = await params;
  const found = z.uuid().safeParse(productId).success ? await findProduct(ctx.studio.id, productId) : null;
  if (!found) notFound();
  const { product, supplier, variants, history } = found;
  const [rules, similar, projects, starred, collections, memberOf] = await Promise.all([
    listRules(ctx.studio.id, supplier.id),
    moreLikeThis(ctx.studio.id, product.id, 8),
    listProjectsForPicker(ctx.studio.id),
    isFavourite(ctx.studio.id, product.id),
    listCollections(ctx.studio.id),
    collectionsOf(ctx.studio.id, product.id),
  ]);
  const variantName = (id: string) => variants.find((v) => v.id === id)?.name ?? "";

  return (
    <>
      <Breadcrumbs items={[{ label: "Catalogue", href: "/catalogue" }, { label: product.name }]} />
      <div>
        <PageHeader title={product.name} intro={[supplier.name, product.brand, product.category].filter(Boolean).join(", ")} route="/catalogue/[productId]">
          <FavouriteButton productId={product.id} name={product.name} on={starred} variant="button" />
          <Link href={`/catalogue/similar?product=${product.id}`} className="inline-flex h-10 items-center rounded-full border border-input bg-card px-5 font-medium transition-colors hover:bg-muted pointer-coarse:h-11">
            Find Similar
          </Link>
          <RequestSampleButton source={{ productId: product.id }} description="Fabric or finish sample" title={product.name} projects={projects} />
          {product.url ? (
            <a href={product.url} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-input bg-card px-5 font-medium transition-colors hover:bg-muted">
              Open on Supplier Site
              <ArrowUpRight aria-hidden className="size-4" />
            </a>
          ) : null}
        </PageHeader>
      </div>

      {collections.length ? (
        <div className="rise -mt-6 mb-8">
          <CollectionPicker productId={product.id} collections={collections.map((c) => ({ id: c.id, name: c.name }))} memberOf={[...memberOf]} />
        </div>
      ) : null}

      {product.discontinuedAt ? (
        <p role="alert" className="rise mb-8 rounded-2xl bg-destructive/10 px-6 py-4 font-medium text-destructive">
          The supplier stopped listing this product on {formatTimestamp(product.discontinuedAt)}. Check with them before using it.
        </p>
      ) : null}

      <div className="grid items-start gap-6 sm:gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <figure className="rise lg:sticky lg:top-8">
          {productImageSrc(product) ? (
            // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
            <img src={productImageSrc(product)!} alt={product.name} referrerPolicy="no-referrer" className="aspect-square w-full rounded-[1.75rem] bg-white object-contain p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-10" />
          ) : (
            <div className="flex aspect-square items-center justify-center rounded-[1.75rem] bg-[linear-gradient(135deg,#ebe7df,#d9d2c5)] text-sm text-muted-foreground">No image</div>
          )}
          <figcaption className="mt-4 px-1 text-sm leading-relaxed text-muted-foreground">
            Added {sourceText[product.source]}
            {product.lastSeenAt ? `, last checked ${formatTimestamp(product.lastSeenAt)}` : ""}. {product.imageBlobPathname ? "The picture is stored in your library." : product.imageUrl ? "The picture is shown from the supplier's site until a copy is stored." : ""}
          </figcaption>
        </figure>

        <Panel
          className="rise"
          title={
            <span className="flex items-center gap-2">
              Prices and Margin <HelpTip tip="product.cost" />
            </span>
          }
        >
          <ul className="grid gap-5">
            {variants.map((v) => {
              const cost = tradeCost({ retailCents: v.retailCents, tradeCents: v.tradeCents, brand: product.brand, category: product.category, supplierDiscountBps: supplier.defaultDiscountBps, rules });
              const margin = marginAtRetail(v.retailCents, cost.costCents);
              return (
                <li key={v.id} className="@container rounded-xl bg-background/60 p-5 ring-1 ring-foreground/[0.06]">
                  <p className="font-medium">
                    {v.name}
                    {v.sku ? <span className="font-normal text-muted-foreground">, code {v.sku}</span> : null}
                    {v.available ? null : <span className="font-normal text-destructive">, out of stock</span>}
                  </p>
                  <dl className="mt-4 grid gap-4 text-sm @md:grid-cols-3">
                    <div>
                      <dt className="text-muted-foreground">Retail</dt>
                      <dd className="mt-1 font-heading text-[1.75rem] leading-none">{formatMoney(v.retailCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Costs You</dt>
                      <dd className="mt-1 font-heading text-[1.75rem] leading-none">{formatMoney(cost.costCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Margin at Retail</dt>
                      <dd className="mt-1 font-heading text-[1.75rem] leading-none text-brand">{margin ? `${formatMoney(margin.marginCents)} (${formatPercent(margin.marginBps)})` : "Not set"}</dd>
                    </div>
                  </dl>
                  <p className="mb-5 mt-3 text-sm text-muted-foreground">
                    Cost based on: {basisLabels[cost.basis]}
                    {cost.discountBps ? `, ${formatPercent(cost.discountBps)} off retail` : ""}. Prices include GST.
                  </p>
                  <div className="border-t border-border/70 pt-5">
                    <VariantPriceForm productId={product.id} variantId={v.id} label={v.name} initial={{ retail: moneyInputValue(v.retailCents), trade: moneyInputValue(v.tradeCents) }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <ProductSource studioId={ctx.studio.id} productId={product.id} productName={product.name} url={product.url} />

      <div className="mt-6 grid gap-6 sm:mt-8 sm:gap-8">
        {similar.length ? (
          <Panel
            className="rise"
            title="More Like This"
            description="The closest looks in your catalogue, matched from the product photos."
            action={
              <Link href={`/catalogue/similar?product=${product.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                See All and Filter
              </Link>
            }
          >
            <ul aria-label="More Like This" className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
              {similar.map((p) => (
                <li key={p.id}>
                  <Link href={`/catalogue/${p.id}`} className="group block">
                    {productImageSrc(p) ? (
                      // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
                      <img src={productImageSrc(p)!} alt="" referrerPolicy="no-referrer" loading="lazy" className="aspect-square w-full rounded-2xl bg-white object-contain p-3 ring-1 ring-foreground/[0.06] transition-transform duration-500 group-hover:-translate-y-0.5" />
                    ) : (
                      <span className="flex aspect-square w-full items-center justify-center rounded-2xl bg-muted text-sm text-muted-foreground">No image</span>
                    )}
                    <span className="mt-2 block text-sm font-medium leading-snug group-hover:underline group-hover:underline-offset-4">{p.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">{[p.supplierName, p.productType ? productTypeName(p.productType) : p.category].filter(Boolean).join(", ")}</span>
                    <span className="block text-sm">{p.minRetailCents == null ? "No price yet" : `${p.variantCount > 1 && p.maxRetailCents !== p.minRetailCents ? "From " : ""}${formatMoney(p.minRetailCents)}`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}

        <Panel className="rise" title="Details">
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
        </Panel>

        {history.length ? (
          <Panel className="rise overflow-hidden" title="Price History" flush>
            <div className="overflow-x-auto">
              <table className={cn("w-full min-w-[36rem] text-left text-sm", stackTable)}>
                <thead className={stackHead}>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Option</th>
                    <th scope="col">Retail</th>
                    <th scope="col">Trade Price</th>
                    <th scope="col">Source</th>
                  </tr>
                </thead>
                <tbody className={stackBody}>
                  {history.map((h) => (
                    <tr key={h.id} className={cn(stackRow, "max-sm:grid-cols-3")}>
                      <td className={cn(stackCell, "font-medium max-sm:col-span-2")}>{formatTimestamp(h.capturedAt)}</td>
                      <td className={cn(stackCell, "max-sm:text-right")}>{variantName(h.variantId)}</td>
                      <td data-label="Retail" className={stackCaption}>{formatMoney(h.retailCents)}</td>
                      <td data-label="Trade Price" className={stackCaption}>{h.tradeCents == null ? "By discount" : formatMoney(h.tradeCents)}</td>
                      <td data-label="Source" className={cn(stackCaption, "text-muted-foreground")}>{sourceText[h.source]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { cookies } from "next/headers";
import { CatalogueBrowser, Pager, PendingResults, ResultsBar } from "@/components/catalogue/browser";
import { CatalogueFilters } from "@/components/catalogue/filters";
import { ProductGrid } from "@/components/catalogue/product-grid";
import { PageHeader } from "@/components/shell/page-header";
import { PhotoSearch } from "@/components/sourcing/photo-search";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { productTypeName, PRODUCT_TYPES } from "@/lib/catalogue/product-types";
import { allRules, countWithoutSizes, listProductTypes, listProducts, listSuppliers } from "@/lib/catalogue/queries";
import { smartSearch, type SmartSearchResult } from "@/lib/catalogue/search";
import { productDates } from "@/lib/catalogue/dates";
import { COST_SORTS, DEFAULT_PAGE_SIZE, describeSize, formatDimensions, hasSize, isAddedKey, isPageSize, isShape, isSortKey, parseCmField, parseView, shapeLabel, VIEW_COOKIE, type SizeLimits, type SortKey } from "@/lib/catalogue/search-query";
import { productImageSrc } from "@/lib/catalogue/upsert";
import { favouriteIds } from "@/lib/sourcing/queries";
import { formatMoney, formatPercent, parseMoney } from "@/lib/pricing/money";
import { getMarginSettings } from "@/lib/finance/margin-guard";
import { catalogueMarginTargetBps } from "@/lib/pricing/guardrail";
import { marginAtRetail, tradeCost } from "@/lib/pricing/trade";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Catalogue" };

type Search = {
  q?: string;
  supplier?: string;
  type?: string;
  status?: string;
  colour?: string;
  material?: string;
  min?: string;
  max?: string;
  shape?: string;
  wmin?: string;
  wmax?: string;
  dmin?: string;
  dmax?: string;
  hmin?: string;
  hmax?: string;
  sort?: string;
  page?: string;
  per?: string;
  added?: string;
  updated?: string;
  fav?: string;
};

// Size fields are in centimetres in the address and millimetres in the query. A range typed backwards is swapped.
const sizeRange = (lo: string | undefined, hi: string | undefined) => {
  const a = parseCmField(lo?.slice(0, 8));
  const b = parseCmField(hi?.slice(0, 8));
  return a != null && b != null && a > b ? { min: b, max: a } : { min: a, max: b };
};

export default async function CataloguePage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requirePermission("suppliers.manage");
  const [search, jar] = await Promise.all([searchParams, cookies()]);
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const showCosts = can(actor, "projects.view_costs");
  // How this person last had the catalogue set out. The address wins when it names an order or a page size.
  const remembered = parseView(jar.get(VIEW_COOKIE)?.value);
  const allowed = (value: unknown): value is SortKey => isSortKey(value) && (showCosts || !COST_SORTS.includes(value));
  const supplierId = z.uuid().safeParse(search.supplier).success ? search.supplier : undefined;
  const q = search.q?.trim().slice(0, 100) ?? "";
  const filter = {
    supplierId,
    productType: search.type?.slice(0, 40),
    status: search.status === "discontinued" ? ("discontinued" as const) : ("current" as const),
    colour: search.colour?.slice(0, 40),
    material: search.material?.slice(0, 40),
    minCents: parseMoney(search.min?.slice(0, 12)),
    maxCents: parseMoney(search.max?.slice(0, 12)),
    shape: isShape(search.shape) ? search.shape : null,
    size: { width: sizeRange(search.wmin, search.wmax), depth: sizeRange(search.dmin, search.dmax), height: sizeRange(search.hmin, search.hmax) } satisfies SizeLimits,
    favouritesOnly: search.fav === "1",
    added: isAddedKey(search.added) ? search.added : null,
    updatedRecently: search.updated === "7d",
    // With no order named: the closest matches for a search, otherwise the remembered order, or the newest products first.
    sort: allowed(search.sort) ? search.sort : q ? ("best" as const) : allowed(remembered.sort) ? remembered.sort : ("newest" as const),
    page: Math.max(1, Math.floor(Number(search.page)) || 1),
    pageSize: isPageSize(Number(search.per)) ? Number(search.per) : (remembered.per ?? DEFAULT_PAGE_SIZE),
  };
  const [suppliers, categories, rules, result, withoutSizes, marginSettings] = await Promise.all([
    listSuppliers(ctx.studio.id),
    listProductTypes(ctx.studio.id),
    allRules(ctx.studio.id),
    // A search reads price limits and product types from the words, then ranks by look and by text.
    q ? smartSearch(ctx.studio.id, { ...filter, q }) : listProducts(ctx.studio.id, filter),
    // How many products a size field leaves out for having no size on file. Only without words, where it is exact.
    !q && hasSize(filter.size) ? countWithoutSizes(ctx.studio.id, filter) : Promise.resolve(0),
    // Margins are only shown to people who see costs, so only they need the studio's margin figure.
    showCosts ? getMarginSettings(ctx.studio.id) : Promise.resolve(null),
  ]);
  // A card's margin stands out only when it falls below the studio's "warn below" figure, or 25% when none is set.
  const targetMarginBps = catalogueMarginTargetBps(marginSettings);
  const starred = await favouriteIds(ctx.studio.id, result.rows.map((p) => p.id)).catch(() => new Set<string>());
  // The same address with Favourites Only switched the other way, back on the first page.
  const favLink = (() => {
    const params = new URLSearchParams(Object.entries(search).filter(([key, v]) => v && key !== "page" && key !== "fav") as [string, string][]);
    if (!filter.favouritesOnly) params.set("fav", "1");
    const query = params.toString();
    return query ? `/catalogue?${query}` : "/catalogue";
  })();
  const typeOptions = PRODUCT_TYPES.filter((t) => categories.includes(t.key)).map((t) => ({ key: t.key, name: t.name }));
  const parsed = q ? (result as SmartSearchResult).parsed : null;
  // Shows what was read from the words, so a designer can see why the list looks the way it does.
  const priceRead =
    parsed?.minCents != null && parsed.maxCents != null
      ? `${formatMoney(parsed.minCents)} to ${formatMoney(parsed.maxCents)}`
      : parsed?.maxCents != null
        ? `up to ${formatMoney(parsed.maxCents)}`
        : parsed?.minCents != null
          ? `from ${formatMoney(parsed.minCents)}`
          : null;
  const understood = parsed
    ? [
        ...(filter.productType ? [] : parsed.types.slice(0, 3).map((t) => productTypeName(t))),
        !filter.shape && parsed.shape ? `${shapeLabel(parsed.shape).toLowerCase()} shapes` : null,
        priceRead,
        describeSize(parsed.size),
      ].filter(Boolean)
    : [];
  const sizeSet = hasSize(filter.size) || Boolean(parsed && hasSize(parsed.size));
  const sizeNote = sizeSet
    ? `Only products with sizes on file are shown.${withoutSizes ? ` ${withoutSizes === 1 ? "1 product has" : `${withoutSizes.toLocaleString("en-AU")} products have`} no size on file.` : ""}`
    : null;
  // Types the catalogue holds, offered as quick searches when nothing matches.
  const suggestions = PRODUCT_TYPES.filter((t) => categories.includes(t.key) && t.placeable).slice(0, 6);
  const now = new Date();
  const products = `${result.total === 1 ? "1 product" : `${result.total.toLocaleString("en-AU")} products`}`;
  const first = (result.page - 1) * filter.pageSize + 1;
  const pager = (place: "above" | "below") => <Pager place={place} page={result.page} pages={result.pages} per={filter.pageSize} total={result.total} />;

  return (
    <>
      <PageHeader title="Catalogue" intro="Every product from your suppliers, with what it costs you and what you keep." route="/catalogue">
        {suppliers.length ? <PhotoSearch types={typeOptions} suppliers={suppliers.map((s) => ({ id: s.supplier.id, name: s.supplier.name }))} /> : null}
        <Link href="/catalogue/import" className="underline underline-offset-4">
          Import a Price List
        </Link>
        <Link href="/catalogue/add-from-link" className="underline underline-offset-4">
          Add From a Link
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
        <CatalogueBrowser>
          <nav aria-label="Sourcing tools" className="rise mb-6 flex flex-wrap items-center gap-2 text-sm">
            <Link href={favLink} aria-current={filter.favouritesOnly ? "true" : undefined} className="inline-flex h-10 items-center rounded-full px-4 font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 aria-[current]:bg-foreground aria-[current]:text-background pointer-coarse:h-11">
              {filter.favouritesOnly ? "Showing Favourites Only" : "Favourites Only"}
            </Link>
            <Link href="/catalogue/favourites" className="inline-flex h-10 items-center rounded-full px-4 underline-offset-4 hover:underline pointer-coarse:h-11">
              Favourites and Collections
            </Link>
            <Link href="/catalogue/templates" className="inline-flex h-10 items-center rounded-full px-4 underline-offset-4 hover:underline pointer-coarse:h-11">
              Room Templates
            </Link>
            <Link href="/catalogue/alerts" className="inline-flex h-10 items-center rounded-full px-4 underline-offset-4 hover:underline pointer-coarse:h-11">
              Price and Stock Alerts
            </Link>
          </nav>
          <CatalogueFilters suppliers={suppliers.map((s) => ({ id: s.supplier.id, name: s.supplier.name }))} types={PRODUCT_TYPES.filter((t) => categories.includes(t.key)).map((t) => ({ key: t.key, name: t.name }))} sort={filter.sort} canSeeCosts={showCosts} />
          <ResultsBar
            count={`${products}${result.pages > 1 && result.rows.length ? `, showing ${first.toLocaleString("en-AU")} to ${(first + result.rows.length - 1).toLocaleString("en-AU")}` : ""}`}
            searchedFor={q || null}
            understood={understood.length ? understood.join(", ") : null}
            note={sizeNote}
          >
            {pager("above")}
          </ResultsBar>
          <PendingResults>
            {result.rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center sm:px-10">
                <h2 className="text-2xl">No Products Match</h2>
                <p className="mx-auto mt-2 max-w-lg text-muted-foreground">
                  {sizeSet ? "Try a wider size range. Only products with sizes on file can match a size." : q ? "Try fewer words, a wider price range, or remove a filter." : "Change the filters, or bring products in from a supplier's page."}
                </p>
                {suggestions.length ? (
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <span className="sr-only">Try searching for</span>
                    {suggestions.map((t) => (
                      <Link key={t.key} href={`/catalogue?q=${encodeURIComponent(t.name.toLowerCase())}`} className="inline-flex h-10 items-center rounded-full bg-muted px-4 text-sm transition-colors hover:bg-foreground hover:text-background pointer-coarse:h-11">
                        {t.name}
                      </Link>
                    ))}
                  </div>
                ) : null}
                <Link href="/catalogue" className="mt-6 inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                  Clear All Filters
                </Link>
              </div>
            ) : (
              <ProductGrid
                canAddToRoom={can(actor, "projects.manage")}
                cards={result.rows.map((p) => {
                  const cost = tradeCost({ retailCents: p.minRetailCents, tradeCents: p.minTradeCents, brand: p.brand, category: p.category, supplierDiscountBps: p.supplierDiscountBps, rules: rules.filter((r) => r.supplierId === p.supplierId) });
                  const margin = marginAtRetail(p.minRetailCents, cost.costCents);
                  const dates = productDates(p.createdAt, p.updatedAt, now);
                  return {
                    id: p.id,
                    name: p.name,
                    image: productImageSrc(p) ?? null,
                    detail: [p.supplierName, p.productType ? productTypeName(p.productType) : p.category].filter(Boolean).join(", "),
                    size: formatDimensions(p.widthMm, p.depthMm, p.heightMm),
                    price: p.minRetailCents == null ? null : `${p.variantCount > 1 && p.maxRetailCents !== p.minRetailCents ? "From " : ""}${formatMoney(p.minRetailCents)}`,
                    cost: showCosts && cost.costCents != null ? `Costs you ${formatMoney(cost.costCents)}` : null,
                    margin: showCosts && margin ? `${formatPercent(margin.marginBps)} margin` : null,
                    marginLow: Boolean(margin && margin.marginBps < targetMarginBps),
                    added: dates.added,
                    updated: dates.updated,
                    datesTitle: dates.title,
                    isNew: dates.isNew,
                    favourite: starred.has(p.id),
                  };
                })}
              />
            )}
          </PendingResults>
          {pager("below")}
        </CatalogueBrowser>
      )}
    </>
  );
}

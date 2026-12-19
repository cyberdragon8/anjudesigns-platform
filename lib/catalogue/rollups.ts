import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// Per product figures the catalogue reads on every search: the lowest and highest price, the lowest trade price,
// how many options there are, when an option last changed, every product code, and the words a search matches.
// They are stored on the product and worked out again here whenever a product or its options are written, so a
// search reads plain columns instead of asking the options table five times for every product.
//
// Every writer of products' searchable words or of product_variants calls refreshProductRollups afterwards:
// upsertProducts (imports, CSV, manual add, web clipper), saveProduct, saveVariantPrices, applyRefresh and
// describeProducts (looks). scripts/backfill-catalogue-search.ts fills them in for products that existed before.

/** The words a search matches, one field per line so a word never runs from one field into the next. */
export const SEARCH_TEXT = sql`concat_ws(E'\\n', p.name, p.brand, p.colour, p.materials, p.category, p.look_description)`;

const BATCH = 500;

/** Works out the stored figures again for these products. Safe to call with ids that no longer exist. */
export async function refreshProductRollups(productIds: readonly string[]): Promise<void> {
  const ids = [...new Set(productIds)];
  for (let start = 0; start < ids.length; start += BATCH) {
    const batch = ids.slice(start, start + BATCH);
    await db.execute(sql`
      update products p set
        search_text = ${SEARCH_TEXT},
        sku_text = a.sku_text,
        min_retail_cents = a.min_retail,
        max_retail_cents = a.max_retail,
        min_trade_cents = a.min_trade,
        variant_count = a.n,
        variants_updated_at = a.last_changed
      from (
        select x.id,
          string_agg(v.sku, E'\\n' order by v.sku) as sku_text,
          min(v.retail_cents) as min_retail,
          max(v.retail_cents) as max_retail,
          min(v.trade_cents) as min_trade,
          count(v.id)::int as n,
          max(v.updated_at) as last_changed
        from products x
        left join product_variants v on v.product_id = x.id
        where x.id in (${sql.join(batch.map((id) => sql`${id}::uuid`), sql`, `)})
        group by x.id
      ) a
      where p.id = a.id`);
  }
}

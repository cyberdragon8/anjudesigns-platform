// Saves the vectors for common catalogue searches ahead of time, so the first person to search "boucle armchair"
// sees look-alike matches straight away instead of waiting on the embedding model. Run once after the fast search
// migration, and again after a deploy that changes the embedding model. Safe to run more than once: words already
// saved are skipped. Needs AI Gateway access (AI_GATEWAY_API_KEY, or a fresh VERCEL_OIDC_TOKEN from `vercel env pull`).
//   pnpm tsx scripts/prewarm-search-embeddings.ts
import { config } from "dotenv";

config({ path: ".env.local" });

// Words designers search for on their own and in front of a product type.
const STYLE_WORDS = [
  "boucle", "velvet", "linen", "leather", "rattan", "cane", "wicker", "jute", "wool", "marble", "travertine", "stone", "terrazzo",
  "concrete", "timber", "oak", "walnut", "ash", "teak", "brass", "chrome", "steel", "glass", "ceramic", "black", "white", "cream",
  "ivory", "beige", "oatmeal", "natural", "grey", "charcoal", "green", "sage", "olive", "blue", "navy", "terracotta", "rust", "pink",
  "scandi", "scandinavian", "coastal", "hamptons", "japandi", "mid century", "modern", "contemporary", "industrial", "minimalist",
  "organic", "rustic", "french provincial", "art deco", "luxe", "curved", "round", "fluted", "sculptural", "low", "modular", "outdoor",
];

async function main() {
  const { embedMany } = await import("ai");
  const { inArray, and, eq, desc, count, isNotNull } = await import("drizzle-orm");
  const { db } = await import("../lib/db");
  const { products, searchEmbeddings } = await import("../lib/db/schema");
  const { models } = await import("../lib/ai/models");
  const { PRODUCT_TYPES } = await import("../lib/catalogue/product-types");
  const { normaliseQuery, parseSearchQuery, typePhrases } = await import("../lib/catalogue/search-query");

  // The types the catalogues hold most of, for "oak dining table" and the like.
  const common = await db.select({ type: products.productType, n: count() }).from(products).where(isNotNull(products.productType)).groupBy(products.productType).orderBy(desc(count())).limit(25);
  const typeName = new Map<string, string>(PRODUCT_TYPES.map((t) => [t.key, t.name.toLowerCase()]));
  const phrases = [
    ...typePhrases(),
    ...STYLE_WORDS,
    ...STYLE_WORDS.flatMap((w) => common.map((c) => typeName.get(c.type!)).filter(Boolean).map((t) => `${w} ${t}`)),
  ];
  // Saved under the words a search is actually embedded with: the query without prices and sizes.
  const wanted = [...new Set(phrases.map((p) => normaliseQuery(parseSearchQuery(p).semantic)).filter(Boolean))];

  const saved = new Set<string>();
  for (let i = 0; i < wanted.length; i += 500) {
    const rows = await db
      .select({ query: searchEmbeddings.query })
      .from(searchEmbeddings)
      .where(and(eq(searchEmbeddings.model, models.embedding), inArray(searchEmbeddings.query, wanted.slice(i, i + 500))));
    for (const r of rows) saved.add(r.query);
  }
  const todo = wanted.filter((w) => !saved.has(w));
  console.log(`${wanted.length} searches, ${saved.size} already saved, ${todo.length} to embed with ${models.embedding}.`);

  for (let i = 0; i < todo.length; i += 100) {
    const values = todo.slice(i, i + 100);
    const { embeddings } = await embedMany({ model: models.embedding, values });
    await db
      .insert(searchEmbeddings)
      .values(values.map((query, j) => ({ model: models.embedding, query, embedding: embeddings[j] })))
      .onConflictDoNothing();
    process.stdout.write(`\r${Math.min(i + 100, todo.length)} of ${todo.length}`);
  }
  console.log("\nDone.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);

-- Fast catalogue search. Waiting for its migration number (0030 to 0032 are taken by other branches).
--
-- To apply: run `pnpm db:generate --name fast_search` once the number is agreed, then replace the body of the SQL
-- file it writes with this file (drizzle-kit does not write the CREATE EXTENSION line, and the order matters: the
-- extension must exist before the trigram indexes). Then `pnpm db:migrate`, then the backfill:
--   pnpm tsx scripts/backfill-catalogue-search.ts
-- The backfill must finish before this branch's code serves searches, or products read as having no price.
-- Every statement is safe on the live table: new columns have no default to write, and the indexes are built
-- once on about 13,600 products (the vector index takes the longest, well under a minute).

CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TABLE "search_embeddings" (
	"model" text NOT NULL,
	"query" text NOT NULL,
	"embedding" vector(1536) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "search_embeddings_pk" PRIMARY KEY("model","query")
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "search_text" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "sku_text" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "min_retail_cents" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "max_retail_cents" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "min_trade_cents" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "variant_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "variants_updated_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "products_search_text_trgm_idx" ON "products" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "products_sku_text_trgm_idx" ON "products" USING gin ("sku_text" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "products_name_trgm_idx" ON "products" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "products_look_description_trgm_idx" ON "products" USING gin ("look_description" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "products_look_embedding_hnsw_idx" ON "products" USING hnsw ("look_embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "products_studio_min_retail_idx" ON "products" USING btree ("studio_id","min_retail_cents");

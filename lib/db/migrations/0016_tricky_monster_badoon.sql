ALTER TABLE "products" ADD COLUMN "product_type" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "placeable" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "style_tags" text[];--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "look_description" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "look_embedding" vector(1536);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "looked_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "products_type_idx" ON "products" USING btree ("studio_id","product_type");
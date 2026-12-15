ALTER TABLE "products" ADD COLUMN "image_blob_pathname" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "image_content_type" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "image_checked_at" timestamp with time zone;
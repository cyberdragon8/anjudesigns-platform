ALTER TABLE "memberships" ADD COLUMN "inbox_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "presentation_decisions" ADD COLUMN "variant_id" uuid;--> statement-breakpoint
ALTER TABLE "presentation_decisions" ADD COLUMN "product_name" text;--> statement-breakpoint
ALTER TABLE "presentation_decisions" ADD COLUMN "client_price_cents" integer;--> statement-breakpoint
ALTER TABLE "room_schemes" ADD COLUMN "progress" text;
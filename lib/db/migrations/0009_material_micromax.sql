ALTER TABLE "studio_branding" ADD COLUMN "logo_path" text;--> statement-breakpoint
ALTER TABLE "studio_branding" ADD COLUMN "logo_on_dark_path" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "sell_policy" text DEFAULT 'retail' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "sell_adjust_bps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "room_slots" ADD COLUMN "sell_override_cents" integer;
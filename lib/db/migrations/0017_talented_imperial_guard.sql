CREATE TYPE "public"."scheme_status" AS ENUM('proposing', 'ready', 'failed', 'chosen', 'set_aside');--> statement-breakpoint
CREATE TABLE "room_schemes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"room_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"name" text DEFAULT 'Proposing' NOT NULL,
	"description" text,
	"palette" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"materials" text[] DEFAULT '{}' NOT NULL,
	"direction" text,
	"status" "scheme_status" DEFAULT 'proposing' NOT NULL,
	"error" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scheme_piece_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"piece_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"fit_score" integer DEFAULT 50 NOT NULL,
	"reason" text,
	CONSTRAINT "scheme_piece_options_unique" UNIQUE("piece_id","variant_id")
);
--> statement-breakpoint
CREATE TABLE "scheme_pieces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"scheme_id" uuid NOT NULL,
	"name" text NOT NULL,
	"product_type" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"variant_id" uuid,
	"locked" boolean DEFAULT false NOT NULL,
	"reason" text,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "renders" ADD COLUMN "scheme_id" uuid;--> statement-breakpoint
ALTER TABLE "room_schemes" ADD CONSTRAINT "room_schemes_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_schemes" ADD CONSTRAINT "room_schemes_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_schemes" ADD CONSTRAINT "room_schemes_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_schemes" ADD CONSTRAINT "room_schemes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_piece_options" ADD CONSTRAINT "scheme_piece_options_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_piece_options" ADD CONSTRAINT "scheme_piece_options_piece_id_scheme_pieces_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."scheme_pieces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_piece_options" ADD CONSTRAINT "scheme_piece_options_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_pieces" ADD CONSTRAINT "scheme_pieces_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_pieces" ADD CONSTRAINT "scheme_pieces_scheme_id_room_schemes_id_fk" FOREIGN KEY ("scheme_id") REFERENCES "public"."room_schemes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_pieces" ADD CONSTRAINT "scheme_pieces_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_schemes_room_idx" ON "room_schemes" USING btree ("studio_id","room_id","created_at");--> statement-breakpoint
CREATE INDEX "room_schemes_batch_idx" ON "room_schemes" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "scheme_piece_options_piece_idx" ON "scheme_piece_options" USING btree ("piece_id");--> statement-breakpoint
CREATE INDEX "scheme_pieces_scheme_idx" ON "scheme_pieces" USING btree ("scheme_id","sort_order");--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_scheme_id_room_schemes_id_fk" FOREIGN KEY ("scheme_id") REFERENCES "public"."room_schemes"("id") ON DELETE cascade ON UPDATE no action;
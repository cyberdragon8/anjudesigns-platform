-- Photo Tour (feat/photo-tour). Pending: not yet a numbered migration.
-- Matches lib/db/schema/tours.ts and the "tour" section kind in lib/db/schema/presentations.ts. Written with
-- drizzle-kit against a copy of the migration history, so the numbered migration it becomes should be identical.
-- Until it runs, the feature is switched off (lib/tour/ready.ts checks that both tables exist).
CREATE TYPE "public"."panorama_status" AS ENUM('generating', 'ready', 'failed');--> statement-breakpoint
ALTER TYPE "public"."section_kind" ADD VALUE 'tour';--> statement-breakpoint
CREATE TABLE "photo_tour_rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"tour_id" uuid NOT NULL,
	"plan_room_id" text NOT NULL,
	"room_id" uuid,
	"stand_x" integer,
	"stand_y" integer,
	"shot_x" integer,
	"shot_y" integer,
	"base_pathname" text,
	"result_pathname" text,
	"result_content_type" text,
	"status" "panorama_status",
	"version" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"prompt" text,
	"model" text,
	"references" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cost_usd" numeric(10, 4),
	"inputs_key" text,
	"error" text,
	"started_at" timestamp with time zone,
	"generated_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photo_tours" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"start_plan_room_id" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "photo_tour_rooms" ADD CONSTRAINT "photo_tour_rooms_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_tour_rooms" ADD CONSTRAINT "photo_tour_rooms_tour_id_photo_tours_id_fk" FOREIGN KEY ("tour_id") REFERENCES "public"."photo_tours"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_tour_rooms" ADD CONSTRAINT "photo_tour_rooms_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_tour_rooms" ADD CONSTRAINT "photo_tour_rooms_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_tours" ADD CONSTRAINT "photo_tours_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_tours" ADD CONSTRAINT "photo_tours_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_tours" ADD CONSTRAINT "photo_tours_plan_id_floor_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."floor_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_tours" ADD CONSTRAINT "photo_tours_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "photo_tour_rooms_space_idx" ON "photo_tour_rooms" USING btree ("tour_id","plan_room_id");--> statement-breakpoint
CREATE INDEX "photo_tour_rooms_studio_idx" ON "photo_tour_rooms" USING btree ("studio_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "photo_tours_project_idx" ON "photo_tours" USING btree ("project_id");

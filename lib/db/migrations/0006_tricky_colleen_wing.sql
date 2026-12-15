CREATE TYPE "public"."render_base" AS ENUM('photo', 'view', 'none');--> statement-breakpoint
CREATE TYPE "public"."render_status" AS ENUM('generating', 'ready', 'failed');--> statement-breakpoint
CREATE TABLE "renders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"room_id" uuid NOT NULL,
	"base_kind" "render_base" NOT NULL,
	"base_pathname" text,
	"base_content_type" text,
	"notes" text,
	"prompt" text,
	"model" text,
	"references" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"result_pathname" text,
	"result_content_type" text,
	"status" "render_status" DEFAULT 'generating' NOT NULL,
	"error" text,
	"parent_id" uuid,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "renders_room_idx" ON "renders" USING btree ("room_id","created_at");
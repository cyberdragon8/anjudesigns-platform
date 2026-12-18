CREATE TYPE "public"."site_visit_item_kind" AS ENUM('photo', 'voice', 'note', 'measurement');--> statement-breakpoint
CREATE TYPE "public"."site_visit_status" AS ENUM('capturing', 'processing', 'ready', 'applied', 'failed');--> statement-breakpoint
CREATE TABLE "presentation_live_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"presentation_id" uuid NOT NULL,
	"code" text NOT NULL,
	"screen" integer DEFAULT 0 NOT NULL,
	"started_by" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presentation_live_viewers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"viewer_key" text NOT NULL,
	"name" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presentation_live_viewers_unique" UNIQUE("session_id","viewer_key")
);
--> statement-breakpoint
CREATE TABLE "site_visit_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visit_id" uuid NOT NULL,
	"studio_id" uuid NOT NULL,
	"kind" "site_visit_item_kind" NOT NULL,
	"room_id" uuid,
	"room_name" text,
	"blob_pathname" text,
	"content_type" text,
	"size_bytes" integer,
	"text" text,
	"measurement" jsonb,
	"inspiration_item_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"transcribed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "site_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"started_by" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"title" text NOT NULL,
	"summary" text,
	"status" "site_visit_status" DEFAULT 'capturing' NOT NULL,
	"draft" jsonb,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "project_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"studio_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"author_user_id" text,
	"author_name" text NOT NULL,
	"from_studio" boolean NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_by_client_at" timestamp with time zone,
	"read_by_studio_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "presentation_live_sessions" ADD CONSTRAINT "presentation_live_sessions_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presentation_live_sessions" ADD CONSTRAINT "presentation_live_sessions_presentation_id_presentations_id_fk" FOREIGN KEY ("presentation_id") REFERENCES "public"."presentations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presentation_live_sessions" ADD CONSTRAINT "presentation_live_sessions_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presentation_live_viewers" ADD CONSTRAINT "presentation_live_viewers_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presentation_live_viewers" ADD CONSTRAINT "presentation_live_viewers_session_id_presentation_live_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."presentation_live_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_items" ADD CONSTRAINT "site_visit_items_visit_id_site_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."site_visits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_items" ADD CONSTRAINT "site_visit_items_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_items" ADD CONSTRAINT "site_visit_items_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_items" ADD CONSTRAINT "site_visit_items_inspiration_item_id_inspiration_items_id_fk" FOREIGN KEY ("inspiration_item_id") REFERENCES "public"."inspiration_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_messages" ADD CONSTRAINT "project_messages_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_messages" ADD CONSTRAINT "project_messages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_messages" ADD CONSTRAINT "project_messages_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "presentation_live_sessions_code_live" ON "presentation_live_sessions" USING btree ("code") WHERE "presentation_live_sessions"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "presentation_live_sessions_presentation_idx" ON "presentation_live_sessions" USING btree ("presentation_id","started_at");--> statement-breakpoint
CREATE INDEX "site_visit_items_visit_idx" ON "site_visit_items" USING btree ("visit_id","created_at");--> statement-breakpoint
CREATE INDEX "site_visits_project_idx" ON "site_visits" USING btree ("project_id","started_at");--> statement-breakpoint
CREATE INDEX "project_messages_project_idx" ON "project_messages" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "project_messages_studio_idx" ON "project_messages" USING btree ("studio_id","created_at");
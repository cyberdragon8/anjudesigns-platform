CREATE TABLE "planning_settings" (
	"studio_id" uuid PRIMARY KEY NOT NULL,
	"default_lead_time_days" integer DEFAULT 56 NOT NULL,
	"default_template_id" uuid,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "room_slots" ADD COLUMN "order_by_shift_days" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "project_tasks" ADD COLUMN "milestone" text;--> statement-breakpoint
ALTER TABLE "planning_settings" ADD CONSTRAINT "planning_settings_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planning_settings" ADD CONSTRAINT "planning_settings_default_template_id_task_templates_id_fk" FOREIGN KEY ("default_template_id") REFERENCES "public"."task_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planning_settings" ADD CONSTRAINT "planning_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_tasks_milestone_idx" ON "project_tasks" USING btree ("project_id","milestone");
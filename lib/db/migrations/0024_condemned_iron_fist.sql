ALTER TABLE "projects" ADD COLUMN "assigned_to" text;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "projects_assigned_idx" ON "projects" USING btree ("studio_id","assigned_to");
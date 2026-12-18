CREATE TABLE "studio_finance_settings" (
	"studio_id" uuid PRIMARY KEY NOT NULL,
	"gst_registered" boolean DEFAULT true NOT NULL,
	"bas_period" text DEFAULT 'quarterly' NOT NULL,
	"payment_terms_days" integer DEFAULT 14 NOT NULL,
	"deposit_percent_bps" integer DEFAULT 5000 NOT NULL,
	"financial_year_start_month" integer DEFAULT 7 NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "studio_finance_settings" ADD CONSTRAINT "studio_finance_settings_studio_id_studios_id_fk" FOREIGN KEY ("studio_id") REFERENCES "public"."studios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_finance_settings" ADD CONSTRAINT "studio_finance_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
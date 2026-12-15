import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { PlanGeometry } from "@/lib/plans/geometry";
import { users } from "./auth";
import { projects } from "./projects";
import { studios } from "./studio";

// extracting: being read by AI. draft: read, waiting for the designer to check. ready: checked and saved.
export const planStatus = pgEnum("plan_status", ["extracting", "draft", "ready", "failed"]);

export const floorPlans = pgTable(
  "floor_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // The uploaded plan in the private store. Null for a plan drawn from scratch.
    sourcePathname: text("source_pathname"),
    sourceContentType: text("source_content_type"),
    sourceSizeBytes: integer("source_size_bytes"),
    status: planStatus("status").notNull().default("draft"),
    geometry: jsonb("geometry").$type<PlanGeometry>().notNull(),
    // False when the plan had no printed dimensions, so the size is a guess until the designer sets the scale.
    scaleConfirmed: text("scale_confirmed").notNull().default("no"),
    error: text("error"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("floor_plans_project_idx").on(t.projectId, t.createdAt)],
);

// Every save is kept so an earlier version can be recovered.
export const planVersions = pgTable(
  "plan_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => floorPlans.id, { onDelete: "cascade" }),
    geometry: jsonb("geometry").$type<PlanGeometry>().notNull(),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("plan_versions_plan_idx").on(t.planId, t.createdAt)],
);

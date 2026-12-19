import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { leads } from "./leads";
import { projects } from "./projects";
import { studios } from "./studio";

// A Project Setup Wizard draft: what has been chosen so far, saved after each step so it can be finished later.
// Nothing else is made until the designer presses Create, which fills in completedProjectId. Studio only.
export const projectSetups = pgTable(
  "project_setups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    // The lead it started from, when it started from one.
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    // The step the designer was last on, such as "rooms". See lib/setup/wizard.ts.
    step: text("step").notNull().default("start"),
    // The answers so far, shaped as SetupData in lib/setup/wizard.ts.
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    // The project Create made. Empty while the setup is still a draft.
    completedProjectId: uuid("completed_project_id").references(() => projects.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("project_setups_studio_idx").on(t.studioId, t.updatedAt), index("project_setups_lead_idx").on(t.studioId, t.leadId)],
);

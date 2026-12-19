import { index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { studios } from "./studio";

// Which Learn steps each person has finished, and which version of the step they saw. A step whose version has
// gone up since shows as Updated, with a short refresher.
export const learnProgress = pgTable(
  "learn_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    // A step id from content/learn/modules.ts, such as "leads.board".
    stepId: text("step_id").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
    completedVersion: integer("completed_version").notNull().default(1),
  },
  (t) => [unique("learn_progress_user_step").on(t.userId, t.stepId), index("learn_progress_studio_idx").on(t.studioId, t.userId)],
);

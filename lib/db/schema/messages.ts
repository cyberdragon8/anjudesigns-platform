import { boolean, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { projects } from "./projects";
import { studios } from "./studio";

const stamp = (name: string) => timestamp(name, { withTimezone: true });

// One conversation per project between the client and the studio. A message written by the studio is read by
// the studio already, and one written by the client is read by the client already, so each side only counts
// what the other side wrote. The author's name is kept so the thread still reads well if the person leaves.
export const projectMessages = pgTable(
  "project_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    authorUserId: text("author_user_id").references(() => users.id, { onDelete: "set null" }),
    authorName: text("author_name").notNull(),
    fromStudio: boolean("from_studio").notNull(),
    body: text("body").notNull(),
    createdAt: stamp("created_at").notNull().defaultNow(),
    readByClientAt: stamp("read_by_client_at"),
    readByStudioAt: stamp("read_by_studio_at"),
  },
  (t) => [index("project_messages_project_idx").on(t.projectId, t.createdAt), index("project_messages_studio_idx").on(t.studioId, t.createdAt)],
);

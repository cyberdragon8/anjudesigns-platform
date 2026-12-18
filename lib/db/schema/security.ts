import { boolean, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { studios } from "./studio";

// One row each time someone signs in, or fails to with a wrong code. Kept for account security and shown to
// studio admins on the Team pages and to each person under Settings > Security. Kept for twelve months
// (see lib/team/rules.ts, signInRetentionCutoff).
export const signInEvents = pgTable(
  "sign_in_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    studioId: uuid("studio_id").references(() => studios.id, { onDelete: "set null" }),
    // The session this sign in started, so each signed-in device can show where it signed in from.
    // Not a foreign key, because the record outlives the session.
    sessionId: text("session_id"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    method: text("method").$type<"email_code" | "passkey" | "other">().notNull(),
    success: boolean("success").notNull().default(true),
    ipAddress: text("ip_address"),
    // Approximate place from the network, as given by the host. Never a precise location.
    city: text("city"),
    region: text("region"),
    country: text("country"),
    userAgent: text("user_agent"),
    browser: text("browser"),
    os: text("os"),
    deviceType: text("device_type").$type<"desktop" | "tablet" | "phone">(),
  },
  (t) => [index("sign_in_events_user_idx").on(t.userId, t.at), index("sign_in_events_studio_idx").on(t.studioId, t.at), index("sign_in_events_session_idx").on(t.sessionId)],
);

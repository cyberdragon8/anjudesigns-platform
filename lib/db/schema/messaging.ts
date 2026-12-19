import { boolean, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { projects } from "./projects";
import { studios } from "./studio";

// Records for the Spam Act: what each person has chosen to receive, where consent came from, and a log of
// every email and text message the platform tried to send. Every table carries the studio.

const stamp = (name: string) => timestamp(name, { withTimezone: true });

// One row per studio, address and kind of optional message, holding the person's latest choice. No row means the
// kind's default applies (see lib/email/kinds.ts), after the older stores have been read as a fallback.
export const messagePreferences = pgTable(
  "message_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    // email or sms.
    channel: text("channel").notNull().default("email"),
    // A lower case email address, or a mobile in international form such as +61400000000.
    address: text("address").notNull(),
    // A kind id from lib/email/kinds.ts, or "*" for every optional message on this channel.
    kind: text("kind").notNull(),
    subscribed: boolean("subscribed").notNull(),
    // How the choice was made: unsubscribe_link, one_click, preference_centre, studio, sms_stop or migrated.
    method: text("method").notNull(),
    // The signed in person who made the choice, when there was one.
    changedBy: text("changed_by").references(() => users.id, { onDelete: "set null" }),
    changedAt: stamp("changed_at").notNull().defaultNow(),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [unique("message_preferences_unique").on(t.studioId, t.channel, t.address, t.kind), index("message_preferences_address_idx").on(t.studioId, t.address)],
);

// Where consent to optional messages came from, for each address a studio writes to.
export const messageConsents = pgTable(
  "message_consents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    channel: text("channel").notNull().default("email"),
    address: text("address").notNull(),
    // invited_client, enquiry_contact, enquiry_form (asked for news and offers) or added_by_studio.
    source: text("source").notNull(),
    detail: text("detail"),
    recordedBy: text("recorded_by").references(() => users.id, { onDelete: "set null" }),
    recordedAt: stamp("recorded_at").notNull().defaultNow(),
  },
  (t) => [unique("message_consents_unique").on(t.studioId, t.channel, t.address)],
);

export type EmailLogEvent = { status: string; at: string; detail?: string | null };

// Every attempt to send an email or a text message, sent or not. Kept for 12 months, then deleted by the daily
// housekeeping run. The studio is empty only for platform messages to someone with no studio.
export const emailLog = pgTable(
  "email_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id").references(() => studios.id, { onDelete: "cascade" }),
    // email or sms.
    channel: text("channel").notNull().default("email"),
    kind: text("kind").notNull(),
    // service or optional, as it was when sent.
    messageClass: text("message_class").notNull(),
    // The first recipient, lower case, for searching. Every recipient is in toAddresses.
    toAddress: text("to_address").notNull(),
    toAddresses: jsonb("to_addresses").$type<string[]>().notNull().default([]),
    ccCount: integer("cc_count").notNull().default(0),
    subject: text("subject").notNull(),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    // The record the message is about: thread, signature_request, invoice and so on, with its id.
    relatedType: text("related_type"),
    relatedId: text("related_id"),
    // The provider's id for the message. Delivery updates are matched on it.
    providerId: text("provider_id"),
    // queued, sent, delivered, bounced, complained, failed or skipped.
    status: text("status").notNull().default("queued"),
    // Why a skipped message was not sent: unsubscribed, not_opted_in, suppressed_bounced, suppressed_complained,
    // no_consent or preferences_unavailable.
    skipReason: text("skip_reason"),
    error: text("error"),
    // Each change of status with its time, oldest first.
    events: jsonb("events").$type<EmailLogEvent[]>().notNull().default([]),
    // The message as sent, with one time codes and private links taken out. Empty for sign in codes.
    bodyText: text("body_text"),
    bodyHtml: text("body_html"),
    triggeredBy: text("triggered_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("email_log_studio_idx").on(t.studioId, t.createdAt),
    index("email_log_project_idx").on(t.projectId, t.createdAt),
    index("email_log_provider_idx").on(t.providerId),
    index("email_log_to_idx").on(t.studioId, t.toAddress),
  ],
);

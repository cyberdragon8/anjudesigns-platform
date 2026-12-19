import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { invoices } from "./accounting";
import { users } from "./auth";
import { supplierRequests } from "./orders";
import { presentations } from "./presentations";
import { documents, projects } from "./projects";
import { studios } from "./studio";

// Project mail: every email about a project, sent and received through the platform, kept in threads that carry
// the project's code. Clients never see any of this. Every table carries the studio and every query filters on it.

// client: the project's client or anyone invited to their portal. supplier: a trade supplier. trade: a builder,
// electrician and so on. other: anyone else.
export const mailKind = pgEnum("mail_kind", ["client", "supplier", "trade", "other"]);
// needs_reply: waiting on the studio. waiting: the studio replied and is waiting on them. closed: done.
export const mailStatus = pgEnum("mail_status", ["needs_reply", "waiting", "closed"]);
// note: an internal note, never sent.
export const mailDirection = pgEnum("mail_direction", ["in", "out", "note"]);
export const mailDelivery = pgEnum("mail_delivery", ["draft", "awaiting_approval", "scheduled", "sent", "delivered", "bounced", "complained", "failed"]);
export const mailTemplateCategory = pgEnum("mail_template_category", ["client", "supplier", "trade", "internal"]);

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });

// How a studio sends and receives project mail. One row per studio, made the first time it is needed. Until a
// studio sets its own addresses, mail goes from the platform's address and replies come in on INBOUND_EMAIL_DOMAIN.
export const studioMailSettings = pgTable(
  "studio_mail_settings",
  {
    studioId: uuid("studio_id")
      .primaryKey()
      .references(() => studios.id, { onDelete: "cascade" }),
    // The letters before every project code, such as AD in AD-0042. Empty means the studio name's initials.
    codePrefix: text("code_prefix"),
    // The number the next project code will use. Counts up and never reuses a number.
    nextCodeNumber: integer("next_code_number").notNull().default(1),
    // designer: "Dana at Studio Name". studio: just the studio's name.
    fromNameStyle: text("from_name_style").notNull().default("designer"),
    // A verified sending address on the studio's own domain, such as projects@studio.com.au.
    fromAddress: text("from_address"),
    // A subdomain whose MX record points at the mail provider, such as reply.studio.com.au. Unique so an
    // address on it always belongs to one studio.
    replyDomain: text("reply_domain").unique(),
    // Whether a reply is drafted by AI for each new client or supplier email.
    aiDrafts: boolean("ai_drafts").notNull().default(true),
    // A few words on how the studio writes, given to AI when it drafts a reply.
    voice: text("voice"),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
);

export const mailThreads = pgTable(
  "mail_threads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    // Empty while the thread is waiting in Needs Sorting, or for mail that is about no project.
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    kind: mailKind("kind").notNull().default("other"),
    status: mailStatus("status").notNull().default("needs_reply"),
    // Mail that could not be matched to a project. A person confirms the project before it is filed.
    needsSorting: boolean("needs_sorting").notNull().default(false),
    suggestedProjectId: uuid("suggested_project_id").references(() => projects.id, { onDelete: "set null" }),
    suggestionReason: text("suggestion_reason"),
    // Holds only copies of emails the platform sent on its own, such as Presentation Ready. Read only.
    system: boolean("system").notNull().default(false),
    assignedTo: text("assigned_to").references(() => users.id, { onDelete: "set null" }),
    supplierRequestId: uuid("supplier_request_id").references(() => supplierRequests.id, { onDelete: "set null" }),
    presentationId: uuid("presentation_id").references(() => presentations.id, { onDelete: "set null" }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    // Part of the reply address, so a reply finds its thread. Unguessable. A thread for a supplier request shares
    // the request's reply token, so replies to either address land in the same place.
    token: text("token").notNull().unique(),
    lastMessageAt: stamp("last_message_at").notNull().defaultNow(),
    // The newest message from outside the studio, for unread counts.
    lastInboundAt: stamp("last_inbound_at"),
    snoozedUntil: stamp("snoozed_until"),
    // When a thread that is waiting on them comes back to Needs Reply if nothing arrives.
    followUpAt: stamp("follow_up_at"),
    // One paragraph from AI about the whole thread, refreshed when mail arrives.
    summary: text("summary"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("mail_threads_studio_idx").on(t.studioId, t.lastMessageAt),
    index("mail_threads_project_idx").on(t.projectId, t.lastMessageAt),
    index("mail_threads_request_idx").on(t.supplierRequestId),
  ],
);

export type MailAction = { kind: string; label: string; href?: string; lineId?: string; days?: number; note?: string };

export const mailMessages = pgTable(
  "mail_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => mailThreads.id, { onDelete: "cascade" }),
    direction: mailDirection("direction").notNull(),
    // mail: sent or received through the platform. platform: a copy of an email the platform sent on its own.
    // logged: BCC'd or forwarded in by the studio from its own mailbox. pasted: typed in by hand.
    source: text("source").notNull().default("mail"),
    fromAddress: text("from_address").notNull(),
    fromName: text("from_name"),
    toAddresses: jsonb("to_addresses").$type<string[]>().notNull().default([]),
    ccAddresses: jsonb("cc_addresses").$type<string[]>().notNull().default([]),
    bccAddresses: jsonb("bcc_addresses").$type<string[]>().notNull().default([]),
    subject: text("subject").notNull(),
    bodyText: text("body_text").notNull(),
    // Received HTML after the allow list sanitiser, with tracking pixels removed. Never shown outside a sandbox.
    bodyHtml: text("body_html"),
    // The email's own Message-ID, and the ids it answers, used to thread replies.
    messageId: text("message_id"),
    inReplyTo: text("in_reply_to"),
    referenceIds: text("reference_ids"),
    // The mail provider's id. Delivery updates are matched on it and a delivery that arrives twice is ignored.
    providerId: text("provider_id").unique(),
    // Empty for received mail and notes.
    deliveryStatus: mailDelivery("delivery_status"),
    deliveryDetail: text("delivery_detail"),
    sentBy: text("sent_by").references(() => users.id, { onDelete: "set null" }),
    aiDrafted: boolean("ai_drafted").notNull().default(false),
    approvedBy: text("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: stamp("approved_at"),
    scheduledFor: stamp("scheduled_for"),
    // For a message not sent yet: which signature goes under it. A signature id, "none", or empty for the
    // sender's own (else the studio's default). Once sent, the signature is part of the body.
    signature: text("signature"),
    // When it was sent or received. For a forwarded email, when the original was sent, where it can be read.
    sentAt: stamp("sent_at"),
    // What AI read in a received message: question, approval, quote, delivery_update, invoice, complaint or other.
    intent: text("intent"),
    actions: jsonb("actions").$type<MailAction[]>(),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("mail_messages_thread_idx").on(t.threadId, t.createdAt),
    index("mail_messages_status_idx").on(t.studioId, t.deliveryStatus),
    index("mail_messages_message_id_idx").on(t.messageId),
  ],
);

export const mailAttachments = pgTable(
  "mail_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => mailMessages.id, { onDelete: "cascade" }),
    // Pathname in the private file store. Empty when the file was made on the fly, such as a purchase order.
    blobPath: text("blob_path"),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull().default(0),
    // The copy kept in the project's documents, for files received by email.
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("mail_attachments_message_idx").on(t.messageId)],
);

// When each person last read each thread. A thread is unread when something arrived after that.
export const mailReads = pgTable(
  "mail_reads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => mailThreads.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    readAt: stamp("read_at").notNull().defaultNow(),
  },
  (t) => [unique("mail_reads_thread_user").on(t.threadId, t.userId), index("mail_reads_user_idx").on(t.userId)],
);

// Tradespeople the studio works with: builders, electricians, painters and so on.
export const contacts = pgTable(
  "contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    name: text("name").notNull(),
    company: text("company"),
    tradeType: text("trade_type").notNull().default("Other"),
    email: text("email"),
    phone: text("phone"),
    notes: text("notes"),
    // Set when mail to this address bounced or was marked as spam.
    bouncedAt: stamp("bounced_at"),
    bounceReason: text("bounce_reason"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("contacts_studio_idx").on(t.studioId, t.name), index("contacts_email_idx").on(t.studioId, t.email)],
);

export const contactProjects = pgTable(
  "contact_projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [unique("contact_projects_unique").on(t.contactId, t.projectId), index("contact_projects_project_idx").on(t.projectId)],
);

// Addresses that bounced or complained, whoever they belong to (client, supplier or trade), so they can be flagged.
export const mailAddressFlags = pgTable(
  "mail_address_flags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    email: text("email").notNull(),
    // bounced or complained.
    status: text("status").notNull(),
    detail: text("detail"),
    at: stamp("at").notNull().defaultNow(),
  },
  (t) => [unique("mail_address_flags_unique").on(t.studioId, t.email)],
);

// Reusable emails with merge fields such as {client.firstName}. Built-in ones are added on first use, can be
// edited, and reset to the original wording.
export const mailTemplates = pgTable(
  "mail_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    // Names the built-in template this row started from. Empty for the studio's own templates.
    key: text("key"),
    name: text("name").notNull(),
    category: mailTemplateCategory("category").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("mail_templates_key_idx").on(t.studioId, t.key), index("mail_templates_studio_idx").on(t.studioId, t.category, t.sortOrder)],
);

// The sign off under each email. One per person, plus the studio's default (no person).
export const mailSignatures = pgTable(
  "mail_signatures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    title: text("title"),
    phone: text("phone"),
    showLogo: boolean("show_logo").notNull().default(true),
    extra: text("extra"),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [unique("mail_signatures_owner").on(t.studioId, t.userId).nullsNotDistinct()],
);

// Each person's own mail choices.
export const mailPreferences = pgTable(
  "mail_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // A daily email with counts of new project mail, never its content. Off unless the person turns it on.
    dailyDigest: boolean("daily_digest").notNull().default(false),
    lastDigestAt: stamp("last_digest_at"),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [unique("mail_preferences_owner").on(t.studioId, t.userId)],
);

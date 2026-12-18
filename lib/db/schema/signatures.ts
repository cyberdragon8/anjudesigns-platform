import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { AgreementDocument } from "@/lib/proposals/types";
import { users } from "./auth";
import { projects } from "./projects";
import { studios } from "./studio";

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });

// A copy of exactly what the client was asked to sign. The fingerprint is worked out from this, so the
// document can always be shown again and checked, even after the proposal or selections change.
export type SignedDocument =
  | { kind: "proposal"; title: string; sections: { heading: string; body: string }[] }
  | {
      kind: "presentation";
      title: string;
      intro: string | null;
      rooms: { title: string; items: { name: string; product: string; quantity: number; priceCents: number | null; totalCents: number | null }[]; totalCents: number }[];
      totalCents: number;
    }
  | AgreementDocument;
  // A change to what was approved. Amounts are what the client pays, negative for a credit. Never trade cost.
  | {
      kind: "variation";
      title: string;
      reason: string;
      lines: { label: string; description: string; detail: string | null; amountCents: number }[];
      subtotalExGstCents: number;
      gstCents: number;
      totalCents: number;
      gstRegistered: boolean;
      terms: string[];
    };

// A document the studio has sent a client to sign: a proposal, the final selections in a presentation, or an
// interior design agreement. An agreement for a lead has no project until it is signed and the project is made.
export const signatureRequests = pgTable(
  "signature_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    // proposal, presentation or agreement. targetId is the proposal, presentation or agreement id.
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // proposal, presentation or variation. targetId is the proposal, presentation or variation id.
    kind: text("kind").notNull(),
    targetId: uuid("target_id").notNull(),
    title: text("title").notNull(),
    // SHA-256 of the canonical form of the snapshot below.
    documentHash: text("document_hash").notNull(),
    snapshot: jsonb("snapshot").$type<SignedDocument>().notNull(),
    // sent, signed, declined or cancelled. A sent request past expiresAt is shown as expired.
    status: text("status").notNull().default("sent"),
    // Who it was sent to. The private link in the email signs as this person.
    recipientName: text("recipient_name").notNull(),
    recipientEmail: text("recipient_email").notNull(),
    // Only a hash of the link's token is kept. Cleared when the request is cancelled.
    tokenHash: text("token_hash").unique(),
    declineReason: text("decline_reason"),
    respondedAt: stamp("responded_at"),
    sentBy: text("sent_by").references(() => users.id, { onDelete: "set null" }),
    sentAt: stamp("sent_at").notNull().defaultNow(),
    // When the emailed link was first and last opened, so the studio can see it has been read.
    firstViewedAt: stamp("first_viewed_at"),
    lastViewedAt: stamp("last_viewed_at"),
    expiresAt: stamp("expires_at").notNull(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("signature_requests_project_idx").on(t.projectId, t.sentAt), index("signature_requests_target_idx").on(t.studioId, t.kind, t.targetId)],
);

// The signature itself, with the evidence of who signed and from where. One per request.
export const signatures = pgTable(
  "signatures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => signatureRequests.id, { onDelete: "cascade" }),
    // Set when a signed-in client signed. Empty when signed from the emailed link.
    signerUserId: text("signer_user_id").references(() => users.id, { onDelete: "set null" }),
    signerName: text("signer_name").notNull(),
    signerEmail: text("signer_email").notNull(),
    typedName: text("typed_name").notNull(),
    // An optional drawn signature as a PNG data URL, size limited.
    drawnSignature: text("drawn_signature"),
    // The exact words the signer agreed to.
    agreedText: text("agreed_text").notNull(),
    ipAddress: text("ip_address").notNull(),
    userAgent: text("user_agent").notNull(),
    signedAt: stamp("signed_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("signatures_request_idx").on(t.requestId)],
);

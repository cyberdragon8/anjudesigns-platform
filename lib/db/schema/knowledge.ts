import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, vector } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { EMBEDDING_DIMENSIONS } from "./inspiration";
import { projects } from "./projects";
import { studios } from "./studio";

// The assistant's knowledge index: the studio's records cut into short passages of plain text, each with a vector
// for matching by meaning and a full text index for matching by words. Built from the records themselves, so it can
// always be rebuilt (Settings, Assistant, Rebuild Search Index). Nothing here is the source of truth for anything.
//
// visibility says who may read a passage. It is one of the audiences in lib/knowledge/access.ts: client (safe for
// the project's client), team (studio admins and designers), costs (people who may see trade cost and margin),
// catalogue (people who manage suppliers), finance (people who manage accounting) or admin (studio admins). Every query filters on the
// studio and on the reader's audiences.
export const knowledgeChunks = pgTable(
  "knowledge_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    // project, client, lead, room, room_costs, scheme, document, meeting, site_visit, mail, task, order, invoice,
    // bill, supplier, supplier_terms, help, lesson.
    sourceType: text("source_type").notNull(),
    // The record's id. Text, because help articles and lessons are known by their slug.
    sourceId: text("source_id").notNull(),
    // Which passage of the record this is, from 0.
    chunkIndex: integer("chunk_index").notNull().default(0),
    // The project the record belongs to. Passages go with the project when it is deleted.
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    visibility: text("visibility").notNull(),
    title: text("title").notNull(),
    text: text("text").notNull(),
    // The page that shows the record, inside the app.
    url: text("url").notNull(),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    // SHA-256 of what was embedded. Unchanged passages are never embedded again.
    contentHash: text("content_hash").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("knowledge_chunks_source_idx").on(t.studioId, t.sourceType, t.sourceId, t.chunkIndex),
    index("knowledge_chunks_project_idx").on(t.studioId, t.projectId),
    index("knowledge_chunks_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
    index("knowledge_chunks_text_idx").using("gin", sql`to_tsvector('english', ${t.title} || ' ' || ${t.text})`),
  ],
);

// A person's recent assistant conversations, so they can reopen one. Only that person ever reads them. Only the
// last few are kept (see lib/assistant/conversations.ts).
export const assistantConversations = pgTable(
  "assistant_conversations",
  {
    id: text("id").primaryKey(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // The first question, shortened.
    title: text("title").notNull(),
    messages: jsonb("messages").$type<unknown[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("assistant_conversations_user_idx").on(t.studioId, t.userId, t.updatedAt)],
);

import "server-only";
import { embedMany } from "ai";
import { and, eq, inArray, sql } from "drizzle-orm";
import { aiMocked, models } from "@/lib/ai/models";
import { db } from "@/lib/db";
import { EMBEDDING_DIMENSIONS, knowledgeChunks } from "@/lib/db/schema";
import { chunkDoc, embeddingInput } from "./chunk";
import { groupFor, SOURCE_GROUPS, type Scope, type SourceGroup } from "./sources";
import type { KnowledgeChunk, KnowledgeDoc, SourceType } from "./types";

// Keeps the knowledge index in step with the studio's records. A group of records is read, cut into passages and
// compared with what is stored by hash: only new or changed passages are embedded, passages a record no longer has
// are removed, and records that are gone lose all of theirs. Safe to run any number of times.

const EMBED_BATCH = 96;
// Statements sent together in one db.batch.
const WRITE_BATCH = 50;

export type IndexResult = { docs: number; chunks: number; embedded: number; removed: number };
const none = (): IndexResult => ({ docs: 0, chunks: 0, embedded: 0, removed: 0 });
const add = (a: IndexResult, b: IndexResult): IndexResult => ({ docs: a.docs + b.docs, chunks: a.chunks + b.chunks, embedded: a.embedded + b.embedded, removed: a.removed + b.removed });

async function embedAll(values: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < values.length; i += EMBED_BATCH) {
    const { embeddings } = await embedMany({ model: models.embedding, values: values.slice(i, i + EMBED_BATCH), maxParallelCalls: 2 });
    for (const e of embeddings) if (e.length !== EMBEDDING_DIMENSIONS) throw new Error(`Embedding has ${e.length} dimensions, expected ${EMBEDDING_DIMENSIONS}`);
    out.push(...embeddings);
  }
  return out;
}

const key = (c: { sourceType: string; sourceId: string; chunkIndex: number }) => `${c.sourceType}:${c.sourceId}:${c.chunkIndex}`;

/**
 * Writes one group's documents for a scope. Passages of the group's types inside the scope that the documents no
 * longer produce are removed. With scope.ids, only those records are touched.
 */
export async function writeDocs(studioId: string, types: SourceType[], scope: Scope, docs: KnowledgeDoc[]): Promise<IndexResult> {
  const chunks: KnowledgeChunk[] = docs.flatMap(chunkDoc);
  const where = [eq(knowledgeChunks.studioId, studioId), inArray(knowledgeChunks.sourceType, types)];
  if (scope.projectId) where.push(eq(knowledgeChunks.projectId, scope.projectId));
  if (scope.ids?.length) where.push(inArray(knowledgeChunks.sourceId, scope.ids));
  const stored = await db
    .select({ id: knowledgeChunks.id, sourceType: knowledgeChunks.sourceType, sourceId: knowledgeChunks.sourceId, chunkIndex: knowledgeChunks.chunkIndex, contentHash: knowledgeChunks.contentHash })
    .from(knowledgeChunks)
    .where(and(...where));
  const storedByKey = new Map(stored.map((s) => [key(s), s]));
  const wanted = new Set(chunks.map(key));
  const changed = chunks.filter((c) => storedByKey.get(key(c))?.contentHash !== c.contentHash);
  const gone = stored.filter((s) => !wanted.has(key(s))).map((s) => s.id);

  const vectors = changed.length ? await embedAll(changed.map(embeddingInput)) : [];
  const now = new Date();
  const statements = [
    ...changed.map((c, i) =>
      db
        .insert(knowledgeChunks)
        .values({ studioId, ...c, embedding: vectors[i], updatedAt: now })
        .onConflictDoUpdate({
          target: [knowledgeChunks.studioId, knowledgeChunks.sourceType, knowledgeChunks.sourceId, knowledgeChunks.chunkIndex],
          set: { projectId: c.projectId, visibility: c.visibility, title: c.title, text: c.text, url: c.url, embedding: vectors[i], contentHash: c.contentHash, updatedAt: now },
        }),
    ),
    ...(gone.length ? [db.delete(knowledgeChunks).where(and(eq(knowledgeChunks.studioId, studioId), inArray(knowledgeChunks.id, gone)))] : []),
  ];
  for (let i = 0; i < statements.length; i += WRITE_BATCH) {
    const batch = statements.slice(i, i + WRITE_BATCH);
    if (batch.length) await db.batch(batch as [(typeof batch)[number], ...typeof batch]);
  }
  return { docs: docs.length, chunks: chunks.length, embedded: changed.length, removed: gone.length };
}

export async function indexGroup(studioId: string, group: SourceGroup, scope: Scope = {}): Promise<IndexResult> {
  const docs = await group.load(studioId, scope);
  return writeDocs(studioId, group.types, scope, docs);
}

/** Every record a project has: the project itself, its rooms, schemes, documents, meetings, visits, mail, tasks, orders, invoices and bills. */
export async function indexProject(studioId: string, projectId: string): Promise<IndexResult> {
  let total = none();
  for (const group of SOURCE_GROUPS.filter((g) => g.projectScoped)) total = add(total, await indexGroup(studioId, group, { projectId }));
  return total;
}

/** One or more records of one kind, by id. A record that no longer exists loses its passages. */
export async function indexRecords(studioId: string, type: SourceType, ids: string[]): Promise<IndexResult> {
  const group = groupFor(type);
  if (!group || !ids.length) return none();
  return indexGroup(studioId, group, { ids });
}

/** The whole studio, one group at a time. Used by the nightly job and Rebuild Search Index. */
export async function indexStudio(studioId: string, groups: SourceGroup[] = SOURCE_GROUPS): Promise<IndexResult> {
  let total = none();
  for (const group of groups) total = add(total, await indexGroup(studioId, group));
  return total;
}

/** Whether the index can be written here. Tests and local work with AI switched off never embed anything. */
export const indexingEnabled = () => !aiMocked() && Boolean(process.env.DATABASE_URL);

/** How much is in a studio's index, by kind, for Settings. */
export async function indexSummary(studioId: string) {
  const rows = await db
    .select({ sourceType: knowledgeChunks.sourceType, records: sql<number>`count(distinct ${knowledgeChunks.sourceId})::int`, chunks: sql<number>`count(*)::int`, updatedAt: sql<Date | null>`max(${knowledgeChunks.updatedAt})` })
    .from(knowledgeChunks)
    .where(eq(knowledgeChunks.studioId, studioId))
    .groupBy(knowledgeChunks.sourceType);
  return rows.map((r) => ({ ...r, records: Number(r.records), chunks: Number(r.chunks), updatedAt: r.updatedAt ? new Date(r.updatedAt) : null }));
}

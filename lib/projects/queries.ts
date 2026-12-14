import "server-only";
import { and, asc, count, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { clients, documents, projects, proposals, rooms } from "@/lib/db/schema";

// Every query here takes the studio id first and filters on it. Never query these tables any other way.

export function listClients(studioId: string) {
  return db.select().from(clients).where(eq(clients.studioId, studioId)).orderBy(asc(clients.name));
}

export async function getClient(studioId: string, id: string) {
  const rows = await db.select().from(clients).where(and(eq(clients.studioId, studioId), eq(clients.id, id))).limit(1);
  return rows[0] ?? null;
}

export function listClientsWithCounts(studioId: string) {
  return db
    .select({ client: clients, projectCount: count(projects.id) })
    .from(clients)
    .leftJoin(projects, eq(projects.clientId, clients.id))
    .where(eq(clients.studioId, studioId))
    .groupBy(clients.id)
    .orderBy(asc(clients.name));
}

export function listProjects(studioId: string) {
  return db
    .select({ project: projects, clientName: clients.name })
    .from(projects)
    .leftJoin(clients, eq(projects.clientId, clients.id))
    .where(eq(projects.studioId, studioId))
    .orderBy(desc(projects.updatedAt));
}

export async function getProject(studioId: string, id: string) {
  const rows = await db
    .select({ project: projects, client: clients })
    .from(projects)
    .leftJoin(clients, eq(projects.clientId, clients.id))
    .where(and(eq(projects.studioId, studioId), eq(projects.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

export function listRooms(studioId: string, projectId: string) {
  return db
    .select()
    .from(rooms)
    .where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, projectId)))
    .orderBy(asc(rooms.sortOrder), asc(rooms.createdAt));
}

export async function getRoom(studioId: string, projectId: string, id: string) {
  const rows = await db
    .select()
    .from(rooms)
    .where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, projectId), eq(rooms.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

const documentSummary = {
  id: documents.id,
  kind: documents.kind,
  filename: documents.filename,
  status: documents.status,
  sizeBytes: documents.sizeBytes,
  createdAt: documents.createdAt,
};

export function listDocuments(studioId: string, projectId: string) {
  return db
    .select(documentSummary)
    .from(documents)
    .where(and(eq(documents.studioId, studioId), eq(documents.projectId, projectId)))
    .orderBy(desc(documents.createdAt));
}

export async function getDocument(studioId: string, projectId: string, id: string) {
  const rows = await db
    .select()
    .from(documents)
    .where(and(eq(documents.studioId, studioId), eq(documents.projectId, projectId), eq(documents.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

export async function getLatestProposal(studioId: string, projectId: string) {
  const rows = await db
    .select()
    .from(proposals)
    .where(and(eq(proposals.studioId, studioId), eq(proposals.projectId, projectId)))
    .orderBy(desc(proposals.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function getProposal(studioId: string, projectId: string, id: string) {
  const rows = await db
    .select()
    .from(proposals)
    .where(and(eq(proposals.studioId, studioId), eq(proposals.projectId, projectId), eq(proposals.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

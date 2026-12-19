import "server-only";
import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import type { StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { invoices, memberships, presentations, studioBranding, users } from "@/lib/db/schema";
import { clientProjects, loadThread, unreadCounts, type ThreadMessage } from "@/lib/messages/server";
import { canPayByCard } from "@/lib/payments/amounts";
import { cardPaymentsEnabled } from "@/lib/payments/stripe";
import { loadSections } from "@/lib/presentations/content";
import { requestState, type RequestState } from "@/lib/signatures/document";
import { requestsForClient } from "@/lib/signatures/queries";
import { decisionTargets, tally } from "@/lib/presentations/summary";
import { isIssued } from "./invoices";
import type { TourView } from "@/lib/tour/view";
import { clientTimeline, type Timeline } from "./timeline";

// Everything a client's home page shows for one project, gathered from what the studio has already shared.
// Only published presentations are read, so nothing the studio is still working on can reach a client, and
// nothing here carries trade cost, supplier details or margin.

export type HomePresentation = { id: string; title: string; publishedAt: string | null; waiting: number; approved: number; declined: number; decisions: number };
export type HomePicture = { key: string; src: string; title: string; room: string | null };
export type HomeInvoice = { id: string; title: string; number: string | null; status: string; totalCents: number; paidCents: number; dueDate: string; onlineUrl: string | null; canPayByCard: boolean };
export type HomeSignature = { id: string; title: string; state: RequestState; sentAt: Date; respondedAt: Date | null };

export type ClientHome = {
  projects: { id: string; name: string; unread: number }[];
  current: {
    id: string;
    name: string;
    targetDate: string | null;
    timeline: Timeline;
    hero: HomePicture | null;
    presentations: HomePresentation[];
    // The latest presentation with a Walk the Home section, and the screen it is on, for a link straight to it.
    walk: { href: string; title: string } | null;
    renders: HomePicture[];
    // The photo tour from the newest published presentation that has one, with the pictures served through it.
    tour: TourView | null;
    invoices: HomeInvoice[];
    messages: ThreadMessage[];
    messageTotal: number;
    unread: number;
    designerName: string | null;
  } | null;
  studio: { name: string; logoUrl: string | null; logoOnDarkUrl: string | null };
  // Documents sent to this client to sign, newest first: waiting ones and ones already signed.
  signatures: HomeSignature[];
};

const imageUrl = (presentationId: string, kind: "render" | "image", id: string) => `/api/present/${presentationId}/image?${kind}=${id}`;


async function designerName(studioId: string, userIds: (string | null)[]): Promise<string | null> {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (!ids.length) return null;
  const rows = await db
    .select({ id: users.id, name: users.name })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.studioId, studioId), inArray(memberships.userId, ids), inArray(memberships.role, ["designer", "studio_admin"])));
  // The first id given is preferred: whoever made the latest presentation, then whoever started the project.
  for (const id of ids) {
    const found = rows.find((r) => r.id === id);
    if (found) return found.name;
  }
  return null;
}

export async function loadClientHome(ctx: StudioContext, requestedProjectId?: string | null, options: { messageLimit?: number } = {}): Promise<ClientHome> {
  const studioId = ctx.studio.id;
  const [mine, [branding]] = await Promise.all([
    clientProjects(ctx),
    db.select({ logoUrl: studioBranding.logoUrl, logoOnDarkUrl: studioBranding.logoOnDarkUrl }).from(studioBranding).where(eq(studioBranding.studioId, studioId)).limit(1),
  ]);
  const studio = { name: ctx.studio.name, logoUrl: branding?.logoUrl ?? null, logoOnDarkUrl: branding?.logoOnDarkUrl ?? null };
  if (!mine.length) return { projects: [], current: null, studio, signatures: [] };

  const project = mine.find((p) => p.id === requestedProjectId) ?? mine[0];
  const [unread, shared, billed, thread, signatureRows] = await Promise.all([
    unreadCounts(studioId, mine.map((p) => p.id), "client"),
    db
      .select({ id: presentations.id, title: presentations.title, publishedAt: presentations.publishedAt, createdBy: presentations.createdBy })
      .from(presentations)
      .where(and(eq(presentations.studioId, studioId), eq(presentations.projectId, project.id), eq(presentations.status, "published")))
      .orderBy(desc(presentations.publishedAt)),
    db
      .select({ id: invoices.id, title: invoices.title, number: invoices.xeroNumber, status: invoices.status, xeroStatus: invoices.xeroStatus, totalCents: invoices.totalCents, paidCents: invoices.amountPaidCents, dueDate: invoices.dueDate, onlineUrl: invoices.onlineUrl })
      .from(invoices)
      .where(and(eq(invoices.studioId, studioId), eq(invoices.projectId, project.id), notInArray(invoices.status, ["draft", "voided"])))
      .orderBy(desc(invoices.createdAt)),
    loadThread(studioId, project.id, "client", options.messageLimit ?? 30),
    requestsForClient(studioId, [project.id]),
  ]);
  const cards = cardPaymentsEnabled();

  const [sectionsByPresentation, designer] = await Promise.all([
    Promise.all(shared.map((p) => loadSections(studioId, project.id, p.id))),
    designerName(studioId, [shared[0]?.createdBy ?? null, project.createdBy]),
  ]);

  const renders: HomePicture[] = [];
  const rooms = new Set<string>();
  let moodboard: HomePicture | null = null;
  let tour: TourView | null = null;
  let walk: { href: string; title: string } | null = null;
  const presentationsOut = shared.map((p, i): HomePresentation => {
    const sections = sectionsByPresentation[i];
    for (const s of sections) {
      if (s.kind === "render" && s.renderId) {
        // Presentations are newest first, so the first render seen for a room is its latest.
        const room = s.roomName ?? s.title;
        if (!rooms.has(room)) {
          rooms.add(room);
          renders.push({ key: `${p.id}:${s.id}`, src: imageUrl(p.id, "render", s.renderId), title: s.title, room: s.roomName });
        }
      }
      if (s.kind === "tour" && s.tour && !tour) tour = s.tour;
      // Screen 1 is the opening screen, so a section's screen is its place plus 2.
      if (s.kind === "walkthrough" && !walk && s.levels.length) walk = { href: `/present/view/${p.id}?s=${sections.indexOf(s) + 2}`, title: p.title };
      if (s.kind === "moodboard" && !moodboard && s.imageIds[0]) moodboard = { key: `${p.id}:${s.id}`, src: imageUrl(p.id, "image", s.imageIds[0]), title: s.title, room: null };
    }
    const t = tally(decisionTargets(sections));
    return { id: p.id, title: p.title, publishedAt: p.publishedAt?.toISOString() ?? null, waiting: t.waiting, approved: t.approved, declined: t.declined, decisions: t.waiting + t.approved + t.declined };
  });

  return {
    projects: mine.map((p) => ({ id: p.id, name: p.name, unread: unread.get(p.id) ?? 0 })),
    current: {
      id: project.id,
      name: project.name,
      targetDate: project.targetDate,
      timeline: clientTimeline(project.stage),
      hero: renders[0] ?? moodboard,
      presentations: presentationsOut,
      walk,
      renders,
      tour,
      invoices: billed.filter(isIssued).map((i) => ({ id: i.id, title: i.title, number: i.number, status: i.status, totalCents: i.totalCents, paidCents: i.paidCents, dueDate: i.dueDate, onlineUrl: i.onlineUrl, canPayByCard: cards && canPayByCard({ status: i.status, xeroStatus: i.xeroStatus, totalCents: i.totalCents, amountPaidCents: i.paidCents }) })),
      messages: thread.messages,
      messageTotal: thread.total,
      unread: unread.get(project.id) ?? 0,
      designerName: designer,
    },
    studio,
    signatures: signatureRows
      .map((r) => ({ id: r.id, title: r.title, state: requestState(r), sentAt: r.sentAt, respondedAt: r.respondedAt }))
      .filter((r) => r.state === "sent" || r.state === "signed"),
  };
}

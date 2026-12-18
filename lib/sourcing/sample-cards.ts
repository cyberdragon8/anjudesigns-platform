import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import type { SampleCardView } from "@/components/sourcing/sample-library";
import { db } from "@/lib/db";
import { finishes, projects } from "@/lib/db/schema";
import { studioToday } from "@/lib/finishes/samples";
import { listLibrarySamples, listSampleEvents } from "./queries";

const when = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Brisbane" });

/** Everything the sample library screen needs: the samples with their history, and the lists its forms choose from. */
export async function loadSampleLibrary(studioId: string, options: { projectId?: string } = {}) {
  const [samples, projectRows, finishRows] = await Promise.all([
    listLibrarySamples(studioId, options.projectId ? { projectId: options.projectId, location: "with_client" } : {}),
    db.select({ id: projects.id, name: projects.name }).from(projects).where(eq(projects.studioId, studioId)).orderBy(desc(projects.updatedAt)).limit(200),
    db.select({ id: finishes.id, name: finishes.name, brand: finishes.brand }).from(finishes).where(eq(finishes.studioId, studioId)).orderBy(asc(finishes.name)).limit(500),
  ]);
  const events = await listSampleEvents(studioId, samples.map((s) => s.id));
  const cards: SampleCardView[] = samples.map((s) => ({
    id: s.id,
    name: s.name,
    label: s.label,
    location: s.location,
    notes: s.notes,
    finishId: s.finishId,
    finishName: s.finishName,
    swatch: s.finishSwatch,
    productId: s.productId,
    productName: s.productName,
    supplierName: s.supplierName,
    projectId: s.projectId,
    projectName: s.projectName,
    clientName: s.clientName,
    checkedOutOn: s.checkedOutAt ? studioToday(s.checkedOutAt) : null,
    dueBackOn: s.dueBackOn,
    history: (events.get(s.id) ?? []).map((e) => ({ id: e.id, action: e.action, projectName: e.projectName, dueBackOn: e.dueBackOn, note: e.note, by: e.by, when: when.format(e.at) })),
  }));
  return { cards, projects: projectRows, finishes: finishRows.map((f) => ({ id: f.id, name: [f.brand, f.name].filter(Boolean).join(" ") })), today: studioToday() };
}

import type { SiteVisitDraft } from "@/lib/ai/site-visit";
import { metresToMm } from "@/lib/validation/projects";
import type { VisitDraftForm, VisitDraftRoom } from "@/lib/validation/site-visits";
import type { RoomDimension } from "./measure";

// Turns a site visit draft into review form values, and a reviewed form into changes to the project.
// Pure, so it can be tested without a database.

const clip = (value: string | null | undefined, max: number) => (value ?? "").trim().slice(0, max);
const key = (name: string) => name.trim().toLowerCase();

function metres(value: number | null | undefined) {
  return value != null && Number.isFinite(value) && value >= 0.1 && value <= 100 ? String(Number(value.toFixed(3))) : "";
}

const dedupeLines = (lines: string[]) => {
  const seen = new Set<string>();
  return lines.map((l) => l.trim()).filter((l) => l && !seen.has(l.toLowerCase()) && seen.add(l.toLowerCase()));
};

export function draftFromVisit(
  draft: SiteVisitDraft,
  existingRooms: { id: string; name: string }[],
  measured: Map<string, Partial<Record<RoomDimension, number>>> = new Map(),
): VisitDraftForm {
  const byName = new Map(existingRooms.map((r) => [key(r.name), r]));
  const scope = dedupeLines(draft.scope);
  const constraints = dedupeLines([...draft.keep, ...draft.constraints]);
  const seenRooms = new Set<string>();
  const rooms: VisitDraftRoom[] = [];
  for (const r of draft.rooms.slice(0, 60)) {
    const name = clip(r.name, 80);
    if (name.length < 2 || seenRooms.has(key(name))) continue;
    seenRooms.add(key(name));
    const match = byName.get(key(name));
    const m = measured.get(key(name)) ?? {};
    const fromMm = (mm: number | undefined) => (mm == null ? "" : metres(mm / 1000));
    rooms.push({
      include: true,
      roomId: match?.id ?? "",
      name: match?.name ?? name,
      type: clip(r.type, 60),
      length: metres(r.lengthM) || fromMm(m.length),
      width: metres(r.widthM) || fromMm(m.width),
      height: metres(r.heightM) || fromMm(m.height),
      notes: clip(r.notes, 2000),
    });
  }
  return {
    summary: clip(draft.summary, 4000),
    includeBrief: Boolean(draft.briefAdditions.trim()),
    brief: clip(draft.briefAdditions, 10000),
    includeScope: scope.length > 0,
    scope: clip(scope.join("\n"), 10000),
    includeConstraints: constraints.length > 0,
    constraints: clip(constraints.join("\n"), 10000),
    rooms,
  };
}

const normalise = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Adds a paragraph to existing text, unless that text already says it. */
export function appendParagraph(current: string | null, addition: string, max = 10000) {
  const add = addition.trim();
  if (!add) return current;
  if (current && normalise(current).includes(normalise(add))) return current;
  return (current?.trim() ? `${current.trim()}\n\n${add}` : add).slice(0, max);
}

/** Adds lines to a one item per line list, skipping any already there. */
export function appendLines(current: string | null, additions: string, max = 10000) {
  const existing = (current ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const have = new Set(existing.map(normalise));
  const fresh = dedupeLines(additions.split("\n")).filter((l) => !have.has(normalise(l)));
  if (!fresh.length) return current;
  return [...existing, ...fresh].join("\n").slice(0, max);
}

/** The project's brief, scope and constraints after the accepted sections are added. Nothing is replaced. */
export function mergeBriefFields(current: { brief: string | null; scope: string | null; constraints: string | null }, form: VisitDraftForm) {
  return {
    brief: form.includeBrief ? appendParagraph(current.brief, form.brief) : current.brief,
    scope: form.includeScope ? appendLines(current.scope, form.scope) : current.scope,
    constraints: form.includeConstraints ? appendLines(current.constraints, form.constraints) : current.constraints,
  };
}

type ExistingRoom = { id: string; name: string; type: string | null; notes: string | null };
type RoomValues = { name: string; type: string | null; lengthMm: number | null; widthMm: number | null; heightMm: number | null; notes: string | null };

/**
 * Which rooms to create and which to update. A room matches an existing one by id, or else by name.
 * Updates only set sizes that were measured, fill the type if it was empty and add the notes, so nothing the
 * designer entered before is lost.
 */
export function planRoomChanges(existing: ExistingRoom[], rooms: VisitDraftRoom[]) {
  const byId = new Map(existing.map((r) => [r.id, r]));
  const byName = new Map(existing.map((r) => [key(r.name), r]));
  const create: RoomValues[] = [];
  const update: { id: string; values: Partial<RoomValues> }[] = [];
  const created = new Set<string>();

  for (const r of rooms) {
    if (!r.include) continue;
    const target = (r.roomId && byId.get(r.roomId)) || byName.get(key(r.name));
    const sizes = { lengthMm: metresToMm(r.length), widthMm: metresToMm(r.width), heightMm: metresToMm(r.height) };
    if (target) {
      const values: Partial<RoomValues> = {};
      for (const [k, v] of Object.entries(sizes) as [keyof typeof sizes, number | null][]) if (v != null) values[k] = v;
      if (!target.type && r.type) values.type = r.type;
      const notes = appendParagraph(target.notes, r.notes, 2000);
      if (notes !== target.notes) values.notes = notes;
      if (Object.keys(values).length) update.push({ id: target.id, values });
    } else if (!created.has(key(r.name))) {
      created.add(key(r.name));
      create.push({ name: r.name, type: r.type || null, ...sizes, notes: r.notes || null });
    }
  }
  return { create, update };
}

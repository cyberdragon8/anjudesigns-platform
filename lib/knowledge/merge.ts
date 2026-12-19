// Joining the two halves of a search: passages found by meaning (vector) and by words (full text). Pure, so the
// ranking is unit tested.
//
// Reciprocal rank fusion: each list adds 1 / (K + rank) for every passage in it, so a passage near the top of both
// lists wins. A small lift goes to passages whose title holds a searched word, and to the page the person is on.
// At most two passages are kept from any one record, so one long email thread cannot fill every place.

import type { KnowledgeHit } from "./types";

export const RRF_K = 60;
export const PER_SOURCE = 2;

export type MergeOptions = { limit?: number; query?: string; projectId?: string | null; perSource?: number };

const words = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);

export function mergeResults<T extends KnowledgeHit>(byMeaning: T[], byWords: T[], opts: MergeOptions = {}): T[] {
  const limit = opts.limit ?? 8;
  const perSource = opts.perSource ?? PER_SOURCE;
  const scores = new Map<string, { hit: T; score: number }>();
  const add = (list: T[]) =>
    list.forEach((hit, rank) => {
      const entry = scores.get(hit.id) ?? { hit, score: 0 };
      entry.score += 1 / (RRF_K + rank + 1);
      scores.set(hit.id, entry);
    });
  add(byMeaning);
  add(byWords);

  const terms = words(opts.query ?? "");
  for (const entry of scores.values()) {
    const title = entry.hit.title.toLowerCase();
    if (terms.length && terms.some((t) => title.includes(t))) entry.score += 0.004;
    if (opts.projectId && entry.hit.projectId === opts.projectId) entry.score += 0.003;
  }

  const sorted = [...scores.values()].sort((a, b) => b.score - a.score || a.hit.id.localeCompare(b.hit.id));
  const perRecord = new Map<string, number>();
  const out: T[] = [];
  for (const { hit } of sorted) {
    const key = `${hit.sourceType}:${hit.sourceId}`;
    const seen = perRecord.get(key) ?? 0;
    if (seen >= perSource) continue;
    perRecord.set(key, seen + 1);
    out.push(hit);
    if (out.length >= limit) break;
  }
  return out;
}

/** Words for the full text half, joined with OR so a question still matches passages holding some of its words. */
export function keywordQuery(text: string): string | null {
  const words = [
    ...new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 1),
    ),
  ].slice(0, 24);
  return words.length ? words.join(" | ") : null;
}

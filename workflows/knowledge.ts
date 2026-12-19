import { indexGroup } from "@/lib/knowledge/indexer";
import { allStudioIds, SOURCE_GROUPS } from "@/lib/knowledge/sources";

// Keeps the assistant's knowledge index complete. Nightly for every studio, and on demand for one studio from
// Settings (Rebuild Search Index). Each step reads one kind of record for one studio, so a large studio finishes
// even if it takes a while. Unchanged passages are skipped by hash, so a nightly run only embeds what changed,
// and the first run fills the index (the backfill).

async function studiosStep(studioId: string | null) {
  "use step";
  return studioId ? [studioId] : allStudioIds();
}

async function groupKeysStep() {
  "use step";
  return SOURCE_GROUPS.map((g) => g.key);
}

async function indexGroupStep(studioId: string, groupKey: string) {
  "use step";
  const group = SOURCE_GROUPS.find((g) => g.key === groupKey);
  if (!group) return null;
  return indexGroup(studioId, group);
}

export async function knowledgeSweepWorkflow(studioId: string | null) {
  "use workflow";
  const studios = await studiosStep(studioId);
  const keys = await groupKeysStep();
  let embedded = 0;
  let removed = 0;
  for (const id of studios) {
    for (const key of keys) {
      const result = await indexGroupStep(id, key);
      embedded += result?.embedded ?? 0;
      removed += result?.removed ?? 0;
    }
  }
  return { studios: studios.length, embedded, removed };
}

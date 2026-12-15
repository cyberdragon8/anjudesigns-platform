import { analyseItem } from "@/lib/inspiration/analysis";
import { copyProductImages, embedMissingProducts } from "@/lib/catalogue/upsert";
import { runExtraction } from "@/lib/documents/extraction";
import { listPendingItems } from "@/lib/inspiration/analysis";
import { runPlanExtraction } from "@/lib/plans/queries";
import { generateRender } from "@/lib/renders/generate";

// Background jobs as durable workflows. Each one survives a restart and is tracked, unlike work that
// is simply left running after a page responds. Each step does one piece of work and records its own outcome.

async function readDocumentStep(studioId: string, documentId: string) {
  "use step";
  await runExtraction(studioId, documentId);
}
export async function readDocumentWorkflow(studioId: string, documentId: string) {
  "use workflow";
  await readDocumentStep(studioId, documentId);
}

async function readPlanStep(studioId: string, planId: string) {
  "use step";
  await runPlanExtraction(studioId, planId);
}
export async function readPlanWorkflow(studioId: string, planId: string) {
  "use workflow";
  await readPlanStep(studioId, planId);
}

async function renderStep(studioId: string, renderId: string) {
  "use step";
  await generateRender(studioId, renderId);
}
export async function renderWorkflow(studioId: string, renderId: string) {
  "use workflow";
  await renderStep(studioId, renderId);
}

async function pendingImagesStep(studioId: string, projectId: string) {
  "use step";
  return listPendingItems(studioId, projectId, 60);
}
async function analyseImageStep(studioId: string, itemId: string) {
  "use step";
  await analyseItem(studioId, itemId);
}
// One step per image, a few at a time, so a large Pinterest board finishes even if it takes several minutes.
export async function analyseImagesWorkflow(studioId: string, projectId: string) {
  "use workflow";
  const ids = await pendingImagesStep(studioId, projectId);
  for (let i = 0; i < ids.length; i += 4) await Promise.all(ids.slice(i, i + 4).map((id) => analyseImageStep(studioId, id)));
  return { analysed: ids.length };
}

async function embedStep(studioId: string, supplierId: string | null) {
  "use step";
  return embedMissingProducts(studioId, supplierId, 100);
}
async function copyImagesStep(studioId: string, supplierId: string | null) {
  "use step";
  return copyProductImages(studioId, supplierId, 40);
}
// After products are added or changed: build style matching vectors and copy product images into our store.
export async function catalogueUpkeepWorkflow(studioId: string, supplierId: string | null) {
  "use workflow";
  for (let i = 0; i < 20; i++) if ((await embedStep(studioId, supplierId)) < 100) break;
  for (let i = 0; i < 60; i++) if ((await copyImagesStep(studioId, supplierId)) < 40) break;
}

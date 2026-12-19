import { getStepMetadata } from "workflow";
import { buildScheme, planBatch, type PieceNeed } from "@/lib/schemes/propose";
import { renderScheme } from "@/lib/schemes/render";
import { describeMissingLooks } from "@/lib/catalogue/looks";
import { analyseItem } from "@/lib/inspiration/analysis";
import { copyProductImages, embedMissingProducts } from "@/lib/catalogue/upsert";
import { runExtraction } from "@/lib/documents/extraction";
import { listPendingItems } from "@/lib/inspiration/analysis";
import { runPlanExtraction } from "@/lib/plans/queries";
import { generateRender } from "@/lib/renders/generate";
import { generatePanorama, pendingTourRooms } from "@/lib/tour/generate";
import { draftVisit, listUntranscribed, transcribeItem } from "@/lib/site-visits/process";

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

async function pendingTourRoomsStep(studioId: string, tourId: string, only: string[] | null) {
  "use step";
  const pending = await pendingTourRooms(studioId, tourId);
  return only ? pending.filter((id) => only.includes(id)) : pending;
}
async function panoramaStep(studioId: string, tourRoomId: string) {
  "use step";
  // Outside the job system (when it could not be reached and the work runs straight after the page responds) there
  // are no retries, so the first attempt is also the last.
  let last = true;
  try {
    const { attempt, maxAttempts } = getStepMetadata();
    last = attempt >= maxAttempts;
  } catch {
    last = true;
  }
  await generatePanorama(studioId, tourRoomId, last);
}
// Each room's picture takes about a minute. A failure is usually the image service being busy, so it is tried twice more.
panoramaStep.maxRetries = 2;
// Makes the 360 degree picture of each waiting room of a photo tour, one room per step, three at a time.
export async function photoTourWorkflow(studioId: string, tourId: string, only: string[] | null) {
  "use workflow";
  const ids = await pendingTourRoomsStep(studioId, tourId, only);
  for (let i = 0; i < ids.length; i += 3) await Promise.all(ids.slice(i, i + 3).map((id) => panoramaStep(studioId, id)));
  return { rooms: ids.length };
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
async function describeStep(studioId: string, supplierId: string | null) {
  "use step";
  return describeMissingLooks(studioId, supplierId, 40);
}
// After products are added or changed: build style matching vectors, copy product images into our store,
// then have AI describe each one from its photo so it can be proposed for rooms.
export async function catalogueUpkeepWorkflow(studioId: string, supplierId: string | null) {
  "use workflow";
  for (let i = 0; i < 20; i++) if ((await embedStep(studioId, supplierId)) < 100) break;
  for (let i = 0; i < 60; i++) if ((await copyImagesStep(studioId, supplierId)) < 40) break;
  for (let i = 0; i < 60; i++) if ((await describeStep(studioId, supplierId)) < 40) break;
}

async function planSchemesStep(studioId: string, batchId: string) {
  "use step";
  return planBatch(studioId, batchId);
}
async function buildSchemeStep(studioId: string, schemeId: string, needs: PieceNeed[], steer: string | null) {
  "use step";
  await buildScheme(studioId, schemeId, needs, steer);
}
async function renderSchemeStep(studioId: string, schemeId: string) {
  "use step";
  await renderScheme(studioId, schemeId);
}
// Proposes a batch of room schemes: plans the room and its directions once, then builds and renders each scheme.
export async function proposeSchemesWorkflow(studioId: string, batchId: string) {
  "use workflow";
  const { schemeIds, needs } = await planSchemesStep(studioId, batchId);
  await Promise.all(schemeIds.map((id) => buildSchemeStep(studioId, id, needs, null)));
  await Promise.all(schemeIds.map((id) => renderSchemeStep(studioId, id)));
  return { schemes: schemeIds.length };
}

// Re-picks the unlocked pieces of one scheme, with the designer's request, then renders it again.
export async function repickSchemeWorkflow(studioId: string, schemeId: string, needs: PieceNeed[], steer: string | null) {
  "use workflow";
  await buildSchemeStep(studioId, schemeId, needs, steer);
  await renderSchemeStep(studioId, schemeId);
}

async function untranscribedStep(studioId: string, visitId: string) {
  "use step";
  return listUntranscribed(studioId, visitId);
}
async function transcribeStep(studioId: string, itemId: string) {
  "use step";
  await transcribeItem(studioId, itemId);
}
async function draftVisitStep(studioId: string, visitId: string) {
  "use step";
  await draftVisit(studioId, visitId);
}
// After a site visit: transcribe each voice note, a few at a time, then draft the brief and rooms for review.
export async function siteVisitWorkflow(studioId: string, visitId: string) {
  "use workflow";
  const ids = await untranscribedStep(studioId, visitId);
  for (let i = 0; i < ids.length; i += 4) await Promise.all(ids.slice(i, i + 4).map((id) => transcribeStep(studioId, id)));
  await draftVisitStep(studioId, visitId);
  return { transcribed: ids.length };
}

import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { models } from "@/lib/ai/models";
import { renderRoom, type RenderImage } from "@/lib/ai/render-room";
import { db } from "@/lib/db";
import { products, renders, type RenderReference } from "@/lib/db/schema";
import { formatDimensions } from "@/lib/format";
import { sniffImage } from "@/lib/inspiration/image-type";
import { getStyleProfile } from "@/lib/inspiration/queries";
import { storeImage } from "@/lib/inspiration/store";
import { safeFetch } from "@/lib/net/safe-fetch";
import { getRoom } from "@/lib/projects/queries";
import { loadSchedule } from "@/lib/selection/queries";
import { readPrivateFile } from "@/lib/storage";
import { buildEditPrompt, buildRenderPrompt, MAX_REFERENCE_IMAGES, textThenImages, type RenderItem } from "./prompt";
import { readinessProblem, roomReadiness } from "./readiness";

// Every query takes the studio id and filters on it.

export function listRenders(studioId: string, projectId: string) {
  return db
    .select()
    .from(renders)
    .where(and(eq(renders.studioId, studioId), eq(renders.projectId, projectId)))
    .orderBy(desc(renders.createdAt));
}

export async function getRender(studioId: string, renderId: string) {
  const rows = await db.select().from(renders).where(and(eq(renders.studioId, studioId), eq(renders.id, renderId))).limit(1);
  return rows[0] ?? null;
}

const mm = (v: number | null) => (v ? `${v} mm` : null);

// Gathers everything for a render: the room, its style profile, the products selected for it and their images,
// then asks the image model and stores the result. Runs after the designer asks for a render.
export async function generateRender(studioId: string, renderId: string) {
  const where = and(eq(renders.studioId, studioId), eq(renders.id, renderId));
  try {
    const render = await getRender(studioId, renderId);
    if (!render || render.status !== "generating") return;
    const room = await getRoom(studioId, render.projectId, render.roomId);
    if (!room) throw new Error("Room no longer exists");

    const [roomProfile, projectProfile, schedule] = await Promise.all([getStyleProfile(studioId, render.projectId, room.id), getStyleProfile(studioId, render.projectId, null), loadSchedule(studioId, render.projectId)]);
    // Only products the studio can buy go into a render. A new render needs one for every item in the room.
    const slots = schedule.rooms.find((r) => r.id === room.id)?.slots ?? [];
    const readiness = roomReadiness(slots);
    if (!render.editOfPathname && !readiness.canRender) {
      await db.update(renders).set({ status: "failed", error: readinessProblem(readiness) }).where(where);
      return;
    }
    const chosen = readiness.ready.map(({ slotId, option }) => ({ slot: slots.find((x) => x.id === slotId)!, option }));
    const details = chosen.length
      ? await db
          .select({ id: products.id, materials: products.materials, colour: products.colour })
          .from(products)
          .where(and(eq(products.studioId, studioId), inArray(products.id, chosen.map((c) => c.option.productId))))
      : [];
    const detailById = new Map(details.map((d) => [d.id, d]));

    // Product pictures come from the supplier's site. Any that cannot be fetched are simply described in words.
    const fetched: (RenderImage | null)[] = [];
    for (const [i, { option }] of chosen.entries()) {
      let image: RenderImage | null = null;
      if (i < MAX_REFERENCE_IMAGES || chosen[i].slot.id === render.editSlotId) {
        try {
          // Our stored copy is used when there is one. Otherwise the picture is fetched from the supplier.
          const bytes = option.imageBlobPathname ? await readPrivateFile(option.imageBlobPathname) : option.imageUrl ? (await safeFetch(option.imageUrl, { maxBytes: 6 * 1024 * 1024, accept: "image/*", timeoutMs: 12000 })).body : null;
          const type = bytes ? sniffImage(bytes) : null;
          if (bytes && type && type.contentType !== "image/gif") image = { data: bytes, contentType: type.contentType };
        } catch {
          image = null;
        }
      }
      fetched.push(image);
    }

    const items: RenderItem[] = chosen.map(({ slot, option }, i) => ({
      slot: slot.name,
      quantity: slot.quantity,
      productName: option.productName,
      materials: detailById.get(option.productId)?.materials ?? null,
      colour: detailById.get(option.productId)?.colour ?? null,
      sizeText: [mm(option.widthMm) && `${mm(option.widthMm)} wide`, mm(option.depthMm) && `${mm(option.depthMm)} deep`, mm(option.heightMm) && `${mm(option.heightMm)} high`].filter(Boolean).join(", ") || null,
      hasImage: Boolean(fetched[i]),
    }));

    // Changing one item: the finished render and that product's picture go to the model, nothing else.
    if (render.editOfPathname && render.editOfContentType) {
      const index = chosen.findIndex((c) => c.slot.id === render.editSlotId);
      if (index < 0) throw new Error("The item to change no longer has a selected product");
      const item = items[index];
      const editPrompt = buildEditPrompt({ roomName: room.name, item, notes: render.notes });
      const editImages: RenderImage[] = [{ data: await readPrivateFile(render.editOfPathname), contentType: render.editOfContentType }];
      if (fetched[index]) editImages.push(fetched[index]!);
      const edited = await renderRoom(textThenImages(editPrompt, editImages.length), editImages);
      const saved = await storeImage(studioId, render.projectId, edited);
      await db
        .update(renders)
        .set({ status: "ready", prompt: editPrompt, model: models.render, references: [{ label: item.slot, productName: item.productName, supplierName: chosen[index].option.supplierName, used: Boolean(fetched[index]) }], resultPathname: saved.blobPathname, resultContentType: saved.contentType, error: null })
        .where(where);
      return;
    }

    const { prompt, parts } = buildRenderPrompt({ roomName: room.name, roomSize: formatDimensions(room.lengthMm, room.widthMm, room.heightMm), baseKind: render.baseKind, profile: (roomProfile ?? projectProfile)?.content ?? null, items, notes: render.notes });

    const images: RenderImage[] = [];
    if (render.baseKind !== "none") {
      if (!render.basePathname || !render.baseContentType) throw new Error("Starting image is missing");
      images.push({ data: await readPrivateFile(render.basePathname), contentType: render.baseContentType });
    }
    for (const image of fetched) if (image) images.push(image);

    const references: RenderReference[] = chosen.map(({ slot, option }, i) => ({ label: slot.name, productName: option.productName, supplierName: option.supplierName, used: Boolean(fetched[i]) }));
    const picture = await renderRoom(parts, images);
    const stored = await storeImage(studioId, render.projectId, picture);
    await db.update(renders).set({ status: "ready", prompt, model: models.render, references, resultPathname: stored.blobPathname, resultContentType: stored.contentType, error: null }).where(where);
  } catch (error) {
    console.error("Render failed", renderId, error);
    await db.update(renders).set({ status: "failed", error: "The render could not be made. Try again in a moment." }).where(where);
  }
}

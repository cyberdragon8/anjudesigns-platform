import "server-only";
import { fileSlug, headingFont, loadBranding } from "@/lib/documents/pdf-kit";
import { formatTimestamp } from "@/lib/format";
import { scheduleTypeLabels, scheduleTypeTitles, type ScheduleType } from "@/lib/selection/schedule-types";
import { copyLabels, shapeSchedule, type PdfColumn, type ScheduleCopy } from "./build";
import { loadLineImages, loadScheduleLines } from "./load";
import { renderSchedulePdf } from "./pdf";

// Builds a schedule PDF and the download response. Callers have already checked who may have which copy.
export async function scheduleResponse(input: {
  requestUrl: string;
  studio: { id: string; name: string };
  project: { id: string; name: string };
  clientName: string | null;
  copy: ScheduleCopy;
  showSuppliers?: boolean;
  room?: { id: string; name: string } | null;
  // Limits the schedule to these rooms, for a presentation that shows only some of them.
  onlyRooms?: Set<string> | null;
  // False leaves client prices off. The optional columns to include, or null for all. One schedule only. A cover page.
  prices?: boolean;
  columns?: PdfColumn[] | null;
  scheduleType?: ScheduleType | null;
  cover?: boolean;
}): Promise<Response> {
  const { lines, images: sources } = await loadScheduleLines(input.studio.id, input.project.id);
  const scoped = input.onlyRooms ? lines.filter((l) => input.onlyRooms!.has(l.roomId)) : lines;
  const doc = shapeSchedule(scoped, { copy: input.copy, showSuppliers: input.showSuppliers, roomId: input.room?.id ?? null, prices: input.prices, columns: input.columns, scheduleType: input.scheduleType ?? null });
  const [images, branding] = await Promise.all([loadLineImages(doc.rooms.flatMap((r) => r.lines.map((l) => l.productId)), sources), loadBranding(input.studio.id, input.requestUrl)]);
  const pdf = await renderSchedulePdf({
    doc,
    projectName: input.project.name,
    roomName: input.room?.name ?? null,
    clientName: input.clientName,
    studioName: input.studio.name,
    dateText: formatTimestamp(new Date()),
    branding,
    headingFont: headingFont(),
    images,
    cover: input.cover ?? false,
    scheduleTitle: input.scheduleType ? scheduleTypeTitles[input.scheduleType] : null,
  });
  const filename = [fileSlug(input.project.name, "Project"), input.room ? fileSlug(input.room.name, "Room") : null, input.scheduleType ? scheduleTypeLabels[input.scheduleType] : null, "Schedule", fileSlug(copyLabels[input.copy], "Copy")].filter(Boolean).join("-");
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}.pdf"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

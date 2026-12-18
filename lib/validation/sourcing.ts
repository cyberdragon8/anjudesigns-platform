import { z } from "zod";
import { accessKinds } from "@/lib/sourcing/fit";
import { sampleActions } from "@/lib/sourcing/sample-library";

// Shared by the forms and the server actions for Fit Check, favourites, room templates and the sample library.

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-AU")} characters`);
const optionalId = (message: string) => z.string().refine((v) => v === "" || z.uuid().safeParse(v).success, message);
const optionalDay = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), "Choose a date, or leave it empty");

// Sizes are typed in millimetres, the unit on a tape measure and a supplier's spec sheet.
const mmText = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{2,5}$/.test(v) && Number(v) >= 100 && Number(v) <= 20000), "Enter millimetres between 100 and 20,000, like 820");
export const parseMm = (v: string) => (v.trim() === "" ? null : Number(v));

// ----- Fit Check -----

export const accessPointSchema = z
  .object({
    kind: z.enum(accessKinds, "Choose what kind of opening this is"),
    label: z.string().trim().min(2, "Name it, like Front Door").max(60, "Keep the name under 60 characters"),
    roomId: optionalId("Choose a room from the list"),
    widthMm: mmText,
    heightMm: mmText,
    depthMm: mmText,
    diagonalMm: mmText,
    turnMm: mmText,
    notes: text(500),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "ceiling") {
      if (!v.heightMm) ctx.addIssue({ code: "custom", path: ["heightMm"], message: "Enter the ceiling height" });
    } else if (!v.widthMm) {
      ctx.addIssue({ code: "custom", path: ["widthMm"], message: v.kind === "door" ? "Enter the door width" : v.kind === "lift" ? "Enter the lift door width" : "Enter the width" });
    }
  });
export type AccessPointInput = z.infer<typeof accessPointSchema>;
export const emptyAccessPoint: AccessPointInput = { kind: "door", label: "", roomId: "", widthMm: "", heightMm: "", depthMm: "", diagonalMm: "", turnMm: "", notes: "" };

/** Which size fields each kind of opening uses, with the label each is shown under. */
export const accessFields: Record<AccessPointInput["kind"], { name: "widthMm" | "heightMm" | "depthMm" | "diagonalMm" | "turnMm"; label: string; hint?: string }[]> = {
  door: [
    { name: "widthMm", label: "Door Width (mm)", hint: "The clear opening, door open" },
    { name: "heightMm", label: "Door Height (mm)" },
  ],
  hallway: [
    { name: "widthMm", label: "Hallway Width (mm)", hint: "At its narrowest" },
    { name: "heightMm", label: "Headroom (mm)", hint: "Leave empty to use the ceiling height" },
  ],
  stair: [
    { name: "widthMm", label: "Stair Width (mm)", hint: "Between the wall and the rail" },
    { name: "heightMm", label: "Headroom (mm)" },
    { name: "turnMm", label: "Landing Depth at the Turn (mm)", hint: "Leave empty for a straight stair" },
  ],
  lift: [
    { name: "widthMm", label: "Lift Door Width (mm)" },
    { name: "heightMm", label: "Lift Door Height (mm)" },
    { name: "depthMm", label: "Lift Depth (mm)", hint: "Door to back wall" },
    { name: "diagonalMm", label: "Lift Diagonal (mm)", hint: "Floor corner to the opposite top corner" },
  ],
  ceiling: [{ name: "heightMm", label: "Ceiling Height (mm)" }],
};

export const MAX_ACCESS_PHOTOS = 6;

// ----- Favourites -----

export const collectionSchema = z.object({ name: z.string().trim().min(2, "Name the collection, like Go-To Sofas").max(60, "Keep the name under 60 characters") });
export type CollectionInput = z.infer<typeof collectionSchema>;

// ----- Room templates -----

export const templateSchema = z.object({
  name: z.string().trim().min(2, "Name the template, like Coastal Master Bedroom").max(80, "Keep the name under 80 characters"),
  roomType: text(40),
  styleTags: text(200),
  description: text(600),
});
export type TemplateInput = z.infer<typeof templateSchema>;

export const applyTemplateSchema = z.object({ projectId: z.uuid("Choose a project"), roomId: z.uuid("Choose a room") });
export type ApplyTemplateInput = z.infer<typeof applyTemplateSchema>;

// ----- Sample library -----

export const librarySampleSchema = z.object({
  name: z.string().trim().min(2, "Say what the sample is, like Oatmeal Linen Cutting").max(160, "Keep this under 160 characters"),
  label: z
    .string()
    .trim()
    .max(16, "Keep the label under 16 characters")
    .refine((v) => v === "" || /^[A-Za-z0-9][A-Za-z0-9 .-]*$/.test(v), "Use letters, numbers, dots and hyphens"),
  finishId: optionalId("Choose a finish from the list"),
  notes: text(1000),
});
export type LibrarySampleInput = z.infer<typeof librarySampleSchema>;
export const emptyLibrarySample: LibrarySampleInput = { name: "", label: "", finishId: "", notes: "" };

export const sampleMoveSchema = z
  .object({
    action: z.enum(sampleActions),
    projectId: optionalId("Choose a project from the list"),
    dueBackOn: optionalDay,
    note: text(300),
  })
  .refine((v) => v.action !== "check_out" || v.projectId !== "", { path: ["projectId"], message: "Choose the project the client belongs to" });
export type SampleMoveInput = z.infer<typeof sampleMoveSchema>;

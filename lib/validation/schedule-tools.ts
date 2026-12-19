import { z } from "zod";
import { parseMilli } from "@/lib/pricing/components";
import { moneyText } from "./projects";

// What is typed for a component of a finished item. Shared by the form and the server.
export const componentKinds = ["fabric", "frame", "hardware", "finish", "other"] as const;
export type ComponentKind = (typeof componentKinds)[number];
export const componentKindLabels: Record<ComponentKind, string> = { fabric: "Fabric", frame: "Frame", hardware: "Hardware", finish: "Custom Finish", other: "Other" };
export const componentUnits = ["each", "m", "m2", "set", "hour"] as const;
export const componentUnitLabels: Record<(typeof componentUnits)[number], string> = { each: "Each", m: "Metres", m2: "Square Metres", set: "Sets", hour: "Hours" };

export const componentSchema = z.object({
  name: z.string().trim().min(2, "Name the component, like Upholstery Fabric").max(80, "Keep the name under 80 characters"),
  kind: z.enum(componentKinds, "Choose what kind of component this is"),
  quantity: z.string().trim().refine((v) => parseMilli(v) != null, "Enter how much one finished item needs, like 2.5"),
  unit: z.enum(componentUnits, "Choose a unit"),
  // What one unit costs the studio, including GST. Empty uses the linked product's trade cost.
  unitCost: moneyText,
  // The catalogue product it is, or empty.
  variantId: z.string().trim().refine((v) => v === "" || z.uuid().safeParse(v).success, "Choose a product from the search"),
});
export type ComponentInput = z.infer<typeof componentSchema>;

export const makingCostSchema = z.object({ makingCost: moneyText });
export type MakingCostInput = z.infer<typeof makingCostSchema>;

export const roomQuantitiesSchema = z.array(z.object({ roomId: z.uuid(), quantity: z.number().int().min(0).max(200) })).min(1).max(100);

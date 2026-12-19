import { z } from "zod";
import { isItemCategory, isScheduleType } from "@/lib/selection/schedule-types";
import { moneyText } from "./projects";

export const slotSchema = z.object({
  name: z.string().trim().min(2, "Enter what is needed, like Sofa").max(80, "Keep the name under 80 characters"),
  searchTerms: z.string().trim().max(120, "Keep this under 120 characters"),
  quantity: z.string().trim().refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 200, "Enter a quantity between 1 and 200"),
  notes: z.string().trim().max(500, "Keep the note under 500 characters"),
  // Optional exact client price for one, including GST.
  clientPrice: moneyText,
  // Which schedule the item is on, what kind of thing it is, its document code and its revision.
  scheduleType: z.string().trim().refine((v): boolean => v === "" || isScheduleType(v), "Choose a schedule from the list").optional(),
  category: z.string().trim().refine((v): boolean => v === "" || isItemCategory(v), "Choose a category from the list").optional(),
  docCode: z.string().trim().max(20, "Keep the code under 20 characters").optional(),
  revision: z.string().trim().max(10, "Keep the revision under 10 characters").optional(),
  // Specification and custom field values as typed, keyed by the field's key with its dots written as two underscores.
  custom: z.record(z.string(), z.string().max(400)).optional(),
});

// Field keys contain dots, which forms read as nesting, so they are written with two underscores in a form.
export const customFormKey = (fieldKey: string) => fieldKey.replaceAll(".", "__");
export const customFieldKey = (formKey: string) => formKey.replaceAll("__", ".");
// How many of one item, when it is changed on its own from the schedule table.
export const quantitySchema = z.number().int().min(1).max(200);

export type SlotInput = z.infer<typeof slotSchema>;

export const suggestedSlotsSchema = z
  .array(z.object({ name: z.string().trim().min(2).max(80), quantity: z.number().int().min(1).max(200), searchTerms: z.string().trim().max(120) }))
  .min(1, "Tick at least one item to add")
  .max(12);

export const minFitOptions = [
  { value: "0", label: "Any Style Fit" },
  { value: "50", label: "50 or Higher" },
  { value: "60", label: "60 or Higher" },
  { value: "70", label: "70 or Higher" },
  { value: "80", label: "80 or Higher" },
] as const;
export const minFitSchema = z.enum(["0", "50", "60", "70", "80"], "Choose a minimum style fit");

export const catalogueSearchSchema = z.object({ q: z.string().trim().min(2, "Type at least 2 letters to search").max(100, "Keep the search under 100 characters") });

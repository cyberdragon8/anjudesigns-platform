// The schedules a project can hold, and the kinds of item that carry their own specification fields.
// Pure data, shared by the page, the forms, the PDF and the Excel export.

export const scheduleTypes = ["ffe", "finishes", "lighting", "joinery"] as const;
export type ScheduleType = (typeof scheduleTypes)[number];

export const scheduleTypeLabels: Record<ScheduleType, string> = { ffe: "Furniture", finishes: "Finishes", lighting: "Lighting", joinery: "Joinery" };
export const scheduleTypeTitles: Record<ScheduleType, string> = { ffe: "Furniture and Fittings Schedule", finishes: "Finishes Schedule", lighting: "Lighting Schedule", joinery: "Joinery Schedule" };
// The letters an item's document code starts with, such as FF-01.
export const scheduleTypePrefixes: Record<ScheduleType, string> = { ffe: "FF", finishes: "FN", lighting: "LT", joinery: "JN" };

export const isScheduleType = (value: unknown): value is ScheduleType => typeof value === "string" && (scheduleTypes as readonly string[]).includes(value);
export const asScheduleType = (value: unknown): ScheduleType => (isScheduleType(value) ? value : "ffe");

export const itemCategories = ["furniture", "lighting", "fabric", "rug", "finish", "joinery", "window", "accessory"] as const;
export type ItemCategory = (typeof itemCategories)[number];
export const categoryLabels: Record<ItemCategory, string> = { furniture: "Furniture", lighting: "Lighting", fabric: "Fabric", rug: "Rug", finish: "Finish", joinery: "Joinery", window: "Window Treatment", accessory: "Accessory" };
// A category with its own prefix is numbered on its own. The rest take their schedule's prefix.
export const categoryPrefixes: Partial<Record<ItemCategory, string>> = { lighting: "LT", fabric: "FB", rug: "RG", window: "WT", accessory: "AC" };

export const isItemCategory = (value: unknown): value is ItemCategory => typeof value === "string" && (itemCategories as readonly string[]).includes(value);
export const categoryLabel = (value: string | null | undefined) => (isItemCategory(value) ? categoryLabels[value] : null);

// The category a new item starts with on each schedule.
export const defaultCategory: Record<ScheduleType, ItemCategory | null> = { ffe: null, finishes: "finish", lighting: "lighting", joinery: "joinery" };

/** The prefix an item's code takes: its category's own, or else its schedule's. */
export function codePrefix(input: { scheduleType: string | null | undefined; category: string | null | undefined }): string {
  const own = isItemCategory(input.category) ? categoryPrefixes[input.category] : undefined;
  return own ?? scheduleTypePrefixes[asScheduleType(input.scheduleType)];
}

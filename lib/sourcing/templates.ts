// The pure parts of room templates: turning a room's items into a template, and working out what applying a
// template to another room adds, and what it has to skip because a product can no longer be bought.

export type TemplateItem = { name: string; searchTerms: string | null; quantity: number; notes: string | null; variantId: string | null; productName: string | null };

export type RoomSlotForTemplate = { name: string; searchTerms: string | null; quantity: number; notes: string | null; selected: { variantId: string; productName: string } | null };

export const TEMPLATE_MAX_ITEMS = 60;

/** A room's items as template items, in the room's order. The selected product is kept, other options are not. */
export function templateFromRoom(slots: RoomSlotForTemplate[]): TemplateItem[] {
  return slots.slice(0, TEMPLATE_MAX_ITEMS).map((s) => ({ name: s.name, searchTerms: s.searchTerms, quantity: s.quantity, notes: s.notes, variantId: s.selected?.variantId ?? null, productName: s.selected?.productName ?? null }));
}

export type SchemePieceForTemplate = { name: string; quantity: number; variantId: string | null; productName: string | null; reason: string | null };

/** A scheme's pieces as template items. */
export function templateFromScheme(pieces: SchemePieceForTemplate[]): TemplateItem[] {
  return pieces.slice(0, TEMPLATE_MAX_ITEMS).map((p) => ({ name: p.name, searchTerms: null, quantity: p.quantity, notes: null, variantId: p.variantId, productName: p.productName }));
}

/** What is known today about a product a template names. Missing from the map means it has been removed. */
export type VariantAvailability = { variantId: string; productId: string; productName: string; discontinued: boolean; available: boolean; priced: boolean };

export type ApplyAction =
  // A new item is added to the room, with the product as its selected option when there is one.
  | { type: "add"; item: TemplateItem; slotName: string; variantId: string | null }
  // The room already has an item of this name, so the product is added to it as an option and nothing is replaced.
  | { type: "option"; item: TemplateItem; slotName: string; existingSlotId: string; variantId: string }
  // The room already has this item and the template names no product for it, so there is nothing to add.
  | { type: "kept"; item: TemplateItem; slotName: string; existingSlotId: string }
  // The product can no longer be bought. The item is still added, without it, and similar products are suggested.
  | { type: "skipped"; item: TemplateItem; slotName: string; existingSlotId: string | null; reason: SkipReason; productId: string | null };

export type SkipReason = "removed" | "discontinued" | "out_of_stock" | "no_price";
export const skipReasonText: Record<SkipReason, string> = {
  removed: "no longer in the catalogue",
  discontinued: "no longer listed by the supplier",
  out_of_stock: "out of stock",
  no_price: "has no price",
};

const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Plans applying a template to a room. Nothing already in the room is removed or replaced:
 * an item the room does not have is added, and an item it already has gains the product as one more option.
 * A product that is discontinued, out of stock, unpriced or gone is flagged and skipped.
 */
export function planTemplateApply(items: TemplateItem[], existing: { id: string; name: string }[], availability: Map<string, VariantAvailability>): ApplyAction[] {
  const byName = new Map(existing.map((s) => [key(s.name), s.id]));
  const used = new Set<string>();
  return items.map((item): ApplyAction => {
    // Two template items with the same name, such as two different lamps, do not collapse into one item.
    const base = key(item.name);
    const repeat = used.has(base);
    used.add(base);
    const existingSlotId = repeat ? null : (byName.get(base) ?? null);
    const slotName = item.name.trim();
    if (!item.variantId) {
      // The template named a product that has since been deleted outright.
      if (item.productName) return { type: "skipped", item, slotName, existingSlotId, reason: "removed", productId: null };
      return existingSlotId ? { type: "kept", item, slotName, existingSlotId } : { type: "add", item, slotName, variantId: null };
    }
    const now = availability.get(item.variantId);
    const reason: SkipReason | null = !now ? "removed" : now.discontinued ? "discontinued" : !now.available ? "out_of_stock" : !now.priced ? "no_price" : null;
    if (reason) return { type: "skipped", item, slotName, existingSlotId, reason, productId: now?.productId ?? null };
    return existingSlotId ? { type: "option", item, slotName, existingSlotId, variantId: item.variantId } : { type: "add", item, slotName, variantId: item.variantId };
  });
}

/** Whether a planned action leaves the room with something new to write. */
export const createsSlot = (a: ApplyAction) => a.type === "add" || (a.type === "skipped" && a.existingSlotId === null);

export type ApplySummary = { added: number; options: number; skipped: number; kept: number };

export function summariseApply(actions: ApplyAction[]): ApplySummary {
  return { added: actions.filter((a) => a.type === "add").length, options: actions.filter((a) => a.type === "option").length, skipped: actions.filter((a) => a.type === "skipped").length, kept: actions.filter((a) => a.type === "kept").length };
}

/** Style tags typed as a comma separated list, tidied. */
export const parseStyleTags = (value: string) =>
  [...new Set(value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 8).map((t) => t.slice(0, 30));

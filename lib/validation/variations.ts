import { z } from "zod";
import { parseMoney } from "@/lib/pricing/money";
import { parseDuration } from "@/lib/time/burn";
import type { LineKind, VariationLine } from "@/lib/variations/totals";

// Checked in the browser as the form is filled in, and again on the server with the same rules.

const optionalId = z.string().refine((v) => v === "" || z.uuid().safeParse(v).success, "That item is no longer on the schedule");

// An amount that may be a credit: "250", "-250" or "-$250.50". Returns signed cents, or null.
export function parseSignedMoney(value: string): number | null {
  const text = value.trim();
  const negative = text.startsWith("-");
  const cents = parseMoney(negative ? text.slice(1) : text);
  return cents === null ? null : negative ? -cents : cents;
}

export const variationLineSchema = z
  .object({
    kind: z.enum(["item_removed", "item_added", "design_hours", "other"] satisfies [LineKind, ...LineKind[]], "Choose the kind of line"),
    description: z.string().trim().min(2, "Describe this line").max(300, "Keep this under 300 characters"),
    quantity: z.string().trim(),
    // Items: the client's price for one, including GST. Other: the amount before GST, with a minus for a credit.
    amount: z.string().trim(),
    hours: z.string().trim(),
    slotId: optionalId,
    roomId: optionalId,
    variantId: optionalId,
  })
  .superRefine((line, ctx) => {
    if (line.kind === "design_hours") {
      if (parseDuration(line.hours) === null) ctx.addIssue({ code: "custom", path: ["hours"], message: "Enter the time as hours like 1.5, or as 1:30" });
      return;
    }
    if (line.kind === "other") {
      const cents = parseSignedMoney(line.amount);
      if (cents === null || cents === 0) ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter an amount such as 250, or -250 for a credit" });
      return;
    }
    if (!/^\d{1,3}$/.test(line.quantity) || Number(line.quantity) < 1 || Number(line.quantity) > 200) ctx.addIssue({ code: "custom", path: ["quantity"], message: "Enter a quantity from 1 to 200" });
    if (parseMoney(line.amount) === null) ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter the client's price for one, such as 1450" });
  });
export type VariationLineInput = z.infer<typeof variationLineSchema>;

export const variationSchema = z.object({
  title: z.string().trim().min(2, "Give the variation a short title").max(120, "Keep the title under 120 characters"),
  reason: z.string().trim().min(2, "Say why the change is being made").max(2000, "Keep the reason under 2,000 characters"),
  lines: z.array(variationLineSchema).min(1, "Add at least one line").max(40, "A variation can have up to 40 lines"),
});
export type VariationInput = z.infer<typeof variationSchema>;

export const decisionNoteSchema = z.object({ note: z.string().trim().min(2, "Say how the client approved, such as by phone on Tuesday").max(300, "Keep this under 300 characters") });
export type DecisionNoteInput = z.infer<typeof decisionNoteSchema>;

export const emptyLine = (kind: LineKind = "other"): VariationLineInput => ({ kind, description: "", quantity: "1", amount: "", hours: "", slotId: "", roomId: "", variantId: "" });

// A line as the sums need it, from a line as it is typed. The hourly rate comes from the project, never the form.
// Trade cost is left empty here: the server looks it up, and the browser is only given it for people who may see it.
export function lineFromInput(line: VariationLineInput, hourlyRateCents: number): VariationLine {
  const item = line.kind === "item_removed" || line.kind === "item_added";
  return {
    kind: line.kind,
    description: line.description,
    quantity: item ? Math.max(1, Math.min(200, Math.round(Number(line.quantity)) || 1)) : 1,
    unitCents: item ? (parseMoney(line.amount) ?? 0) : line.kind === "other" ? (parseSignedMoney(line.amount) ?? 0) : 0,
    minutes: line.kind === "design_hours" ? parseDuration(line.hours) : null,
    rateCents: line.kind === "design_hours" ? hourlyRateCents : null,
    unitCostCents: null,
  };
}

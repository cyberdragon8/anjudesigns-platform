import type { BriefExtraction } from "@/lib/ai/extract-brief";
import { dollarsToCents, MAX_CENTS, moneyInputValue } from "@/lib/pricing/money";
import type { DraftInput } from "@/lib/validation/projects";

const clip = (value: string | null | undefined, max: number) => (value ?? "").trim().slice(0, max);
const isoDate = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "");

function money(dollars: number | null) {
  if (dollars == null || !Number.isFinite(dollars) || dollars < 0) return "";
  const cents = dollarsToCents(dollars);
  return cents <= MAX_CENTS ? moneyInputValue(cents) : "";
}

function metres(value: number | null) {
  return value != null && Number.isFinite(value) && value >= 0.1 && value <= 100 ? String(Number(value.toFixed(3))) : "";
}

// Turns the model's output into form values the designer can edit. Anything out of range becomes empty rather than invalid.
export function draftFromExtraction(extracted: BriefExtraction, fallbackName: string): DraftInput {
  const emailOk = extracted.clientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(extracted.clientEmail);
  const phoneOk = extracted.clientPhone && /^[+()\d\s-]{6,20}$/.test(extracted.clientPhone);
  return {
    name: clip(extracted.projectName, 120) || fallbackName,
    clientName: clip(extracted.clientName, 120),
    clientEmail: emailOk ? clip(extracted.clientEmail, 254) : "",
    clientPhone: phoneOk ? clip(extracted.clientPhone, 20) : "",
    siteAddress: clip(extracted.siteAddress, 300),
    budget: money(extracted.budget.totalAud),
    gstInclusive: extracted.budget.gstInclusive ?? true,
    startDate: isoDate(extracted.timeline.startDate),
    targetDate: isoDate(extracted.timeline.targetDate),
    brief: clip(extracted.summary, 10000),
    scope: clip(extracted.scope.join("\n"), 10000),
    constraints: clip(extracted.constraints.join("\n"), 10000),
    rooms: extracted.rooms.slice(0, 60).map((r) => ({
      include: true,
      name: clip(r.name, 80) || "Room",
      type: clip(r.type, 60),
      length: metres(r.lengthM),
      width: metres(r.widthM),
      height: metres(r.heightM),
      budget: money(r.budgetAud),
      notes: clip(r.notes, 2000),
    })),
  };
}

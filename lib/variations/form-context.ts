import "server-only";
import { getFinanceSettings } from "@/lib/finance/queries";
import { projectSchedule } from "@/lib/projects/workspace";
import { getFeeSettings } from "@/lib/time/queries";
import { scheduleChoices } from "./choices";
import { latestDecisions, orderedSlots } from "./queries";

// Everything the variation form needs about a project: what can be pulled from the schedule, the hourly rate,
// and the budget figures. Trade costs are included only for people who may see them.
export async function variationFormContext(studioId: string, project: { id: string; budgetCents: number | null; gstInclusive: boolean }, canSeeCosts: boolean) {
  const [schedule, decisions, ordered, fee, finance] = await Promise.all([projectSchedule(studioId, project.id), latestDecisions(studioId, project.id), orderedSlots(studioId, project.id), getFeeSettings(studioId, project.id), getFinanceSettings(studioId)]);
  const costs: Record<string, number | null> = {};
  if (canSeeCosts) for (const room of schedule.rooms) for (const slot of room.slots) for (const option of slot.options) costs[`${slot.id}:${option.variantId}`] = option.figures.costCents;
  return {
    schedule,
    choices: scheduleChoices(schedule.rooms, decisions, ordered),
    ordered,
    hourlyRateCents: fee.hourlyRateCents,
    gstRegistered: finance.gstRegistered,
    budget: { budgetCents: project.budgetCents, gstInclusive: project.gstInclusive, selectedCents: project.gstInclusive ? schedule.totals.sellCents : schedule.totals.sellExGstCents },
    costs: canSeeCosts ? costs : undefined,
  };
}

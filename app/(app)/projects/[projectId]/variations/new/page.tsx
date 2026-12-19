import type { Metadata } from "next";
import { z } from "zod";
import { SectionHeader } from "@/components/shell/page-header";
import { Panel, Pill } from "@/components/ui/panel";
import { VariationForm } from "@/components/variations/variation-forms";
import { can } from "@/lib/auth/permissions";
import { formatMoney, moneyInputValue } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import type { VariationInput } from "@/lib/validation/variations";
import { changeFromSchedule, prefillFromChange } from "@/lib/variations/choices";
import { variationFormContext } from "@/lib/variations/form-context";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Raise a Variation" };

const uuid = z.uuid();

export default async function NewVariationPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ slot?: string; to?: string }> }) {
  const { ctx, project } = await loadProject(params);
  const { slot, to } = await searchParams;
  const canSeeCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const context = await variationFormContext(ctx.studio.id, project, canSeeCosts);

  // Arriving from Selections with an approved item about to be swapped or removed: the lines are filled in.
  const change = slot && uuid.safeParse(slot).success ? changeFromSchedule(context.schedule.rooms, slot, to && uuid.safeParse(to).success ? to : null) : null;
  const prefill = change ? prefillFromChange(change) : null;
  const initial: VariationInput = {
    title: prefill?.title ?? "",
    reason: "",
    lines: (prefill?.lines ?? []).map((l) => ({ kind: l.kind, description: l.description, quantity: String(l.quantity), amount: moneyInputValue(l.unitCents), hours: "", slotId: l.slotId ?? "", roomId: l.roomId ?? "", variantId: l.variantId ?? "" })),
  };
  const ordered = change ? context.ordered.has(change.slotId) : false;

  return (
    <>
      <SectionHeader title="Raise a Variation" intro="Say what is changing and why. It is saved as a draft for you to check, then you send it to the client to approve." route="/projects/[projectId]/variations/new" back={{ href: `/projects/${project.id}/variations`, label: "Variations" }} />
      {change ? (
        <p role="status" className="mb-4 flex max-w-3xl flex-wrap items-baseline gap-x-2 gap-y-1 rounded-xl bg-card px-4 py-3 text-sm shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          <Pill tone="brand">From Selections</Pill>
          <span>
            {change.change === "swap" ? `Swapping ${change.from.product} for ${change.to.product}` : `Removing ${change.from.product}`} in {change.roomName}. The lines below are filled in from the schedule. Nothing changes there until the client approves.
          </span>
          {ordered ? <span className="font-medium text-destructive">This item is already on a purchase order that has been sent.</span> : null}
        </p>
      ) : null}
      <Panel as="div" className="rise" title="Variation Details" description={`Extra design hours are charged at ${formatMoney(context.hourlyRateCents)} an hour${context.gstRegistered ? " plus GST" : ""}, the rate set on this project's Time tab.`}>
        <VariationForm projectId={project.id} initial={initial} choices={context.choices} hourlyRateCents={context.hourlyRateCents} gstRegistered={context.gstRegistered} budget={context.budget} costs={context.costs} />
      </Panel>
    </>
  );
}

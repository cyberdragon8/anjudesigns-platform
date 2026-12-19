// Pure logic shared by the deck, the builder and the server actions. No database, no server-only imports,
// so it can be unit tested and run in the browser.

export type Shown = { variantId: string | null; product: string | null; priceCents: number | null };
export type Change = { before: { product: string | null; priceCents: number | null }; now: { product: string; priceCents: number | null } };

// Has the item the client approved been swapped or repriced since? Compares what was recorded when the client
// decided with what the slot shows now. Decisions recorded before snapshots existed carry no variant, so they
// are never flagged. Only approvals are compared: after a request for changes, a change is expected.
export function changeSinceApproval(decision: { decision: "approved" | "declined"; snapshot: Shown | null } | null, current: { variantId: string; product: string; priceCents: number | null }): Change | null {
  if (!decision || decision.decision !== "approved" || !decision.snapshot?.variantId) return null;
  const { snapshot } = decision;
  if (snapshot.variantId === current.variantId && (snapshot.priceCents ?? null) === (current.priceCents ?? null)) return null;
  return { before: { product: snapshot.product, priceCents: snapshot.priceCents ?? null }, now: { product: current.product, priceCents: current.priceCents ?? null } };
}

// Something on a screen the client can approve: a moodboard, a render, or one item in a room.
export type Target = { screen: number; sectionId: string; slotId: string | null; label: string; state: "approved" | "declined" | "waiting"; changed: boolean; variantId: string | null; priceCents: number | null };

type SectionLike =
  | { id: string; kind: "note"; title: string }
  | { id: string; kind: "tour"; title: string }
  | { id: string; kind: "walkthrough"; title: string }
  | { id: string; kind: "moodboard"; title: string; decision: { decision: "approved" | "declined" } | null }
  | { id: string; kind: "render"; title: string; renderId: string | null; decision: { decision: "approved" | "declined" } | null }
  | { id: string; kind: "items"; title: string; items: { slotId: string; name: string; variantId: string; priceCents: number | null; decision: { decision: "approved" | "declined" } | null; change: Change | null }[] };

// Every decision the client is asked for, in the order they see them. Screen 1 is the opening screen,
// so the first section is screen 2. An item approved before it was swapped or repriced counts as waiting,
// because what the client approved is no longer what is shown.
export function decisionTargets(sections: SectionLike[]): Target[] {
  return sections.flatMap((s, i): Target[] => {
    const screen = i + 2;
    // A note, the photo tour and the walkthrough are to look at, not to approve.
    if (s.kind === "note" || s.kind === "tour" || s.kind === "walkthrough") return [];
    if (s.kind === "items") {
      return s.items.map((item) => ({
        screen,
        sectionId: s.id,
        slotId: item.slotId,
        label: `${item.name}, ${s.title}`,
        state: item.change ? "waiting" : (item.decision?.decision ?? "waiting"),
        changed: Boolean(item.change),
        variantId: item.variantId,
        priceCents: item.priceCents,
      }));
    }
    if (s.kind === "render" && !s.renderId) return [];
    return [{ screen, sectionId: s.id, slotId: null, label: s.title, state: s.decision?.decision ?? "waiting", changed: false, variantId: null, priceCents: null }];
  });
}

export function tally(targets: Target[]) {
  const waiting = targets.filter((t) => t.state === "waiting");
  return { approved: targets.filter((t) => t.state === "approved").length, declined: targets.filter((t) => t.state === "declined").length, waiting: waiting.length, waitingList: waiting };
}

// The screen to open on, from the s search parameter. Screens are numbered from 1 for people; the result counts from 0.
export function screenFromParam(value: string | string[] | undefined | null, total: number): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = raw && /^\d{1,4}$/.test(raw) ? Number(raw) : 1;
  return Math.max(0, Math.min(total - 1, n - 1));
}

export function sizeText(mm: { widthMm: number | null; depthMm: number | null; heightMm: number | null }): string | null {
  const parts = [
    ["W", mm.widthMm],
    ["D", mm.depthMm],
    ["H", mm.heightMm],
  ].flatMap(([label, value]) => (value ? [`${label} ${value}`] : []));
  return parts.length ? `${parts.join(" x ")} mm` : null;
}

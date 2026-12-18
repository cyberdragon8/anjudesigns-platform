// Works out the one thing a designer should do next on a project, from what the project already has.
// Pure, so it can be tested without a database.

export type NextStepRoom = { id: string; name: string; hasChosenScheme: boolean; selectedCount: number };

export type ApprovalTally = { items: number; approved: number; declined: number; waiting: number };

export type NextStepInput = {
  projectId: string;
  hasBudget: boolean;
  rooms: NextStepRoom[];
  inspirationCount: number;
  // Items on the schedule that have no product selected yet.
  itemsWithoutSelection: number;
  readyRenders: number;
  publishedPresentations: number;
  approvals: ApprovalTally;
  ordersSent: number;
  invoices: number;
  // Ordering and invoicing show trade cost, so only people allowed to see costs are sent there.
  canSeeCosts: boolean;
};

export type NextStep = {
  key: "budget" | "rooms" | "inspiration" | "schemes" | "selections" | "render" | "presentation" | "waiting" | "order" | "invoice";
  title: string;
  text: string;
  action: string;
  href: string;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function nextStep(input: NextStepInput): NextStep | null {
  const base = `/projects/${input.projectId}`;
  if (!input.hasBudget) {
    return { key: "budget", title: "Add the Budget", text: "Set what the client has to spend so selections can be checked against it.", action: "Set the Budget", href: `${base}/edit` };
  }
  if (input.rooms.length === 0) {
    return { key: "rooms", title: "Add Rooms", text: "List each room or space you are designing. Everything else is done room by room.", action: "Go to Rooms", href: `${base}#rooms` };
  }
  if (input.inspirationCount === 0) {
    return { key: "inspiration", title: "Add Inspiration", text: "Collect images, links or a Pinterest board so schemes and selections can follow the style.", action: "Collect Inspiration", href: `${base}/inspiration` };
  }
  const unschemed = input.rooms.find((r) => !r.hasChosenScheme && r.selectedCount === 0);
  if (unschemed) {
    return { key: "schemes", title: `Propose Schemes for ${unschemed.name}`, text: "Have three ways of furnishing the room put together from your suppliers' products, then choose one.", action: "Propose Schemes", href: `${base}/rooms/${unschemed.id}/schemes` };
  }
  if (input.itemsWithoutSelection > 0) {
    return { key: "selections", title: "Finish Selections", text: `${plural(input.itemsWithoutSelection, "item still needs", "items still need")} a product selected.`, action: "Go to Selections", href: `${base}/schedule` };
  }
  if (input.readyRenders === 0) {
    return { key: "render", title: "Make a Render", text: "Show the client a photoreal picture of a room with its chosen products.", action: "Start a Render", href: `${base}/renders` };
  }
  if (input.publishedPresentations === 0) {
    return { key: "presentation", title: "Create a Presentation", text: "Put the moodboard, renders and selections in front of the client and collect approvals.", action: "Start a Presentation", href: `${base}/presentations` };
  }
  if (input.approvals.waiting > 0) {
    const n = input.approvals.waiting;
    return { key: "waiting", title: `${plural(n, "Item", "Items")} Waiting on the Client`, text: `The client has not approved or declined ${n === 1 ? "this item" : "these items"} yet. A reminder can help.`, action: "See Presentations", href: `${base}/presentations` };
  }
  if (!input.canSeeCosts) return null;
  if (input.ordersSent === 0) {
    return { key: "order", title: "Check Stock and Order", text: "Ask suppliers to confirm stock, then send purchase orders.", action: "Go to Ordering", href: `${base}/orders` };
  }
  if (input.invoices === 0) {
    return { key: "invoice", title: "Invoice the Client", text: "Orders are with suppliers. Raise a deposit or progress invoice.", action: "Go to Invoices", href: `${base}/money` };
  }
  return null;
}

export type ApprovalItem = { presentationId: string; sectionId: string; slotId: string };
export type ApprovalDecision = { sectionId: string; slotId: string | null; decision: "approved" | "declined"; createdAt: Date };

// The client's current answer on each item shown in published presentations. An item's own decision wins,
// otherwise a decision on its whole section applies. When an item is in more than one presentation, its most
// recent answer counts. Items are counted once each.
export function tallyApprovals(items: ApprovalItem[], decisions: ApprovalDecision[]): ApprovalTally {
  const tally: ApprovalTally = { items: 0, approved: 0, declined: 0, waiting: 0 };
  for (const answer of answersBySlot(items, decisions).values()) {
    tally.items += 1;
    if (!answer) tally.waiting += 1;
    else if (answer.decision === "approved") tally.approved += 1;
    else tally.declined += 1;
  }
  return tally;
}

// The items the client has not answered yet, by slot id, worked out the same way as the tally.
export function waitingSlotIds(items: ApprovalItem[], decisions: ApprovalDecision[]): string[] {
  return [...answersBySlot(items, decisions)].flatMap(([slotId, answer]) => (answer ? [] : [slotId]));
}

function answersBySlot(items: ApprovalItem[], decisions: ApprovalDecision[]): Map<string, ApprovalDecision | null> {
  const latest = new Map<string, ApprovalDecision>();
  for (const d of decisions) {
    const key = `${d.sectionId}:${d.slotId ?? ""}`;
    const seen = latest.get(key);
    if (!seen || d.createdAt >= seen.createdAt) latest.set(key, d);
  }
  const bySlot = new Map<string, ApprovalDecision | null>();
  for (const item of items) {
    const answer = latest.get(`${item.sectionId}:${item.slotId}`) ?? latest.get(`${item.sectionId}:`) ?? null;
    const current = bySlot.get(item.slotId);
    if (current === undefined || (answer && (!current || answer.createdAt >= current.createdAt))) bySlot.set(item.slotId, answer);
  }
  return bySlot;
}

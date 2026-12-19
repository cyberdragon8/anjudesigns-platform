// The pure parts of the Clients page: the suburb from an address, whether a client is current or past, what a
// client owes, the filters, the sort and the figures at the top. Nothing here reads the database. Unit tested.

export type ClientProject = { id: string; name: string; stage: string; budgetCents: number | null; updatedAt: string; isPractice: boolean };
export type ClientInvoice = { projectId: string; totalCents: number; paidCents: number; dueDate: string };

export type ClientFilter = "all" | "active" | "past" | "owes";
export type ClientSort = "name" | "value" | "activity";

const states = /\b(QLD|NSW|VIC|TAS|SA|WA|NT|ACT)\b/gi;

/** The suburb in an address written as "Street, Suburb STATE Postcode", or null when there is none to find. */
export function suburbOf(address: string | null | undefined): string | null {
  if (!address) return null;
  const parts = address
    .split(",")
    .map((p) => p.replace(states, "").replace(/\b\d{4}\b/g, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (parts.length < 2) return null;
  const last = parts[parts.length - 1];
  // A last part that still starts with a number is a street, so there is no suburb to show.
  return /^\d/.test(last) ? null : last;
}

/** Projects that count: practice projects (Learn's made up Practice Home) never do. */
export const realProjects = (projects: ClientProject[]) => projects.filter((p) => !p.isPractice);

/** A client whose only projects are practice projects is Learn's made up client, so it is left off the page. */
export const isPracticeClient = (projects: ClientProject[]) => projects.length > 0 && projects.every((p) => p.isPractice);

/** Current when any project is still running, past when every project is complete, none with no projects yet. */
export function clientState(projects: ClientProject[]): "active" | "past" | "none" {
  const real = realProjects(projects);
  if (!real.length) return "none";
  return real.some((p) => p.stage !== "complete") ? "active" : "past";
}

/** The most recently changed real project, for the stage shown in the row. */
export function latestProject(projects: ClientProject[]): ClientProject | null {
  return [...realProjects(projects)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}

/** The sum of the client's project budgets, in cents. Projects with no budget add nothing. */
export const totalValue = (projects: ClientProject[]) => realProjects(projects).reduce((sum, p) => sum + (p.budgetCents ?? 0), 0);

/** What the client owes on sent invoices, and how much of it is past its due date. */
export function owedBy(invoices: ClientInvoice[], today: string): { owedCents: number; overdueCents: number; invoicedCents: number; paidCents: number } {
  let owedCents = 0;
  let overdueCents = 0;
  let invoicedCents = 0;
  let paidCents = 0;
  for (const i of invoices) {
    const owing = Math.max(0, i.totalCents - i.paidCents);
    invoicedCents += i.totalCents;
    paidCents += i.paidCents;
    owedCents += owing;
    if (owing > 0 && i.dueDate < today) overdueCents += owing;
  }
  return { owedCents, overdueCents, invoicedCents, paidCents };
}

export type ListedClient = { name: string; state: "active" | "past" | "none"; valueCents: number; owedCents: number; lastActivity: string | null };

/** Whether a client shows under a filter chip. */
export function matchesFilter(c: ListedClient, filter: ClientFilter): boolean {
  if (filter === "active") return c.state === "active";
  if (filter === "past") return c.state === "past";
  if (filter === "owes") return c.owedCents > 0;
  return true;
}

/** Sorts by name A to Z, by value highest first, or by last activity newest first. Ties fall back to the name. */
export function sortClients<T extends ListedClient>(list: T[], sort: ClientSort): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "en-AU", { sensitivity: "base" });
  return [...list].sort((a, b) => {
    if (sort === "value") return b.valueCents - a.valueCents || byName(a, b);
    if (sort === "activity") return (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "") || byName(a, b);
    return byName(a, b);
  });
}

// The Help Centre home: the jobs people come to Help for most, and the path a project takes. Each one opens its
// help article and shows a real picture of the screen, taken from a Learn step (see content/learn/manifest.json),
// so the pictures stay up to date with pnpm learn:capture. Names are Title Case and say what you will do.

export type HelpTask = {
  /** What you want to do, as a short Title Case name such as "Send a Proposal". */
  title: string;
  /** The help article that shows how. */
  article: string;
  /** The Learn step whose picture shows the screen. */
  picture: string;
  /** About how long the job takes, in minutes. */
  minutes: number;
  /** Extra words people might search with. */
  keywords: string[];
  /** Only for studio admins. */
  adminOnly?: boolean;
};

export const popularTasks: HelpTask[] = [
  { title: "Add a Lead", article: "leads", picture: "leads.new", minutes: 1, keywords: ["enquiry", "new client", "lead"] },
  { title: "Send a Proposal", article: "proposals", picture: "proposals.send", minutes: 3, keywords: ["agreement", "sign", "fee", "e-sign"] },
  { title: "Add Inspiration", article: "inspiration", picture: "inspiration.add", minutes: 2, keywords: ["pinterest", "pictures", "images", "ideas"] },
  { title: "Propose Room Schemes", article: "room-schemes", picture: "selections.schemes", minutes: 2, keywords: ["scheme", "furnish", "ai", "ideas"] },
  { title: "Add Products to a Room", article: "selections", picture: "selections.add", minutes: 2, keywords: ["selections", "schedule", "item", "product"] },
  { title: "Make a Render", article: "renders", picture: "renders.new", minutes: 2, keywords: ["render", "picture", "visual", "ai"] },
  { title: "Share a Presentation", article: "presentations", picture: "presentations.share", minutes: 3, keywords: ["present", "client", "link", "approve"] },
  { title: "Order From a Supplier", article: "ordering", picture: "orders.send", minutes: 3, keywords: ["purchase order", "po", "order", "supplier"] },
  { title: "Track Deliveries", article: "delivery-calendar", picture: "orders.calendar", minutes: 1, keywords: ["delivery", "arriving", "calendar", "eta"] },
  { title: "Invoice the Client", article: "invoices-and-bills", picture: "finance.invoices", minutes: 2, keywords: ["invoice", "deposit", "xero", "bill"], adminOnly: true },
  { title: "Find a Product", article: "catalogue", picture: "catalogue.search", minutes: 1, keywords: ["catalogue", "search", "product", "size"] },
  { title: "Invite Your Team", article: "team", picture: "team.invite", minutes: 1, keywords: ["team", "designer", "admin", "invite"], adminOnly: true },
];

/** The nine stops of a project, drawn as a strip of small pictures on the Help home. One or two words each. */
export const projectFlow: { label: string; article: string; picture: string }[] = [
  { label: "Brief", article: "projects", picture: "brief-plans.brief" },
  { label: "Inspiration", article: "inspiration", picture: "inspiration.grid" },
  { label: "Schemes", article: "room-schemes", picture: "selections.pick" },
  { label: "Selections", article: "selections", picture: "selections.schedule" },
  { label: "Renders", article: "renders", picture: "renders.gallery" },
  { label: "Presentation", article: "presentations", picture: "presentations.list" },
  { label: "Approvals", article: "presentations", picture: "presentations.approvals" },
  { label: "Ordering", article: "ordering", picture: "orders.orders" },
  { label: "Invoices", article: "invoices-and-bills", picture: "finance.invoices" },
];

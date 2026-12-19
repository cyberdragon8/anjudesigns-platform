import type { ProjectGroup } from "@/components/projects/workspace/project-chrome";

// A project's navigation: its areas and the pages in each. Pure, so the layout only has to place it and the tests
// can check that every page of a project has exactly one home. A new folder under app/(app)/projects/[projectId]
// needs a page here (or a place in an existing page's `match`).
//
// A count shows only when it means something is waiting on the studio, and always in words, such as "12 to choose".
// Plain totals, such as how many rooms there are, are never shown in the menu.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export type ProjectNavigationCounts = {
  /** Ordering and invoices show trade cost, so they are only for people allowed to see costs. */
  showCosts: boolean;
  /** Selection items with no product chosen yet. */
  itemsToChoose: number;
  unreadMessages: number;
  unreadMail: number;
  openAlerts: number;
  /** Open tasks past their due date. */
  overdueTasks: number;
  /** Items in published presentations the client has not answered yet. */
  approvalsWaiting: number;
};

/** What a count means, as the short words shown beside a page, and the longer words read out by screen readers. */
function needs(count: number, short: string, long: string, clear?: string) {
  return count > 0 ? { count, countShort: short, countText: long } : clear ? { clearText: clear } : {};
}

export function projectNavigation(base: string, c: ProjectNavigationCounts): ProjectGroup[] {
  return [
    {
      key: "overview",
      label: "Overview",
      icon: "overview",
      href: base,
      match: [],
      pages: [{ key: "overview", label: "Overview", icon: "overview", description: "Where the project stands and what to do next.", href: base, match: [""] }],
    },
    {
      key: "design",
      href: `${base}/design`,
      match: ["design"],
      label: "Design",
      icon: "design",
      pages: [
        { key: "brief", label: "Brief", icon: "brief", description: "What the client wants, the scope and the must haves.", href: `${base}/brief`, match: ["brief"] },
        { key: "rooms", label: "Rooms", icon: "rooms", description: "Each room, its size and its budget.", href: `${base}/rooms`, match: ["rooms"] },
        { key: "inspiration", label: "Inspiration", icon: "inspiration", description: "Reference pictures and ideas for the project.", href: `${base}/inspiration`, match: ["inspiration"] },
        { key: "moodboard", label: "Moodboard", icon: "moodboard", description: "A board of pictures, finishes and notes.", href: `${base}/moodboard`, match: ["moodboard"] },
        { key: "schemes", label: "Schemes", icon: "schemes", description: "Ways of furnishing each room, to choose from.", href: `${base}/schemes`, match: ["schemes"] },
        {
          key: "selections",
          label: "Selections",
          icon: "selections",
          description: "What each room needs and what has been chosen.",
          href: `${base}/schedule`,
          match: ["schedule"],
          ...needs(c.itemsToChoose, `${c.itemsToChoose} to choose`, plural(c.itemsToChoose, "item to choose", "items to choose"), "Nothing to choose"),
        },
        { key: "renders", label: "Renders", icon: "renders", description: "Pictures of how each room will look.", href: `${base}/renders`, match: ["renders"] },
        { key: "plans", label: "Plans", icon: "plans", description: "Floor plans and furniture layouts.", href: `${base}/plans`, match: ["plans"] },
        { key: "finishes", label: "Finishes", icon: "finishes", description: "Paint, flooring, stone and fabric by room.", href: `${base}/finishes`, match: ["finishes"] },
        { key: "samples", label: "Samples", icon: "samples", description: "Samples requested, received and returned.", href: `${base}/samples`, match: ["samples"] },
        { key: "fit", label: "Fit Check", icon: "fit", description: "Whether each piece fits its room and the way in.", href: `${base}/fit`, match: ["fit"] },
      ],
    },
    {
      key: "client",
      href: `${base}/client`,
      match: ["client"],
      label: "Client",
      icon: "client",
      pages: [
        { key: "presentations", label: "Presentations", icon: "presentations", description: "Design presentations to share with the client.", href: `${base}/presentations`, match: ["presentations"] },
        {
          key: "approvals",
          label: "Approvals",
          icon: "approvals",
          description: "The proposal and every item waiting on the client.",
          href: `${base}/approvals`,
          match: ["approvals", "proposal"],
          ...needs(c.approvalsWaiting, `${c.approvalsWaiting} waiting`, plural(c.approvalsWaiting, "item waiting on the client", "items waiting on the client"), "Nothing waiting"),
        },
        { key: "portal", label: "Portal", icon: "portal", description: "Who on the client side can sign in, and what they see.", href: `${base}/portal`, match: ["portal"] },
        {
          key: "messages",
          label: "Messages",
          icon: "messages",
          description: "The conversation with the client.",
          href: `${base}/messages`,
          match: ["messages"],
          ...needs(c.unreadMessages, `${c.unreadMessages} unread`, plural(c.unreadMessages, "unread message", "unread messages"), "All read"),
        },
        { key: "meetings", label: "Meeting Notes", icon: "meetings", description: "Notes, decisions and actions from meetings.", href: `${base}/meetings`, match: ["meetings"] },
      ],
    },
    {
      key: "delivery",
      href: `${base}/delivery`,
      match: ["delivery"],
      label: "Delivery",
      icon: "delivery",
      pages: [
        ...(c.showCosts ? [{ key: "orders", label: "Orders", icon: "orders", description: "Stock checks and purchase orders to suppliers.", href: `${base}/orders`, match: ["orders"] }] : []),
        { key: "deliveries", label: "Deliveries", icon: "deliveries", description: "What is coming, what has arrived, and the calendar.", href: `${base}/receiving`, match: ["receiving", "calendar"] },
        {
          key: "mail",
          label: "Supplier Mail",
          icon: "mail",
          description: "Email with suppliers and trades about this project.",
          href: `${base}/mail`,
          match: ["mail"],
          ...needs(c.unreadMail, `${c.unreadMail} unread`, plural(c.unreadMail, "unread conversation", "unread conversations"), "All read"),
        },
        { key: "visits", label: "Site Visits", icon: "visits", description: "Measures, photos and notes from site.", href: `${base}/visits`, match: ["visits", "visit"] },
        {
          key: "alerts",
          label: "Price Alerts",
          icon: "alerts",
          description: "Price and stock changes on chosen products.",
          href: `${base}/alerts`,
          match: ["alerts"],
          ...needs(c.openAlerts, `${c.openAlerts} to check`, plural(c.openAlerts, "price alert to check", "price alerts to check"), "No changes"),
        },
      ],
    },
    {
      key: "budget",
      href: `${base}/finances`,
      match: ["finances"],
      label: "Budget",
      icon: "budget",
      pages: [
        { key: "budget", label: "Budget", icon: "budget", description: "The client budget and how it splits across rooms.", href: `${base}/budget`, match: ["budget"] },
        ...(c.showCosts ? [{ key: "invoices", label: "Invoices", icon: "invoices", description: "Client invoices, supplier bills and payments.", href: `${base}/money`, match: ["money"] }] : []),
        { key: "variations", label: "Variations", icon: "variations", description: "Changes to scope for the client to approve.", href: `${base}/variations`, match: ["variations"] },
        { key: "time", label: "Time", icon: "time", description: "Hours logged against the project.", href: `${base}/time`, match: ["time"] },
      ],
    },
    {
      key: "project",
      href: `${base}/project`,
      match: ["project"],
      label: "Project",
      icon: "project",
      pages: [
        { key: "details", label: "Details", icon: "details", description: "Name, client, address, budget, dates and brief.", href: `${base}/edit`, match: ["edit"] },
        {
          key: "tasks",
          label: "Tasks",
          icon: "tasks",
          description: "What needs doing, by whom and when.",
          href: `${base}/tasks`,
          match: ["tasks"],
          ...needs(c.overdueTasks, `${c.overdueTasks} overdue`, plural(c.overdueTasks, "overdue task", "overdue tasks"), "None overdue"),
        },
        { key: "documents", label: "Documents", icon: "documents", description: "Contracts, drawings and other files.", href: `${base}/documents`, match: ["documents"] },
        { key: "team", label: "Team", icon: "team", description: "The designer in charge and who else is involved.", href: `${base}/team`, match: ["team"] },
        { key: "settings", label: "Settings", icon: "settings", description: "Project stage, pricing and setup.", href: `${base}/settings`, match: ["settings"] },
        { key: "activity", label: "Activity", icon: "activity", description: "Everything that has happened, newest first.", href: `${base}/activity`, match: ["activity"] },
      ],
    },
  ];
}


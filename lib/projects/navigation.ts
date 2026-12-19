import type { ProjectGroup } from "@/components/projects/workspace/project-chrome";
import { unreadText } from "@/lib/messages/unread";

// A project's navigation: its areas and the pages in each. Pure, so the layout only has to place it and the tests
// can check that every page of a project has exactly one home. A new folder under app/(app)/projects/[projectId]
// needs a page here (or a place in an existing page's `match`).

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export type ProjectNavigationCounts = {
  /** Ordering and Money show trade cost, so they are only for people allowed to see costs. */
  showCosts: boolean;
  rooms: number;
  itemsToChoose: number;
  unreadMessages: number;
  unreadMail: number;
  openAlerts: number;
  openTasks: number;
  documents: number;
};

export function projectNavigation(base: string, c: ProjectNavigationCounts): ProjectGroup[] {
  return [
    { key: "overview", label: "Overview", pages: [{ key: "overview", label: "Overview", description: "Where the project stands and what is next.", href: base, match: ["", "edit"] }] },
    {
      key: "design",
      label: "Design",
      pages: [
        { key: "rooms", label: "Rooms", description: "The rooms in the project and their schemes.", href: `${base}/rooms`, match: ["rooms", "schemes"], count: c.rooms, countText: plural(c.rooms, "room", "rooms") },
        { key: "selections", label: "Selections", description: "What each room needs and what has been chosen.", href: `${base}/schedule`, match: ["schedule"], count: c.itemsToChoose, countText: plural(c.itemsToChoose, "item to choose", "items to choose"), attention: true },
        { key: "inspiration", label: "Inspiration", description: "Reference pictures and ideas for the project.", href: `${base}/inspiration`, match: ["inspiration"] },
        { key: "moodboard", label: "Moodboard", description: "A board of pictures, finishes and notes.", href: `${base}/moodboard`, match: ["moodboard"] },
        { key: "plans", label: "Plans", description: "Floor plans and furniture layouts.", href: `${base}/plans`, match: ["plans"] },
        { key: "renders", label: "Renders", description: "Pictures of how each room will look.", href: `${base}/renders`, match: ["renders"] },
        { key: "finishes", label: "Finishes", description: "Paint, flooring, stone and fabric by room.", href: `${base}/finishes`, match: ["finishes"] },
        { key: "samples", label: "Samples", description: "Samples requested, received and returned.", href: `${base}/samples`, match: ["samples"] },
        { key: "fit", label: "Fit Check", description: "Whether each piece fits its room and the way in.", href: `${base}/fit`, match: ["fit"] },
      ],
    },
    {
      key: "client",
      label: "Client",
      pages: [
        { key: "presentations", label: "Presentations", description: "Design presentations to share with the client.", href: `${base}/presentations`, match: ["presentations"] },
        { key: "proposal", label: "Proposal", description: "The priced proposal and its approval.", href: `${base}/proposal`, match: ["proposal"] },
        { key: "variations", label: "Variations", description: "Changes to scope for the client to approve.", href: `${base}/variations`, match: ["variations"] },
        { key: "messages", label: "Messages", description: "The conversation with the client.", href: `${base}/messages`, match: ["messages"], count: c.unreadMessages, countText: unreadText(c.unreadMessages), attention: true },
        { key: "email", label: "Email", description: "Email about this project.", href: `${base}/mail`, match: ["mail"], count: c.unreadMail, countText: plural(c.unreadMail, "unread conversation", "unread conversations"), attention: true },
        { key: "meetings", label: "Meeting Notes", description: "Notes, decisions and actions from meetings.", href: `${base}/meetings`, match: ["meetings"] },
      ],
    },
    {
      key: "delivery",
      label: "Delivery",
      pages: [
        ...(c.showCosts ? [{ key: "ordering", label: "Ordering", description: "Purchase orders to suppliers.", href: `${base}/orders`, match: ["orders"] }] : []),
        { key: "receiving", label: "Receiving", description: "What has arrived, and any damage claims.", href: `${base}/receiving`, match: ["receiving"] },
        { key: "calendar", label: "Calendar", description: "Key dates, deliveries and visits.", href: `${base}/calendar`, match: ["calendar"] },
        { key: "visits", label: "Site Visits", description: "Measures, photos and notes from site.", href: `${base}/visits`, match: ["visits", "visit"] },
        { key: "alerts", label: "Price Alerts", description: "Price and stock changes on chosen products.", href: `${base}/alerts`, match: ["alerts"], count: c.openAlerts, countText: plural(c.openAlerts, "open alert", "open alerts"), attention: true },
      ],
    },
    {
      // The area is Budget, so it does not read the same as its first page, Money.
      key: "money",
      label: "Budget",
      pages: [
        ...(c.showCosts ? [{ key: "money", label: "Money", description: "Budget, invoices, payments and margin.", href: `${base}/money`, match: ["money"] }] : []),
        { key: "time", label: "Time", description: "Hours logged against the project.", href: `${base}/time`, match: ["time"] },
      ],
    },
    {
      key: "project",
      label: "Project",
      pages: [
        { key: "tasks", label: "Tasks", description: "What needs doing, by whom and when.", href: `${base}/tasks`, match: ["tasks"], count: c.openTasks, countText: plural(c.openTasks, "open task", "open tasks"), attention: true },
        { key: "documents", label: "Documents", description: "Contracts, drawings and other files.", href: `${base}/documents`, match: ["documents"], count: c.documents, countText: plural(c.documents, "document", "documents") },
        { key: "activity", label: "Activity", description: "Everything that has happened, newest first.", href: `${base}/activity`, match: ["activity"] },
      ],
    },
  ];
}

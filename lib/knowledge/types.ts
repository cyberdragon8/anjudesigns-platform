// Shapes shared by the knowledge index: what a record becomes before it is cut into passages, and what a search
// hands back. Type only, plus the list of record kinds, so the browser can use it too.

/** Who may read a passage. See lib/knowledge/access.ts. */
export type Audience = "client" | "team" | "catalogue" | "costs" | "finance" | "admin";

export const SOURCE_TYPES = [
  "project",
  "client",
  "lead",
  "room",
  "room_costs",
  "scheme",
  "document",
  "meeting",
  "site_visit",
  "mail",
  "task",
  "order",
  "invoice",
  "bill",
  "supplier",
  "supplier_terms",
  "help",
  "lesson",
] as const;

export type SourceType = (typeof SOURCE_TYPES)[number];

/** One record, as plain text, before it is cut into passages. "## " lines start a section. */
export type KnowledgeDoc = {
  sourceType: SourceType;
  sourceId: string;
  projectId: string | null;
  visibility: Audience;
  title: string;
  url: string;
  text: string;
};

/** One passage, ready to store. */
export type KnowledgeChunk = {
  sourceType: SourceType;
  sourceId: string;
  chunkIndex: number;
  projectId: string | null;
  visibility: Audience;
  title: string;
  url: string;
  text: string;
  contentHash: string;
};

/** A passage found by a search, with the project name for its source card. */
export type KnowledgeHit = {
  id: string;
  sourceType: SourceType;
  sourceId: string;
  projectId: string | null;
  projectName: string | null;
  visibility: Audience;
  title: string;
  url: string;
  text: string;
};

/** A source card under an answer. */
export type AssistantSource = { id: string; type: SourceType; title: string; url: string; project: string | null };

/** Record kinds in words, for source cards and the index summary in Settings. */
export const sourceTypeLabels: Record<SourceType, string> = {
  project: "Project",
  client: "Client",
  lead: "Lead",
  room: "Room",
  room_costs: "Room Costs",
  scheme: "Scheme",
  document: "Document",
  meeting: "Meeting",
  site_visit: "Site Visit",
  mail: "Email",
  task: "Task",
  order: "Order",
  invoice: "Invoice",
  bill: "Bill",
  supplier: "Supplier",
  supplier_terms: "Supplier Terms",
  help: "Help",
  lesson: "Lesson",
};

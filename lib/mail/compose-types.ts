// Shapes passed from the mail screens on the server to the compose form in the browser. Types only.

import type { MailKind } from "./labels";
import type { TemplateCategory } from "./templates";

export type DirectoryEntry = { email: string; name: string; group: "Client" | "Client Portal" | "Supplier" | "Trade" | "Team"; detail: string; projectIds: string[]; flagged: string | null };

/** Everything the compose form needs that does not change from one email to the next. */
export type ComposeKit = {
  directory: DirectoryEntry[];
  templates: { id: string; name: string; category: TemplateCategory }[];
  signatures: { value: string; label: string; preview: string }[];
  projects: { id: string; name: string; code: string | null }[];
  /** Where uploads for this person go in the private store. */
  uploadPrefix: string;
};

export type ComposeInitial = {
  threadId: string | null;
  draftId: string | null;
  projectId: string | null;
  kind: MailKind | null;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  signature: string | null;
  aiDrafted?: boolean;
};

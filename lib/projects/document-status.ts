// How an imported document's state reads in a list, and the colour of its label.

export type DocumentStatus = "extracting" | "draft" | "accepted" | "failed" | "stored";

export const documentStatusText: Record<DocumentStatus, string> = {
  extracting: "Being read",
  draft: "Draft ready to review",
  accepted: "Applied to project",
  failed: "Could not be read",
  stored: "Stored",
};

export const documentStatusTone: Record<DocumentStatus, "warn" | "brand" | "neutral"> = {
  extracting: "neutral",
  draft: "brand",
  accepted: "neutral",
  failed: "warn",
  stored: "neutral",
};

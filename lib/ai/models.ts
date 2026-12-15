// One place that names the model used for each job. All calls go through the Vercel AI Gateway.
export const models = {
  // Reading proposals and specifications (text and PDF) into structured data.
  extraction: "anthropic/claude-sonnet-5.5",
  // Writing client facing documents.
  writing: "anthropic/claude-sonnet-5.5",
} as const;

// Tests and local work without AI access set AI_MOCK=1. Never honoured in production.
export const aiMocked = () => process.env.AI_MOCK === "1" && process.env.NODE_ENV !== "production";

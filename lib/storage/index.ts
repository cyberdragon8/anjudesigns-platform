import "server-only";
import { get } from "@vercel/blob";

// Files live in a private store under a studio and project prefix. Access is always checked against that prefix.
export function projectPrefix(studioId: string, projectId: string) {
  return `studios/${studioId}/projects/${projectId}/`;
}

export function safeFilename(name: string) {
  const cleaned = name.normalize("NFKD").replace(/[^\w.\- ]+/g, "").trim().replace(/\s+/g, "-");
  return cleaned.slice(-120) || "document";
}

export async function readPrivateFile(pathname: string): Promise<Buffer> {
  const result = await get(pathname, { access: "private" });
  if (!result || result.statusCode !== 200) throw new Error("File not found in storage");
  return Buffer.from(await new Response(result.stream).arrayBuffer());
}

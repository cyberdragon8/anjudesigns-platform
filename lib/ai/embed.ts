import "server-only";
import { embed } from "ai";
import { EMBEDDING_DIMENSIONS } from "@/lib/db/schema";
import { aiMocked, models } from "./models";

export async function embedText(value: string): Promise<number[]> {
  if (aiMocked()) return Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i === value.length % EMBEDDING_DIMENSIONS ? 1 : 0));
  const { embedding } = await embed({ model: models.embedding, value: value.slice(0, 8000) });
  if (embedding.length !== EMBEDDING_DIMENSIONS) throw new Error(`Embedding has ${embedding.length} dimensions, expected ${EMBEDDING_DIMENSIONS}`);
  return embedding;
}

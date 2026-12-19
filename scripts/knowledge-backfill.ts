// Fills the assistant's knowledge index for every studio, or one studio. Safe to run more than once: passages that
// have not changed are skipped by hash, so a second run embeds nothing new.
//
//   pnpm exec tsx --conditions=react-server scripts/knowledge-backfill.ts            every studio
//   STUDIO_ID=<uuid> pnpm exec tsx --conditions=react-server scripts/knowledge-backfill.ts
//   pnpm exec tsx --conditions=react-server scripts/knowledge-backfill.ts --dry      count only: reads records, writes nothing, embeds nothing
//
// Needs DATABASE_URL and AI_GATEWAY_API_KEY in .env.local. The nightly job (app/api/cron/knowledge) does the same.
import { config } from "dotenv";

config({ path: ".env.local" });

// text-embedding-3-small through the AI Gateway, in US dollars per million tokens.
const DOLLARS_PER_MILLION_TOKENS = 0.02;

async function main() {
  const dry = process.argv.includes("--dry");
  const { allStudioIds, SOURCE_GROUPS } = await import("../lib/knowledge/sources");
  const { indexGroup } = await import("../lib/knowledge/indexer");
  const { chunkDoc, embeddingInput, estimateTokens } = await import("../lib/knowledge/chunk");
  const studios = process.env.STUDIO_ID ? [process.env.STUDIO_ID] : await allStudioIds();
  let tokens = 0;
  let chunks = 0;
  for (const studioId of studios) {
    console.log(`Studio ${studioId}`);
    for (const group of SOURCE_GROUPS) {
      const started = Date.now();
      if (dry) {
        const docs = await group.load(studioId, {});
        const cut = docs.flatMap(chunkDoc);
        const t = cut.reduce((n, c) => n + estimateTokens(embeddingInput(c)), 0);
        tokens += t;
        chunks += cut.length;
        console.log(`  ${group.key}: ${docs.length} records, ${cut.length} passages, about ${t.toLocaleString("en-AU")} tokens`);
      } else {
        const r = await indexGroup(studioId, group);
        chunks += r.chunks;
        console.log(`  ${group.key}: ${r.docs} records, ${r.chunks} passages, ${r.embedded} embedded, ${r.removed} removed (${Date.now() - started} ms)`);
      }
    }
  }
  if (dry) console.log(`Total: ${chunks} passages, about ${tokens.toLocaleString("en-AU")} tokens, about US$${((tokens / 1_000_000) * DOLLARS_PER_MILLION_TOKENS).toFixed(4)} to embed.`);
  else console.log(`Done: ${chunks} passages across ${studios.length} studios.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);

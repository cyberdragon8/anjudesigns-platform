# AI Room Schemes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** For each room the AI proposes three complete schemes made only of real, buyable supplier products chosen to suit the project's inspiration; the designer compares, fine tunes and chooses one.

**Architecture:** A product look pass gives every catalogue product a type, colours, materials, style words and a look vector, during every import, before the product can be proposed. A scheme engine (directions, candidate search, AI picks restricted to candidates, deterministic budget choice, coherence review) writes `room_schemes`, `scheme_pieces` and `scheme_piece_options`. Choosing a scheme copies it into the existing schedule tables. Renders are made from a scheme's pieces.

**Tech Stack:** Next.js 16 App Router, Drizzle on Neon (pgvector), AI SDK v7 through AI Gateway, Vercel Workflow, Vitest, Playwright.

Spec: `docs/specs/2026-12-18-ai-room-schemes-design.md`

## Global Constraints

- Every query is scoped by `studioId`. New tables carry `studio_id` and are added to `tests/isolation.test.ts`.
- Money is integer cents through `lib/pricing` and `lib/selection/figures`. The AI never computes a price.
- AI output that names a product is accepted only if the product is in the candidate list it was given.
- A product is proposable only when: it has a look (`looked_at` set), is placeable, priced, in stock (`available`), not discontinued, its supplier is active, and its name is not a swatch or sample.
- Clients never see supplier, trade cost or margin.
- Copy rules: no em or en dashes; Title Case for page titles, headings and buttons; light theme contrast; no monospace numerals; no coloured status dots.
- Product look model: `anthropic/claude-haiku-5.5` (`models.productLook`). Scheme reasoning: `models.writing`. Renders: `models.render`.
- `AI_MOCK=1` must give deterministic results for every new AI function.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

### Task 1: Product Looks, in Every Import

**Files:**
- Create: `lib/catalogue/product-types.ts` (the fixed list of about 50 types, `placeable` flag, plain names)
- Create: `lib/ai/describe-product.ts` (`describeProduct(input) -> ProductLook`, Haiku, zod schema, mock)
- Create: `lib/catalogue/looks.ts` (`describeMissingLooks(studioId, supplierId | null, limit) -> number`)
- Modify: `lib/db/schema/catalogue.ts` (products: `productType text`, `placeable boolean default true`, `colours text[]`, `styleTags text[]`, `lookDescription text`, `lookEmbedding vector(1536)`, `lookedAt timestamptz`; reuse `materials`)
- Modify: `lib/catalogue/upsert.ts` (clear `lookedAt` and `lookEmbedding` when name, description or image changes)
- Modify: `lib/scraping/run.ts` `finishRun` (copy images, then describe looks, then embed), `workflows/jobs.ts` `catalogueUpkeepWorkflow` (same order)
- Migration: `pnpm db:generate` then `pnpm db:migrate`
- Test: `tests/product-looks.test.ts`

**Interfaces:**
- Produces: `PRODUCT_TYPES: readonly { key: string; name: string; placeable: boolean }[]`, `ProductLook = { productType: string; placeable: boolean; colours: string[]; materials: string[]; styleTags: string[]; description: string }`, `lookText(look, name) -> string` (text that is embedded), `describeMissingLooks(...)`.

- [ ] Write tests: `normaliseLook` maps unknown types to `other`, lower cases and dedupes tags, caps lengths, marks swatch/sample/cover/spare part types not placeable; `lookText` contains type, colours, materials and style.
- [ ] Run, see them fail. Implement. Run, see them pass.
- [ ] Image is downscaled to at most 768 px on the long side before sending (use `sharp`, already a Next.js dependency), to keep cost low. Products with no stored image are described from name and description only.
- [ ] `describeMissingLooks` picks products with `lookedAt is null`, images copied or image check done, 8 at a time in parallel, writes look fields and `lookEmbedding` (embedded with `models.embedding` in one `embedMany` per batch), sets `lookedAt`. A failure on one product is logged and that product is left for the next run.
- [ ] Hook into `finishRun` and `catalogueUpkeepWorkflow` after image copying (loop until fewer than the batch size are done or 25 batches).
- [ ] Commit.

### Task 2: Scheme Data and Candidate Search

**Files:**
- Modify: `lib/db/schema/selection.ts` (add `roomSchemes`, `schemePieces`, `schemePieceOptions`)
- Create: `lib/schemes/candidates.ts` (`findSchemeCandidates(studioId, { productType, direction vector, maxSizeMm, limit }) -> Candidate[]`)
- Modify: `tests/isolation.test.ts`
- Test: `tests/schemes.test.ts`

**Interfaces:**
- `room_schemes`: id, studio_id, project_id, room_id, batch_id (uuid, one per Propose), name, description, palette jsonb `{hex,name}[]`, materials text[], status `proposing | ready | failed | chosen | set_aside`, error, render_id, created_by, created_at.
- `scheme_pieces`: id, studio_id, scheme_id, name, product_type, quantity, variant_id null, locked bool, reason, sort_order.
- `scheme_piece_options`: id, studio_id, piece_id, variant_id, fit_score int, reason, unique(piece_id, variant_id).
- `findSchemeCandidates` applies every proposable rule from Global Constraints and orders by cosine distance on `lookEmbedding`; returns the cheapest available variant per product with its retail price.

- [ ] Test the pure filter helper `isProposable(row)` and `pickCheapestVariant(rows)`.
- [ ] Implement, generate and apply the migration, run tests, commit.

### Task 3: The Scheme Engine

**Files:**
- Create: `lib/ai/scheme-directions.ts` (`draftDirections({ room, brief, profile, inspiration, count: 3 }) -> Direction[]`)
- Create: `lib/ai/pick-pieces.ts` (`pickPieces({ direction, room, pieces: { name, productType, quantity, candidates }[] }) -> { piece, best, alternatives[3], reasons }[]`, rejects ids not in candidates)
- Create: `lib/ai/review-scheme.ts` (`reviewScheme(...) -> swaps[]`, only to listed alternatives)
- Create: `lib/schemes/needs.ts` (`roomNeeds(room, project) -> { name, productType, quantity, budgetShareBps }[]`, from existing slots if the room has them, otherwise AI suggestion mapped to product types)
- Create: `lib/schemes/propose.ts` (`proposeSchemes(studioId, schemeBatchId)`: directions, candidates per piece, picks, budget choice with `optimise` per scheme, review, save)
- Create: `lib/schemes/choose.ts` (`chooseScheme(studioId, schemeId)`: copies pieces into `room_slots` and `slot_options`, marks others in the batch `set_aside`)
- Modify: `workflows/jobs.ts`, `lib/jobs/start.ts` (`proposeSchemesWorkflow`, `jobs.proposeSchemes`)
- Test: `tests/schemes.test.ts`

- [ ] Tests: AI picks outside the candidate list are dropped; budget choice never exceeds the room budget and keeps locked pieces; a piece with no candidates is saved empty with the reason "Nothing in the catalogue suits this yet"; choosing copies every chosen piece and is idempotent.
- [ ] Implement with mocks for all AI functions, run, commit.

### Task 4: Screens and Actions

**Files:**
- Create: `app/(app)/projects/scheme-actions.ts` (`proposeRoomSchemes`, `swapPiece`, `toggleLock`, `repick(schemeId, direction?)`, `chooseScheme`, `setAsideScheme`)
- Create: `app/(app)/projects/[projectId]/rooms/[roomId]/schemes/page.tsx` (three cards)
- Create: `app/(app)/projects/[projectId]/schemes/[schemeId]/page.tsx` (pieces, alternatives, lock, re-pick, choose, render)
- Create: `components/schemes/*.tsx`
- Modify: project page (link per room: Propose Schemes), help article `content/help/room-schemes.mdx`, `content/help/registry.ts`, `docs/FEATURES.md`
- Test: `e2e/schemes.spec.ts` (mocked AI), extend `e2e/mobile.spec.ts`

- [ ] Browser test: seed products with looks, propose, see three schemes, swap, lock, re-pick, choose, see selections on the schedule; a client cannot open the pages.
- [ ] Implement, run, commit.

### Task 5: Renders From Schemes

**Files:**
- Modify: `lib/db/schema/renders.ts` (`scheme_id` null), `lib/renders/generate.ts` (pieces from the scheme when set), `lib/renders/prompt.ts` (photo after each product name, up to twelve, no extras, plain walls), `lib/selection/queries.ts` (swatch and sample exclusion), render page (supplier names)
- Test: `tests/renders.test.ts`, `e2e/schemes.spec.ts`

- [ ] Carry over the pull request 23 improvements, without its schedule gate.
- [ ] Each new scheme is rendered once when proposing finishes. Run, commit.

### Task 6: Run the Look Pass and Check With Real Data

- [ ] Deploy migrations, run `describeMissingLooks` for the whole catalogue from a local one off script, check 200 products by eye.
- [ ] Propose schemes for a bedroom of the first real project with real AI and review the results.
- [ ] Full unit and browser suites, open the pull request.

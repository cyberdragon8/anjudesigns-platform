# StudioAnju: Interior Design Platform Build Plan

## Context

Studio Anju (formerly Anju Designs) needs one system to run an interior design project from brief to delivered furniture. Today that work is spread across proposals, inspiration links, plans, supplier websites, spreadsheets and email. The platform ingests the brief, inspiration and plans, uses AI to recommend finishes and furniture from trade suppliers, prices everything against the client budget while protecting studio margin, produces room renders, presents them to clients for approval, and turns approved selections into supplier availability and order requests.

Decisions confirmed with Mark (14 Dec 2026):

- **Name:** Studio Anju (renamed from AnjuStudio on 15 Dec 2026). Marketing site on `www.`, app on `app.`. Primary domain `studioanju.com.au`; `studioanju.com` and `studioanju.au` are also owned and redirect to it.
- **Tenancy:** multi-tenant ready. One studio at launch, every table carries `studio_id`. No self-serve signup or billing yet.
- **Renders:** AI photoreal images plus a navigable 3D floor plan viewer built from ingested plans.
- **Scraping:** mix of public retail sites and trade login portals.
- **Added on review (14 Dec):** Pinterest board link per project as an inspiration source; full Xero integration for client invoicing and supplier bills and payments; logo and brand taken from the current site `www.anjudesigns.com.au`; full help centre, tooltips and support section; full client side form validation; Oxylabs available to the scraper when needed.
- **Given:** repo `cyberdragon8/anjudesigns-platform`, Vercel project `strikecyber/anjudesigns-platform`, Neon in Sydney, Vercel Analytics, Speed Insights, AI Gateway, Resend for email, MessageMedia (Sinch) for SMS, email one-time codes for login.

Current state: local folder `/Users/markreiken/Projects/anjudesigns-platform` is empty and not yet cloned or linked. Greenfield.

## Stack

| Concern | Choice |
|---|---|
| App | Next.js 16 App Router, TypeScript, Tailwind v4, shadcn/ui, one app serving `www` and `app` via host routing in `proxy.ts` |
| Hosting | Vercel (team strikecyber), Fluid Compute, functions pinned to `syd1`, config in `vercel.ts` |
| Database | Neon Postgres, `ap-southeast-2`, installed via Vercel Marketplace; Drizzle ORM and migrations; `pgvector` for style and product similarity |
| Files | Vercel Blob, private store (plans, photos, renders, PDFs), signed access only |
| Auth | Better Auth with the email OTP plugin and Drizzle adapter; sessions in Postgres; our own membership and role tables |
| AI | AI SDK v6 through AI Gateway using `provider/model` strings. One registry file names the model per task (text and vision extraction, image generation and editing, embeddings). Model IDs are picked from the live gateway list during Phase 0, not hard coded from memory |
| Background work | Vercel Workflow for durable multi step jobs (ingestion, scraping, renders); Vercel Cron to trigger scrape schedules |
| Scraping | Tiered, see Phase 3. Headless tier runs Playwright in Vercel Sandbox. Oxylabs is the proxy layer for supplier scraping, switched on per supplier when a site blocks or rate limits direct requests |
| Accounting | Xero API (OAuth 2, per studio connection, webhooks) behind a `lib/xero` module |
| Forms | react-hook-form with zod schemas shared between client and server: inline validation in the browser, the same schema re-checked on the server |
| Help | MDX help articles in the repo, searchable help centre, contextual tooltips, support request form |
| 3D | react-three-fiber and drei |
| Email | Resend (transactional, supplier requests, inbound replies via webhook), React Email templates |
| SMS | MessageMedia REST API behind a small `sms` module (client notifications and reminders) |
| Observability | `@vercel/analytics`, `@vercel/speed-insights`, AI Gateway usage for AI spend, an `audit_log` table for business events |
| Tests | Vitest for units (pricing engine is test first), Playwright for end to end flows |

## Architecture

```
app/
  (marketing)/            www site
  (app)/                  studio workspace: projects, catalogue, suppliers, orders, settings
  (portal)/               client portal: presentations, comments, approvals
  present/[token]/        one time link entry and presentation mode
  api/                    webhooks (resend inbound, cron triggers), blob upload handlers
lib/
  db/                     schema/*.ts, migrations, scoped query helpers
  auth/                   Better Auth config, session, permissions (can(user, action, resource))
  ai/                     models.ts registry, prompts, schemas (zod), task functions
  pricing/                pure functions: trade cost, sell price, margin, budget optimiser
  scraping/               adapters, extractors, normaliser, change detection
  plans/                  plan JSON schema, geometry helpers
  xero/                   OAuth, token refresh, contacts, invoices, bills, payments, webhook handling
  validation/             zod schemas, one per form, imported by both the form and the server action
  email/ sms/ storage/    thin provider wrappers
content/help/             MDX help articles (studio and client audiences)
workflows/                ingest-proposal, ingest-plan, scrape-supplier, generate-render, send-supplier-request
```

Rules that hold across the codebase:

- **Tenant isolation:** all data access goes through helpers in `lib/db` that require a `studioId` (and `projectId` for client users). No raw queries in route code. An automated test attempts cross studio reads for every table.
- **AI proposes, the designer decides:** every AI output (extracted brief, plan geometry, recommendations, drafted emails) lands as an editable draft with a clear accept step. Nothing AI generated reaches a client or supplier without designer action.
- **Money is deterministic:** all pricing, margin and budget maths live in `lib/pricing` as pure, tested functions using integer cents. The LLM never calculates prices.
- **Secrets:** supplier portal credentials and Xero tokens encrypted at rest (AES-256-GCM, key in Vercel env), decrypted only inside the workflow or module that needs them.
- **Validation everywhere:** every form validates in the browser as the user types or leaves a field (required, format, ranges, money, dimensions, dates, file type and size), shows inline messages next to the field, blocks submit until valid, and the server re-validates with the same zod schema. No form ships without a schema in `lib/validation`.
- **Help is part of done:** every screen ships with its tooltips and a linked help article. A feature is not complete until its help content exists.

## Roles (basic RBAC)

| Role | Scope | Can |
|---|---|---|
| Super admin | Platform | Everything, manage studios |
| Studio admin | Studio | Manage team, suppliers, pricing rules, all projects |
| Designer | Studio | Work on projects, catalogue, orders. Cannot change team or margin policy |
| Client | Invited projects only | View presentations, comment, approve or decline rooms, renders, finishes and items. Never sees trade cost or margin |

All users sign in with a six digit email code. Clients are invited per project. One time presentation links work without an account (see Phase 7).

## Data model (main tables)

- **Identity:** `studios`, `users`, `memberships` (role), `sessions`, `otp_codes`, `audit_log`
- **Projects:** `clients`, `projects` (brief, total budget, target margin, status), `project_members`, `rooms` (dimensions, room budget), `documents` (proposal, spec, plan, photo; blob ref, extracted JSON)
- **Inspiration:** `inspiration_items` (link, image, upload, AI generated; tags, palette, embedding), `style_profiles` (per project and per room summary plus embedding), `moodboards`
- **Plans:** `floor_plans` (source doc, scale, structured JSON of walls, openings, rooms), `plan_versions`
- **Catalogue:** `suppliers` (contact, order email, site, auth type), `supplier_credentials` (encrypted), `pricing_rules` (supplier default discount, overrides by category or brand, freight, lead time), `products`, `product_variants` (finish, size, SKU, dimensions), `price_snapshots` (retail, trade, source, timestamp), `scrape_configs`, `scrape_runs`
- **Selection:** `schedule_items` (room, slot such as sofa or pendant, chosen variant, quantity, cost, sell, status), `item_options` (alternatives per slot with fit score and margin), `finishes`
- **Renders:** `renders` (room, inputs, prompt, model, image blob, version, status)
- **Client review:** `presentations`, `presentation_sections`, `share_links` (hashed token, single use, expiry), `comments`, `approvals` (target, decision, who, when)
- **Ordering:** `supplier_requests` (availability or order, status), `supplier_request_lines`, `email_messages` (outbound and inbound thread), `purchase_orders`
- **Accounting:** `xero_connections` (tenant, encrypted tokens, account and tax code mapping), `xero_links` (local record to Xero ID for contacts, invoices, bills), `invoices` and `invoice_lines` (client, type: deposit, progress, final), `bills` and `bill_lines` (supplier), `payments` (synced status and amounts), `xero_sync_log`
- **Branding and help:** `studio_branding` (logo, colours, fonts, used in presentations, PDFs and emails), `support_requests`

## Phases

Each phase ends deployed to production behind login and usable on its own. Each starts with a short spec in `docs/specs/` and ends with tests passing.

### Phase 0: Foundation
- Clone repo, scaffold Next.js 16, link Vercel project, install Neon (Sydney) through the Marketplace, create private Blob store, enable AI Gateway, Analytics and Speed Insights, set region `syd1`.
- Drizzle schema for identity tables, Better Auth email OTP via Resend, session handling, `can()` permission helper, studio scoping helpers, seed script (Anju Designs studio, Mark and the designer as admins).
- App shell and design system: light theme first class and contrast checked, Title Case page titles, no AI tells in the UI.
- Branding: pull the current logo and brand colours from `www.anjudesigns.com.au` (ask Mark for a vector original if the site only has a raster file), store in `studio_branding`, apply to the app shell, emails, PDFs and presentations.
- Form foundation: shared form components wired to react-hook-form and zod with inline errors, plus the tooltip and help link components used by every later phase.
- Help shell: help centre route with search, MDX pipeline, support request form (sends to the support inbox through Resend with user, studio and page context), help menu in the app header and the client portal.
- Host routing for `www` and `app`, placeholder marketing page, domains attached.
- CI: typecheck, lint, Vitest, Playwright smoke on preview.
- Copy this plan to `docs/PLAN.md` in the repo.

### Phase 1: Projects, Brief and Budget
- Clients, projects, rooms CRUD and a project dashboard with stage tracking (Brief, Concept, Selection, Presentation, Approved, Ordering, Complete).
- Ingest a proposal or specification (PDF, Word, pasted text): workflow extracts scope, rooms, budget, constraints and timeline into a structured draft the designer edits and accepts.
- Generate a client proposal from a short designer brief, export as branded PDF.
- Budget model: total budget, per room allocation, target margin, GST handling.

### Phase 2: Inspiration
- Add inspiration by link (page fetched, images and description captured), image upload, or text prompt (AI generated concept images).
- Pinterest: each project (and optionally each room) can hold one or more Pinterest board links. Public boards are imported as pins (image, title, source link) and re-synced on demand or on a schedule so new pins flow in. Import order: the board's public feed first, the Pinterest API if app approval is granted. If neither can read a board, the designer still saves the link and adds key pins by image upload. The board is also embedded for viewing in the project. Secret boards are not supported unless the Pinterest API route is approved.
- AI analysis of each item and of current room photos: style tags, palette, materials, mood, embedding.
- Per project and per room style profile, editable. Moodboard view that can be shared in presentations.

### Phase 3: Supplier Catalogue and Scraping
- Supplier setup screen: contacts, order email, discount rules (for example 10% off retail at one supplier, 40% at another, overrides by category or brand), freight, lead times, optional trade login.
- Manual product and trade price entry, plus CSV import.
- Scraper with three tiers, chosen per supplier in `scrape_configs`, each supplier starting at the lowest tier that works:
  1. Structured sources: Shopify product JSON, sitemaps, JSON-LD product data.
  2. HTML fetch plus AI extraction into the product schema.
  3. Headless browser in Vercel Sandbox for trade portals that need login.
- Oxylabs proxy: a per supplier setting, not a tier. Any of the three tiers can route its requests through Oxylabs proxies when a supplier site blocks or rate limits direct access. Off by default because it is paid by usage; usage is recorded in the scrape run log. Supplier scraping only.
- Schedule per supplier (daily, weekly, monthly) triggered by Cron, run as a workflow with retries, rate limits and a run log. Price history kept in `price_snapshots`; price changes and discontinued items flagged on affected projects.
- Product images and text embedded for style matching.
- Guardrails: honour robots rules and polite rates on public sites, use trade logins only where Anju holds an account, and prefer a supplier price file or feed whenever one is offered. Supplier terms should be checked per supplier before enabling Tier 3.

### Phase 4: Recommendations, Pricing and Margin
- Per room, define slots (sofa, rug, pendant, wall finish and so on), partly suggested by AI from the brief and room type.
- Recommendation: vector search of the catalogue against the room style profile, filtered by dimensions that fit the room, then AI re-ranks and explains the top options.
- `lib/pricing`: trade cost from rules or scraped trade price or manual override, sell price policy (retail by default), margin per item, room and project.
- Budget optimiser: picks one option per slot to maximise studio margin while staying within room and project budget and above a minimum style fit score (multiple choice knapsack, deterministic). Designer can lock items and rerun.
- FF&E schedule view with live budget, cost, margin and variance. Margin tracking report per project and per supplier.

### Phase 5: Plans and 3D Viewer
- Upload plans (PDF or image). Workflow uses a vision model to extract rooms, walls, windows, doors, internal versus external walls and dimensions into the plan JSON schema.
- 2D plan editor to correct geometry and set scale. This step is required because AI extraction of plans will not be reliably exact.
- 3D viewer: walls extruded to ceiling height, openings cut, selected furniture placed as blocks to real dimensions, orbit and walk modes, works on iPad.

### Phase 6: AI Renders
- Render workflow per room. Inputs: current room photo or a camera view captured from the 3D shell, the style profile, selected finishes, and real supplier product images as references. Output: photoreal image through an AI Gateway image model.
- Versions, side by side before and after, regenerate with notes, swap a single item and re-render.
- Render captions state they are indicative visualisations, not dimensionally exact.

### Phase 7: Client Portal and Presentations
- Presentation builder: ordered sections (moodboard, rooms, renders, finishes, item schedule with client prices only).
- Presentation mode: full screen, swipe navigation, tuned for iPad, installable as a home screen app.
- One time links: random token stored hashed, single use, expiry set by the designer; first open exchanges it for a session limited to that presentation. Open events logged.
- Client login by email code. Comment on and approve or decline each room, render, finish and item. Decisions are timestamped, attributed and locked into the schedule.
- Notifications: email through Resend and SMS through MessageMedia when a presentation is ready, plus reminders and designer alerts on client activity.

### Phase 8: Supplier Ordering
- Collate approved items by supplier into a request with SKUs, variants and quantities.
- AI drafts the availability and order email, designer reviews and sends through Resend from a studio address. Replies arrive by Resend inbound webhook and thread onto the request.
- Status per line: requested, available, backordered, ordered, delivered. Purchase order PDF. Order tracker per project.

### Phase 9: Xero Integration
- Connect Xero from studio settings (OAuth 2, one Xero organisation per studio), with a mapping screen for revenue and cost accounts, tax types (GST), tracking category per project, and branding theme.
- Contacts: clients and suppliers matched to existing Xero contacts or created, kept in sync both ways.
- Client invoicing: raise deposit, progress and final invoices from the approved schedule (client prices only), pushed to Xero as sales invoices, sent from Xero or from the platform with the Xero online invoice link. Payment status and amounts flow back by webhook and show on the project and in the client portal.
- Supplier side: a confirmed supplier order creates a bill in Xero with line items, trade cost and the supplier's invoice attached. Bills can be approved from the platform, and payment status flows back when paid.
- Supplier payments: the platform prepares and approves bills and can group them into a Xero batch payment for the bank file. The money itself moves through the studio's bank or Xero's payment flow, since the Xero API records payments but does not move funds. To be confirmed with Mark and the bookkeeper during the phase spec.
- Reconciliation view per project: invoiced, received, billed, paid, and actual margin against planned margin.
- Sync is idempotent with a visible sync log, retry on failure, and a clear reconnect prompt when the Xero connection expires.

### Phase 10: Hardening and Launch
- Help content pass: every screen has tooltips and an article, getting started guides for designers and for clients, first run walkthrough, and a review that support requests land correctly.
- Validation pass: audit every form against its schema, including file uploads and money fields, with Playwright tests for the error states.
- Marketing site on `www`, SEO metadata in Title Case.
- Security review (tenant isolation, share links, upload handling, credential encryption), rate limits on OTP and public routes, BotID on login.
- Backups and Neon branching for previews, error monitoring, AI spend budget alerts in AI Gateway, privacy policy and terms.
- Designer onboarding session and feedback loop.

## Needed from Mark

- Resend account access and DNS for the sending domain, plus inbound domain for supplier replies.
- MessageMedia API key and secret, and the sender ID.
- First list of trade suppliers with site URLs, discount terms and any trade logins.
- A real past project (proposal, plans, room photos, inspiration) to use as the test fixture.
- Confirmation of primary domain and whether to rename the repo and Vercel project to `studioanju`.
- Xero: a Xero developer app (client ID and secret), access to a demo company for testing, then the live Anju Designs organisation, plus the chart of accounts codes to map to.
- Oxylabs credentials if and when a supplier site needs it.
- Support inbox address for help requests, and a vector logo if one exists.

## Risks (additions)

- **Xero payments scope:** the API records bills and payments but does not transfer money. The plan covers bills, approval, batch preparation and status sync. Confirm this meets "supplier payments" before Phase 9.
- **Pinterest access:** Pinterest limits automated access and its API needs app approval. Public boards via feed are the reliable baseline; pin counts per sync may be capped.
- **Oxylabs cost:** billed by usage, so the proxy is a per supplier opt in with usage shown in the scrape run log.

## Risks

- **Scraping fragility and supplier terms:** sites change and some forbid automated access. Mitigated by tiered adapters, run monitoring, manual and CSV fallback, and asking suppliers for feeds.
- **Plan extraction accuracy:** handled by the mandatory correction editor.
- **Render fidelity:** AI images will not match products perfectly. Mitigated by reference images, versioning and the indicative caption.
- **AI cost:** image generation is the main spend. Per studio budgets and usage reporting from Phase 0.
- **Data location:** database, files and functions sit in Sydney, but AI Gateway calls process content with overseas model providers. To be stated in the privacy policy.

## Verification

- **Each phase:** `pnpm typecheck && pnpm lint && pnpm test`, Playwright run against the preview deployment, then a manual walkthrough of the phase's flow using the real fixture project.
- **Tenancy:** automated test that a second seeded studio and an uninvited client cannot read or write any other studio's or project's rows.
- **Pricing:** unit tests for discount rules, overrides, GST, rounding and the optimiser (known inputs with known best answer; never exceeds budget).
- **Scraping:** recorded fixtures per supplier adapter, plus a live run checked in `scrape_runs`.
- **Auth and links:** OTP expiry and attempt limits; a one time link works exactly once and fails after expiry.
- **End to end acceptance:** create a project from the fixture proposal, add inspiration, ingest a plan, get recommendations within budget, generate a render, send a one time link, approve as the client on an iPad, send a supplier request and receive a reply into the thread, then invoice the client and bill the supplier through Xero.
- **Xero:** against the Xero demo company, raise a deposit invoice, mark it paid in Xero and see the status return; create a bill from a supplier order; rerun the sync and confirm no duplicates.
- **Pinterest:** import a public board, add a pin on Pinterest, re-sync and see it appear.
- **Forms:** Playwright tests submit each form empty and with bad values and assert inline errors and no server call; server actions reject invalid payloads sent directly.
- **Help:** a script checks every app route has a help article and that tooltip keys resolve; send a support request and confirm receipt.
- **Platform:** confirm Neon region is `ap-southeast-2`, functions run in `syd1`, and Analytics, Speed Insights and AI Gateway usage show data in the Vercel dashboard.

# Architecture

How Studio Anju is put together and why. Written against the code as of 14 December 2026. For what each screen does see [FEATURES.md](FEATURES.md). For tables see [DATA-MODEL.md](DATA-MODEL.md).

## What It Is

Studio Anju runs an interior design project from brief to delivered furniture: brief and budget, inspiration, supplier catalogue, selections priced against budget and margin, floor plans and 3D, AI renders, client presentations and approvals, supplier ordering, and invoicing through Xero.

It is one Next.js application, one Postgres database and one private file store. There are no separate services to run.

## The Pieces

```mermaid
flowchart LR
  subgraph People
    S[Studio admins and designers]
    C[Clients]
  end
  subgraph Vercel
    P[proxy.ts<br/>host routing and sign in check]
    A[Next.js app<br/>pages, server actions, API routes]
    W[Vercel Workflow<br/>background jobs]
    CR[Vercel Cron<br/>scheduled jobs]
  end
  DB[(Neon Postgres<br/>Sydney, pgvector)]
  B[(Vercel Blob<br/>private files)]
  G[Vercel AI Gateway<br/>text, vision, images, embeddings]
  R[Resend<br/>email out and in]
  M[MessageMedia<br/>text messages]
  X[Xero<br/>invoices, bills, payments]
  SUP[Supplier websites<br/>optionally through Oxylabs]

  S --> P --> A
  C --> P
  A --> DB
  A --> B
  A --> G
  A --> R
  A --> M
  A <--> X
  A --> W
  CR --> A
  W --> DB
  W --> G
  W --> SUP
  R -- supplier replies --> A
```

| Piece | Choice | Notes |
|---|---|---|
| App | Next.js 16 App Router, React 19, TypeScript | Cache Components are on. Signed in pages export `instant = false`. The middleware file is `proxy.ts` |
| Styling | Tailwind v4, shadcn components on Base UI | Theme in `app/globals.css`. Light theme only |
| Database | Neon Postgres in Sydney, Drizzle ORM over HTTP | No interactive transactions over the HTTP driver. Writes that must not race are single statements |
| Files | Vercel Blob, private store | Every file is served through a route that checks the studio |
| Sign in | Better Auth: email one time codes and passkeys | Invitation only. Sessions in Postgres |
| AI | AI SDK through the Vercel AI Gateway | One model per job, named in `lib/ai/models.ts` |
| Background jobs | Vercel Workflow | `workflows/` |
| Scheduled jobs | Vercel Cron, set in `vercel.ts` | Four jobs, each guarded by `CRON_SECRET` |
| Email | Resend | Sending, and supplier replies by signed webhook |
| Text messages | MessageMedia | Client notices |
| Accounting | Xero | OAuth per studio |
| Hosting | Vercel, functions in `syd1` | Next to the database |

## Folder Map

```
app/
  (app)/            signed in workspace: dashboard, projects, clients, catalogue, suppliers, settings, help, portal
  (auth)/sign-in    sign in screen
  present/          one time link entry and the presentation a client sees
  api/              auth, file serving, uploads, webhooks, scheduled jobs, Xero connect
  page.tsx          holding page for the public site
components/         screens' client components, grouped by area. ui/ is the shared kit, form/ the form fields, shell/ the menus
content/help/       help articles (MDX) and registry.ts, which maps every screen to an article
lib/
  auth/             Better Auth setup, session helpers, the permission table
  db/               Drizzle client, schema/ by area, migrations/, audit log helper
  validation/       one zod schema per form, shared by browser and server
  pricing/          money, GST, trade cost, budgets, the best margin optimiser. Pure functions
  selection/        client price and margin figures, schedule loading
  catalogue/        product upsert, CSV price lists, queries
  scraping/         supplier website imports
  ai/               one file per AI job, plus models.ts
  plans/            plan geometry, turning an AI read into a plan, furniture placement
  renders/          render prompts and generation
  inspiration/      link previews, Pinterest boards, image checks, analysis
  presentations/    one time links, who may view, what a deck contains, notices
  orders/           supplier emails, purchase order PDF, reply webhook checks
  xero/             Xero connection, payloads, sync, a pretend Xero for tests
  security/         rate limits
  net/              safeFetch for any address a person supplies
  crypto/           encryption for stored secrets
  email/ sms/ storage/ jobs/ studio/ help/
workflows/          background jobs
e2e/                browser tests (Playwright)
tests/              unit tests (Vitest)
docs/               this documentation
```

## How a Request Is Handled

1. **`proxy.ts`** runs first. It sends `app.` paths requested on `www.` to the app host, sends `/` on the app host to the dashboard, and redirects to sign in when a protected path has no session cookie. That cookie check is only a fast path. It is not the security boundary.
2. **The page or server action** calls `requireContext()` or `requirePermission(action)` from `lib/auth/session.ts`. This reads the real session, finds the person's membership, and returns `{ user, studio, role }`. Everything after that uses `ctx.studio.id`.
3. **Queries** always filter by `studioId`. Where an id arrives from the browser (a project, a room, an item), the query filters by that id and the studio together, so an id from another studio finds nothing.
4. **Mutations** are server actions. Each one parses its input with the same zod schema the form used, checks permission, writes, records an audit entry where it matters, and returns `{ ok: true }` or `{ ok: false, fieldErrors | formError }`. They do not throw for expected problems.

Pages are server components that read data and pass plain values to client components for the interactive parts.

## Studios, People and Roles

The platform is built for many studios. One is in use.

- A **studio** owns everything. Every studio owned table has a `studio_id`. `tests/isolation.test.ts` fails if a new table lacks one and is not on a short list of deliberately shared tables.
- A **person** (`users`) can belong to studios through `memberships`, each with a role.
- **Roles** are `studio_admin`, `designer` and `client`. What each may do is one table in `lib/auth/permissions.ts`, read with `can(actor, action)`. A platform level `super_admin` passes every check.

| Action | Studio admin | Designer | Client |
|---|---|---|---|
| Manage team, branding, pricing policy, accounting | Yes | No | No |
| Manage suppliers and catalogue | Yes | Yes | No |
| Manage projects, see costs and margin | Yes | Yes | No |
| View presentations they are invited to, comment, approve | Yes | Yes | Yes |
| Ask for support, manage their own passkeys | Yes | Yes | Yes |

**Clients never see trade cost, supplier names or margin.** This is enforced where data is prepared for them (`lib/presentations/content.ts` builds what a deck contains from client prices only), not by hiding things in the page.

## Signing In

Better Auth, configured in `lib/auth/index.ts`.

- **Email codes:** six digits, stored hashed, ten minute life, five attempts. Sign up is off, so an unknown address gets no account.
- **Passkeys:** optional, added by a signed in person on the Security screen. The person is emailed when one is added.
- **Sessions:** fourteen days, stored in Postgres.
- **Limits:** counted in the `rate_limits` table so they hold across server instances. See [SECURITY.md](SECURITY.md).
- **One time presentation links** are separate from accounts. See below.

## Money

All money is whole cents in integers. Prices are stored including GST unless a name says otherwise. The rules live in `lib/pricing` and `lib/selection/figures.ts` as pure functions with unit tests. No AI model ever calculates a price.

- **Trade cost** (`lib/pricing/trade.ts`): a saved trade price if there is one, otherwise retail less the best matching discount rule (by brand or category), otherwise retail less the supplier's default discount.
- **Client price** (`sellPrice` in `lib/selection/figures.ts`): per project, either the retail price, trade cost plus a markup, or retail less a discount. Any item can carry its own client price, which wins.
- **Margin** is client price less trade cost, both with GST taken out.
- **Best margin within budget** (`lib/pricing/optimise.ts`): picks one option per item to earn the most margin without exceeding any room budget or the project budget, and without dropping below a chosen style fit. It is an exact method (a multiple choice knapsack solved on a grid), not a guess, and it leaves locked items alone.

## Background Jobs

Slow work runs on Vercel Workflow so it survives a function ending and retries a failed step.

| Job | File | Started by |
|---|---|---|
| Import a supplier's range | `workflows/scrape-supplier.ts` | The supplier screen, or the hourly schedule |
| Read an uploaded proposal | `workflows/jobs.ts` | Uploading a document |
| Read an uploaded plan | `workflows/jobs.ts` | Uploading a plan |
| Make a render | `workflows/jobs.ts` | Asking for a render |
| Analyse inspiration images | `workflows/jobs.ts` | Adding inspiration |
| Catalogue upkeep (style vectors, picture copies) | `workflows/jobs.ts` | After price list imports |
| Write up a meeting (transcribe each part, then draft) | `workflows/assistants.ts` | Finishing a recording, an upload or typed notes |
| Weekly project summaries and their email | `workflows/assistants.ts` | The Monday cron |

`lib/jobs/start.ts` starts them. If a workflow cannot be started, it falls back to running the work after the response is sent, so a job is never silently dropped. Each record has a status the screen polls (`reading`, `generating` and so on).

Workflow's local mode needs Node 22.13 or later, which is why the project uses Node 24.

| Scheduled job | When (Brisbane time) | What |
|---|---|---|
| `/api/cron/scrape-due` | Hourly | Starts any supplier import that is due |
| `/api/cron/pinterest-sync` | 3 am | Brings new pins in from linked boards |
| `/api/cron/xero-sync` | 5 am | Checks invoices and bills still open in Xero |
| `/api/cron/presentation-reminders` | 9 am | One reminder for presentations waiting three days. Also clears old rate limit counters |
| `/api/cron/weekly-summaries` | 7 am Monday | Summarises last week for every active project, then emails each designer and studio admin |

## AI

Every AI job is one function in `lib/ai`, called through the gateway with a model named in `lib/ai/models.ts`.

| Job | Model role | File |
|---|---|---|
| Read a proposal into a brief, rooms and budget | extraction | `extract-brief.ts` |
| Write a client proposal | writing | `generate-proposal.ts` |
| Describe an inspiration image | vision | `analyse-image.ts` |
| Summarise a style profile | writing | `style-profile.ts` |
| Make a concept image from words | image | `concept-image.ts` |
| Suggest what a room needs | extraction | `suggest-slots.ts` |
| Rank products for an item and say why | extraction | `rank-products.ts` |
| Read a floor plan | vision | `extract-plan.ts` |
| Make or change a room render | render | `render-room.ts` |
| Read products from a web page | extraction | `extract-products.ts` |
| Adapt a supplier email | writing | `draft-supplier-email.ts` |
| Turn text into a vector for style matching | embedding | `embed.ts` |

Rules that hold everywhere:

- **AI proposes, the designer decides.** Every result lands as a draft or a suggestion with an accept step. Nothing AI wrote reaches a client or supplier until a designer sends it.
- Structured results use a zod schema. The gateway rejects schemas with more than 16 nullable fields, so wide schemas use empty strings on the wire and are converted afterwards.
- `AI_MOCK=1` returns fixed results for tests and is ignored in production.
- Product matching uses 1,536 number vectors in Postgres (`pgvector`), compared by cosine distance.

## Supplier Imports

`lib/scraping/run.ts` walks a queue of tasks for one supplier, trying the cheapest source first:

1. **Product feed** (Shopify stores publish one).
2. **Sitemap**, found from `robots.txt` or the usual address. A sitemap named for products is trusted. Otherwise pages are picked by address. Each product page is read from its structured product block, or failing that its link preview tags.
3. **AI page reading**, for pages with no structured data.
4. **Signed in trade portal**: the app signs in through the portal's login form, keeps the session cookie encrypted for the run, and saves the prices it finds as trade prices.

Products are matched on the supplier's own id, so running an import twice changes nothing. Each price change is written to price history. Only a complete, clean run may mark a product as no longer listed. `robots.txt` is honoured and requests are spaced out. Oxylabs is a proxy that can be switched on per supplier for sites that block direct requests. It is used for nothing else.

## Files

Files live in a private Vercel Blob store under `studios/{studioId}/projects/{projectId}/...`. Browsers upload straight to the store through `/api/uploads`, which issues a short lived token only after checking the person and the project. Files are checked by their content, not their name. Every read goes through a route that checks the studio first, for example `/api/renders/[renderId]/image`.

## Client Presentations and One Time Links

A presentation is an ordered set of sections built from a project. A client reaches it one of two ways:

- **Invited client:** signs in with their email and sees presentations for projects they are a member of.
- **One time link:** a long random token, stored only as a hash. Pressing Open on the link page spends it and sets a cookie that lasts until the link's expiry, limited to that one presentation. Opening is a button press, not a page load, so a mail scanner previewing the link does not use it up.

`lib/presentations/access.ts` is the single gate for every presentation page, image and action.

## Xero

`lib/xero` holds everything. A studio admin connects one Xero organisation. Tokens are encrypted and refreshed on demand.

- **Out:** client invoices and supplier bills, with contacts matched by name or created. Every send carries an idempotency key and a document that already has a Xero id is updated, never recreated.
- **Back:** status and payments, by signed webhook, by the daily job, and by a button.
- `XERO_MOCK=1` swaps in a pretend Xero (`lib/xero/mock.ts`) for local work and tests. It is ignored in production.

Xero has not yet been run against a real organisation. See [STATUS.md](STATUS.md).

## Help Is Part of the Build

Every screen maps to a help article in `content/help/registry.ts` and every tooltip links to one. `tests/help.test.ts` fails the build if a screen or tooltip is missing its article.

## Testing

- **Unit tests** (`tests/`, Vitest): pricing, the optimiser, plan geometry, importer parsing, Xero sums and payloads, permissions, validation, help coverage, studio isolation.
- **Browser tests** (`e2e/`, Playwright): each area end to end against a real dev server and the real database, in throwaway studios that are removed afterwards. They run on desktop, with a device audit on an iPhone and an upright iPad.
- **CI** (`.github/workflows/ci.yml`): types, lint and unit tests on every pull request. Vercel builds a preview of each one, which proves the production build. Browser tests are run locally, not in CI, because they need the database and take several minutes.

See [DEVELOPMENT.md](DEVELOPMENT.md) for how to run them.

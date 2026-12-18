# Architecture

How Studio Anju is put together. This page is the overview. Each topic has its own focused page under [architecture/](architecture/), listed at the end.

For what each screen does see [FEATURES.md](FEATURES.md). For tables see [DATA-MODEL.md](DATA-MODEL.md).

## What It Is

Studio Anju runs an interior design project from brief to delivered furniture. It is one Next.js application, one Postgres database and one private file store, hosted on Vercel in Sydney. There are no separate services to run. Slow work runs as background jobs inside the same deployment.

## System Context

Who uses the platform and which outside services it talks to.

```mermaid
flowchart LR
  subgraph People
    ST["Studio admins and designers"]
    CL["Clients"]
    SU["Suppliers by email"]
  end

  subgraph Platform["Studio Anju on Vercel, Sydney"]
    APP["Next.js application"]
    JOBS["Background jobs and cron"]
  end

  DB[("Neon Postgres")]
  BLOB[("Vercel Blob, private")]
  AI["Vercel AI Gateway"]
  MAIL["Resend email"]
  SMS["MessageMedia SMS"]
  XERO["Xero"]
  PAY["Stripe Checkout"]
  WEB["Supplier websites and Pinterest"]

  ST --> APP
  CL --> APP
  APP --> DB
  APP --> BLOB
  APP --> AI
  APP --> MAIL
  APP --> SMS
  APP <--> XERO
  APP <--> PAY
  APP --> JOBS
  JOBS --> DB
  JOBS --> AI
  JOBS --> WEB
  MAIL --> SU
  SU --> MAIL
  MAIL --> APP
```

Suppliers never sign in. They receive emails, and their replies come back through the mail provider's webhook.

## Inside the Application

```mermaid
flowchart TB
  REQ["Browser request"] --> PROXY["proxy.ts<br/>host routing and cookie check"]
  PROXY --> PAGES["Pages<br/>server components"]
  PROXY --> ACTIONS["Server actions<br/>all mutations"]
  EXT["Webhooks, cron and file requests"] --> API["API routes"]
  PAGES --> SESSION["lib/auth/session.ts<br/>session, studio, role"]
  ACTIONS --> SESSION
  API --> SESSION
  SESSION --> DOMAIN["lib domain code<br/>queries and pure rules"]
  DOMAIN --> DBX[("Postgres via Drizzle")]
  DOMAIN --> FILES[("Private file store")]
  ACTIONS --> START["lib/jobs/start.ts"]
  START --> WF["workflows<br/>durable jobs"]
  WF --> DOMAIN
```

| Layer | Where | What It Does |
|---|---|---|
| Edge routing | `proxy.ts` | Host based redirects and a fast session cookie check. Not the security boundary |
| Pages | `app/**/page.tsx` | Server components that read the session, load data and pass plain values to client components |
| Mutations | `app/**/*actions.ts` | Server actions. Validate with zod, check permission, write, audit, return a result object |
| API routes | `app/api/**/route.ts` | Sign in handler, private file serving, PDFs, upload tokens, webhooks, cron, Xero connect |
| Session and permissions | `lib/auth/` | Better Auth setup, `requireContext`, `requirePermission`, the role matrix |
| Domain code | `lib/<area>/` | Queries scoped by studio, and pure rule functions with unit tests |
| Background jobs | `workflows/`, `lib/jobs/start.ts` | Durable Vercel Workflow jobs for slow work |
| Scheduled jobs | `app/api/cron/`, `vercel.ts` | Four Vercel Cron routes |
| Schema | `lib/db/schema/` | Drizzle tables by domain, with migrations in `lib/db/migrations/` |
| Client components | `components/` | Interactive parts of each screen, grouped by area. `ui/` is the shared kit |
| Help | `content/help/` | Help articles in MDX and the registry that maps every screen to one |

## Building Blocks

| Piece | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 App Router, React 19, TypeScript | Cache Components are on. The middleware file is `proxy.ts` |
| Styling | Tailwind CSS v4, shadcn components on Base UI | Theme in `app/globals.css`. Light and dark themes through `next-themes` |
| Database | Neon Postgres, Drizzle ORM over Neon's HTTP driver | No interactive transactions. Writes that must not race are single statements |
| Vectors | Postgres `vector` extension, 1,536 dimensions | Style matching for inspiration and products |
| Files | Vercel Blob, private store | Every file is served through a route that checks the studio |
| Sign in | Better Auth with email one time codes and passkeys | Invitation only. Sessions in Postgres |
| AI | AI SDK through the Vercel AI Gateway | One model per task in `lib/ai/models.ts` |
| Background jobs | Vercel Workflow | `workflows/jobs.ts`, `workflows/scrape-supplier.ts` |
| Scheduled jobs | Vercel Cron in `vercel.ts` | Four jobs, each guarded by `CRON_SECRET` |
| Email | Resend | Sending, and supplier replies in by signed webhook |
| SMS | MessageMedia | Client notices, as an extra to email |
| Accounting | Xero | OAuth per studio, tokens encrypted at rest |
| Card payments | Stripe Checkout | Hosted payment page. Card details never reach the app |
| PDFs | `@react-pdf/renderer` | Proposals, schedules, moodboards, purchase orders |
| 3D | three.js through React Three Fiber | The 3D plan view |
| Bot check | Vercel BotID | On the sign in code request |
| Hosting | Vercel, functions in `syd1` | Next to the database |

## Folder Map

```
app/
  (app)/            signed in workspace: dashboard, inbox, projects, clients, catalogue,
                    suppliers, finishes, finance, settings, help, client portal, messages
  (auth)/sign-in    sign in screen
  present/          one time link entry, the presentation a client sees, live presenting
  sign/             signing a document from an emailed link
  api/              auth, uploads, file serving, PDFs, webhooks, cron, Xero connect, Ask AI
  privacy/ terms/   legal pages
  page.tsx          holding page for the public site
components/         client components by area. ui/ is the shared kit, form/ the form fields, shell/ the menus
content/help/       help articles (MDX) and registry.ts
lib/
  auth/             Better Auth setup, session helpers, the permission matrix, sign in tracking
  db/               Drizzle client, schema/ by domain, migrations/, audit helper
  validation/       one zod schema per form, shared by browser and server
  ai/               one file per AI task, plus models.ts
  ask/              Ask AI: prompt, tools and result shaping
  pricing/          money, GST, trade cost, budgets, the best margin optimiser
  selection/        client price and margin figures, lead time, schedule loading
  catalogue/        product upsert, CSV price lists, search, product looks
  scraping/         supplier website imports
  schemes/          AI room schemes
  plans/            plan geometry, AI plan reading, furniture placement
  renders/          render prompts and generation
  inspiration/      link previews, Pinterest boards, image checks, analysis
  moodboards/       moodboard layout and PDF
  presentations/    one time links, access, deck content, live presenting, notices
  signatures/       signing documents, hashes, notices
  orders/           supplier emails, purchase order PDF, reply webhook checks
  xero/             Xero connection, payloads, sync, a pretend Xero for tests
  payments/         card payments
  finance/          finance page figures, BAS periods, settings
  inbox/            the Needs You feed
  messages/         project messages
  portal/           what a client sees on their home
  projects/         project loading, stages, next step, activity
  site-visits/      site visit capture and processing
  schedules/        the furniture and finishes schedule document and PDF
  documents/        document reading and the proposal PDF
  finishes/         finishes library and samples
  team/             team rules and queries
  search/           search suggestions
  security/         rate limits
  net/              safeFetch for any address a person supplies
  crypto/           encryption for stored secrets
  email/ sms/ storage/ jobs/ studio/ help/ ui/
workflows/          background jobs
e2e/                browser tests (Playwright)
tests/              unit tests (Vitest)
scripts/            seed script
docs/               this documentation
```

## Rules That Hold Everywhere

| Rule | Where It Is Enforced |
|---|---|
| Every studio owned table carries `studio_id` and every query filters on it | `lib/auth/session.ts`, every `queries.ts`, `tests/isolation.test.ts` |
| Permissions are checked on the server in every page and action | `lib/auth/permissions.ts`, `tests/permissions.test.ts` |
| Clients never see trade cost, supplier names or margin | What a client sees is built from client prices only, in `lib/presentations/content.ts` and `lib/portal/` |
| Money is whole cents in integers. No AI model calculates a price | `lib/pricing/`, `lib/selection/figures.ts` |
| AI proposes and the designer decides | Every AI result is a draft or suggestion with an accept step |
| One zod schema per form, used in the browser and re-checked on the server | `lib/validation/` |
| Any address a person supplies is fetched only through `safeFetch` | `lib/net/safe-fetch.ts` |
| Files are private and served through a route that checks the studio | `lib/storage/`, the file routes under `app/api/` |
| Every screen has a help article | `content/help/registry.ts`, `tests/help.test.ts` |
| Slow work is a background job with a status the screen can poll | `lib/jobs/start.ts`, `workflows/` |

## Architecture Pages

| Page | What It Covers |
|---|---|
| [Request Flow](architecture/request-flow.md) | `proxy.ts`, route groups, how a page and an action are checked |
| [Rendering and Caching](architecture/rendering-and-caching.md) | Cache Components as used here, `instant = false`, streaming, refreshing after a change |
| [Authentication](architecture/authentication.md) | Email codes, passkeys, sessions, sign in records, rate limits |
| [Authorisation](architecture/authorisation.md) | Roles, the permissions helper, the role by permission matrix |
| [Multi-Tenancy](architecture/multi-tenancy.md) | Studios, memberships, studio scoping, the isolation test |
| [Background Work](architecture/background-work.md) | Every Vercel Workflow job and cron route with its trigger and purpose |
| [AI](architecture/ai.md) | Model registry per task, mock mode, what data is sent |
| [File Storage](architecture/storage.md) | The private store, upload tokens, serving routes |
| [Email and SMS](architecture/email-and-sms.md) | Sending, capture for tests, inbound supplier replies |
| [Notifications and Inbox](architecture/notifications-and-inbox.md) | How people are told things, and the Needs You feed |
| [Search](architecture/search.md) | Command palette, catalogue search, suggestions |
| [Pricing Engine](architecture/pricing-engine.md) | GST, trade cost, client price, margin, the optimiser |
| [Scraping Pipeline](architecture/scraping-pipeline.md) | Supplier import tiers and the task queue |
| [Xero Sync](architecture/xero-sync.md) | Connection, payloads, webhooks, daily check |
| [Card Payments](architecture/card-payments.md) | Hosted checkout, webhook, recording in Xero |
| [E-Signature](architecture/e-signature.md) | Document snapshot, hash, evidence |
| [Deployment and Environments](architecture/deployment.md) | Hosts, regions, environments, what runs where |

## Related

- [Key Decisions](DECISIONS.md)
- [Security](SECURITY.md)
- [Integrations](INTEGRATIONS.md)

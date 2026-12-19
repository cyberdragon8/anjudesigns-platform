# Studio Anju

The interior design platform for Studio Anju. It runs a project from brief to delivered furniture: brief and budget, inspiration, a trade supplier catalogue, AI room schemes, selections priced against budget and margin, floor plans and 3D, AI renders, client presentations and approvals, e-signature, supplier ordering, invoicing through Xero and card payments.

One Next.js application, one Postgres database and one private file store, hosted on Vercel in Sydney.

## What It Does

| Area | What the Studio Gets |
|---|---|
| Projects and rooms | A workspace per project with rooms, budgets, a stage and a suggested next step |
| Brief import | Upload a document or capture a site visit, and AI drafts the brief, rooms and budget for the designer to accept |
| Inspiration | Images from links, uploads and Pinterest boards, analysed into a style profile and arranged on a moodboard |
| Supplier catalogue | Suppliers with trade discounts, products imported from supplier websites or price lists, with price history |
| AI room schemes | Three schemes per room, built only from real products in the catalogue, each rendered |
| Selections | Items per room with product options, trade cost, client price and margin, and the best mix within budget |
| Floor plans and 3D | Plans uploaded and redrawn by AI or drawn by hand, furniture placed at true size, viewed in 3D |
| Renders | AI pictures of a room showing the products actually chosen |
| Presentations | Presentations sent to clients by invitation or a one time link, with comments and approvals per item |
| E-signature | Proposals and final selections signed on screen, with evidence kept |
| Ordering | Availability checks and purchase orders by email, with supplier replies filed on the order |
| Invoices and bills | Client invoices and supplier bills sent to Xero, with payments read back |
| Card payments | Clients pay an invoice by card on a hosted payment page |
| Finance | Project profit and loss, a GST and BAS guide, ageing and payments |
| Client portal | A client's own home: presentations, things to sign, invoices and messages |
| Help centre | An article for every screen, tooltips, and a support form |

Clients never see trade cost, supplier names or margin. Every AI result is a draft the designer accepts.

Each area has a guide under [docs/features/](docs/features/). Features still being built are listed in [docs/STATUS.md](docs/STATUS.md).

## Architecture

```mermaid
flowchart LR
  subgraph People
    S["Studio admins and designers"]
    C["Clients"]
    SUP["Suppliers by email"]
  end

  subgraph Vercel["Vercel, Sydney"]
    P["proxy.ts<br/>host routing and cookie check"]
    A["Next.js app<br/>pages, server actions, API routes"]
    W["Vercel Workflow<br/>background jobs"]
    CR["Vercel Cron<br/>scheduled jobs"]
  end

  DB[("Neon Postgres<br/>with pgvector")]
  B[("Vercel Blob<br/>private files")]
  G["Vercel AI Gateway"]
  R["Resend<br/>email out and in"]
  M["MessageMedia<br/>SMS"]
  X["Xero"]
  ST["Stripe Checkout"]
  WEB["Supplier websites"]

  S --> P --> A
  C --> P
  A --> DB
  A --> B
  A --> G
  A --> R
  A --> M
  A <--> X
  A <--> ST
  A --> W
  CR --> A
  W --> DB
  W --> G
  W --> WEB
  R --> SUP
  SUP --> R
```

A request passes through `proxy.ts`, then a page or server action reads the session and checks permission on the server, and every query is filtered by the studio from that session. Slow work, such as reading a document, making a render or importing a supplier, runs as a durable background job.

The full picture is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components), React 19, TypeScript |
| Styling | Tailwind CSS v4, shadcn components on Base UI, light and dark themes |
| Database | Neon Postgres with the `vector` extension, Drizzle ORM |
| Files | Vercel Blob, private store |
| Sign in | Better Auth: email one time codes and passkeys |
| AI | AI SDK through the Vercel AI Gateway, one model per task |
| Background jobs | Vercel Workflow |
| Scheduled jobs | Vercel Cron |
| Email | Resend |
| SMS | MessageMedia |
| Accounting | Xero |
| Card payments | Stripe Checkout |
| PDFs | `@react-pdf/renderer` |
| 3D | three.js with React Three Fiber |
| Forms and validation | React Hook Form, zod |
| Tests | Vitest for unit tests, Playwright for browser tests |
| Hosting | Vercel, functions in `syd1` |

## Quick Start

### Prerequisites

- Node 24 (`nvm use` reads `.nvmrc`). Node 22.13 or later is the minimum.
- pnpm.
- The Vercel CLI, signed in with access to the project.

### Environment

```bash
pnpm dlx vercel@latest link
pnpm dlx vercel@latest env pull .env.local
```

This writes `.env.local` with the database, file store and AI credentials. Never commit it. Every variable is described in [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md).

To work without calling AI, Xero or the payment provider, add `AI_MOCK=1`, `XERO_MOCK=1` and `STRIPE_MOCK=1` to `.env.local`.

### Install

```bash
pnpm install
```

### Database

```bash
pnpm db:migrate
SEED_ADMIN_EMAILS="you@example.com" pnpm db:seed
```

Check which database `.env.local` points at first. The project notes record that local work has shared its database with production, in which case what you change locally is real. See [docs/operations/migrations.md](docs/operations/migrations.md).

### Run

```bash
pnpm dev
```

Open `http://localhost:3000/sign-in` and sign in with the address you seeded. Without `RESEND_API_KEY`, the sign in code is printed in the terminal running `pnpm dev`.

### Test

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
```

`pnpm test` runs unit tests and needs no database. `pnpm test:e2e` runs browser tests against the database and file store in `.env.local`. Read [docs/operations/testing.md](docs/operations/testing.md) before running it.

## Commands

| Command | What It Does |
|---|---|
| `pnpm dev` | Run locally |
| `pnpm build` | Production build |
| `pnpm typecheck` | Generate route types, then check types |
| `pnpm lint` | Lint |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | Browser tests on desktop, tablet and phone profiles |
| `pnpm db:generate` | Write a migration after changing a schema file |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:seed` | Create the studio and its admins from `SEED_ADMIN_EMAILS` |

## Repository Map

```
app/            pages, server actions and API routes
  (app)/        the signed in workspace and the client portal
  (auth)/       sign in
  present/      what a client sees from a presentation link, and live presenting
  sign/         signing a document from an emailed link
  api/          auth, uploads, file serving, PDFs, webhooks, cron, Xero connect, Ask AI
components/     client components by area. ui/ is the shared kit
content/help/   help articles (MDX) and the registry that maps screens to articles
lib/            domain code: auth, db schema, validation, ai, pricing, scraping, xero,
                payments, signatures, presentations, finance, inbox, storage and more
workflows/      background jobs
e2e/            browser tests (Playwright)
tests/          unit tests (Vitest)
scripts/        the seed script
docs/           documentation
proxy.ts        host routing and the session cookie check
next.config.ts  Cache Components, security headers, MDX, Workflow
vercel.ts       region and cron schedules
```

## Documentation

Start at the [documentation index](docs/README.md).

| Read This | To Find Out |
|---|---|
| [docs/README.md](docs/README.md) | Every document, with one line each |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it is put together, with links to a page per topic |
| [docs/FEATURES.md](docs/FEATURES.md) | What each part does, with links to a guide per area |
| [docs/DATA-MODEL.md](docs/DATA-MODEL.md) | Every database table, with diagrams |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Running it locally, conventions, and recipes for common changes |
| [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) | Every environment variable and what happens without it |
| [docs/reference/routes.md](docs/reference/routes.md) | Every page and API route and who can reach it |
| [docs/SECURITY.md](docs/SECURITY.md) | What protects the data, and what is stored where |
| [docs/STATUS.md](docs/STATUS.md) | What is built, in development, not built and not yet proven |
| [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) | How to make a change |

Help for the people using the app is inside the app, under Help. Its articles are in `content/help/`.

## Ground Rules

The short version. [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) has the detail.

- **Studios are separate.** Every studio owned table carries `studio_id`. Read the session with `requireContext()` or `requirePermission()` and scope every query to `ctx.studio.id`.
- **Permissions are checked on the server**, in every page and server action, from `lib/auth/permissions.ts`.
- **Clients never see trade cost, supplier or margin.**
- **Money is integer cents**, through `lib/pricing`. No AI model calculates a price.
- **AI proposes, the designer decides.** Every AI result is a draft with an accept step.
- **Forms** have one zod schema in `lib/validation`, used by the browser and checked again on the server.
- **Addresses people supply** are fetched only with `safeFetch`. **Stored files** are private and served through a route that checks the studio.
- **Every screen has help.** `pnpm test` fails otherwise.
- **Signed in pages export `instant = false`**, and element ids come from `useId()`.

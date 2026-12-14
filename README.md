# AnjuStudio

The interior design studio platform by Anju Designs. It runs a project from brief to delivered furniture: brief and budget, inspiration, a trade supplier catalogue, selections priced against budget and margin, floor plans and 3D, AI renders, client presentations and approvals, supplier ordering, and invoicing through Xero.

One Next.js application, one Postgres database, one private file store, hosted on Vercel in Sydney.

## Documentation

| Read this | To find out |
|---|---|
| [docs/STATUS.md](docs/STATUS.md) | What is built, what is not proven yet, what is left |
| [docs/FEATURES.md](docs/FEATURES.md) | What each part does and where its code is |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it is put together and why |
| [docs/DATA-MODEL.md](docs/DATA-MODEL.md) | Every database table |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Running it locally, the rules the code follows, how to add to it |
| [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) | Every setting and what happens without it |
| [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) | Each outside service and how it is set up |
| [docs/SECURITY.md](docs/SECURITY.md) | What protects the data, and known gaps |
| [docs/LAUNCH.md](docs/LAUNCH.md) | The checklist for going live and looking after it |
| [docs/PLAN.md](docs/PLAN.md) | The original build plan |

Help for the people using the app is inside the app, under Help. Its articles are in `content/help/`.

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, shadcn components, Drizzle on Neon Postgres with pgvector, Vercel Blob, Better Auth (email codes and passkeys), the AI SDK through Vercel AI Gateway, Vercel Workflow and Cron, Resend, MessageMedia, Xero. Vitest and Playwright for tests.

## Quick Start

Use Node 24 (`nvm use`).

```bash
pnpm install
pnpm dlx vercel@latest link          # strikecyber/anjudesigns-platform
pnpm dlx vercel@latest env pull .env.local
pnpm db:migrate
SEED_ADMIN_EMAILS="you@example.com" pnpm db:seed
pnpm dev
```

Open `http://localhost:3000/sign-in`. Without `RESEND_API_KEY`, sign in codes are printed in the terminal running `pnpm dev`.

The database is shared with production. What you change locally is real. See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Run locally |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` | Types, lint and unit tests |
| `pnpm test:e2e` | Browser tests on desktop, iPad and iPhone. Starts its own server and cleans up after itself |
| `pnpm build` | Production build |
| `pnpm db:generate` / `pnpm db:migrate` | Create and apply database migrations |
| `pnpm db:seed` | Create the studio and admin users from `SEED_ADMIN_EMAILS` |

## Ground Rules

The short version. [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) has the detail and the reasons.

- **Studios are separate.** Every studio owned table carries `studio_id`. Read the session with `requireContext()` or `requirePermission()` and scope every query to `ctx.studio.id`.
- **Permissions are checked on the server**, in every page and server action, from `lib/auth/permissions.ts`.
- **Clients never see trade cost, supplier or margin.**
- **Money is integer cents**, through `lib/pricing`. No AI model calculates a price.
- **AI proposes, the designer decides.** Every AI result is a draft with an accept step.
- **Forms** have one zod schema in `lib/validation`, used by the browser and re-checked on the server.
- **Addresses people supply** are fetched only with `safeFetch`. **Stored files** are private and served through a route that checks the studio.
- **Every screen has help.** `pnpm test` fails otherwise.
- **Signed in pages export `instant = false`**, and element ids come from `useId()`.

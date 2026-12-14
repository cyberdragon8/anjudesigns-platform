# AnjuStudio

The interior design studio platform by Anju Designs. The full build plan is in [docs/PLAN.md](docs/PLAN.md).

## Stack

Next.js 16 (App Router), TypeScript, Tailwind v4, shadcn/ui, Drizzle on Neon Postgres (Sydney), Better Auth with email one time codes, Resend, Vercel.

## Getting Started

Use Node 24 (`nvm use`). Supplier imports run on Vercel Workflow, whose local mode needs Node 22.13 or later.

```bash
pnpm install
vercel link            # strikecyber/anjudesigns-platform
vercel env pull .env.local
pnpm db:migrate
SEED_ADMIN_EMAILS="you@example.com" pnpm db:seed
pnpm dev
```

Without `RESEND_API_KEY`, sign in codes are printed to the terminal running `pnpm dev`.

## Commands

| Command | What It Does |
| --- | --- |
| `pnpm dev` | Run locally |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` | Types, lint and unit tests |
| `pnpm test:e2e` | Browser tests (starts its own dev server, creates and removes its own test users) |
| `pnpm db:generate` / `pnpm db:migrate` | Create and apply database migrations |
| `pnpm db:seed` | Create the studio and admin users from `SEED_ADMIN_EMAILS` |

## Ground Rules

- **Tenancy:** every studio owned table carries `studio_id`. Read the session with `requireContext()` or `requirePermission()` from `lib/auth/session.ts` and scope every query to `ctx.studio.id`.
- **Permissions:** add actions to `lib/auth/permissions.ts` and check them on the server in every page and server action.
- **Forms:** one zod schema per form in `lib/validation`, used by the form (`components/form/field.tsx`) and re-checked in the server action.
- **Help:** every screen needs an entry in `routeHelp` (`content/help/registry.ts`) and every tooltip links to an article. `pnpm test` fails otherwise.
- **Money:** integer cents only, through `lib/pricing`. The model never calculates prices.
- **AI:** models are named in `lib/ai/models.ts` and called through the AI Gateway. Every AI result is a draft the designer accepts. Keep model output schemas to 16 or fewer nullable fields (a gateway limit). `AI_MOCK=1` returns fixed results for tests.
- **User supplied links:** fetch them only with `safeFetch` (`lib/net/safe-fetch.ts`), which refuses private and internal addresses. Check stored images with `sniffImage`, never by file name.
- **Stored files** are private. Serve them through a route that checks the studio, like `app/api/inspiration/[itemId]/image`.
- **Element ids:** use `useId()`. Next.js keeps the previous page mounted but hidden, so fixed ids collide.
- **Dynamic pages:** signed-in pages export `instant = false` because they depend on the session.

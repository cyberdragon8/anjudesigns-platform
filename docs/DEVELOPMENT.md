# Development

How to run Studio Anju locally, the rules the code follows, and how to add to it.

## Setting Up

You need Node 24 (`nvm use` reads `.nvmrc`), pnpm, and the Vercel CLI signed in to the `strikecyber` team. Node 22.13 or later is required because background jobs use Node's built in SQLite when run locally.

```bash
pnpm install
pnpm dlx vercel@latest link          # strikecyber/anjudesigns-platform
pnpm dlx vercel@latest env pull .env.local
pnpm db:migrate
SEED_ADMIN_EMAILS="you@example.com" pnpm db:seed
pnpm dev
```

Open `http://localhost:3000/sign-in`. Without `RESEND_API_KEY`, the sign in code is printed in the terminal running `pnpm dev`.

**There is one database, shared by production, previews and local work.** What you do locally is real. The browser tests work in their own throwaway studios for this reason. Giving previews their own database branch is a launch task in [LAUNCH.md](LAUNCH.md).

To work without calling AI or Xero, add `AI_MOCK=1` and `XERO_MOCK=1` to `.env.local`.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Run locally |
| `pnpm typecheck` | Types |
| `pnpm lint` | Lint |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | Browser tests on desktop, iPad and iPhone. Starts its own server on port 3100, creates its own studios and people, and removes them afterwards. About 8 minutes |
| `pnpm exec playwright test --project=desktop e2e/xero.spec.ts` | One browser test file |
| `pnpm build` | Production build |
| `pnpm db:generate` | Write a migration after changing a schema file |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:seed` | Create the studio and its admins from `SEED_ADMIN_EMAILS`. Safe to run again |

Before opening a pull request run `pnpm typecheck && pnpm lint && pnpm test && pnpm build`, and the browser tests for the area you changed.

## This Is Next.js 16

Some of it differs from older versions. Check `node_modules/next/dist/docs/` before assuming.

- **Cache Components are on.** A signed in page depends on the session, so it must export `export const instant = false`. A page that reads the session without it fails in development with an "uncached data" error.
- **The middleware file is `proxy.ts`**, not `middleware.ts`.
- **The previous page stays mounted but hidden** while you navigate. Two consequences:
  - Element ids must come from `useId()`. A fixed id can exist twice, and a label will point at the hidden copy.
  - In browser tests, filter locators to visible elements: `page.getByRole("button", { name }).filter({ visible: true })`.
- **`next dev` rewrites the "This is NOT the Next.js you know" block in `AGENTS.md`.** Commit it with your work.

## The Rules the Code Follows

These are enforced by review and, where marked, by a test.

1. **Scope every query to the studio.** Get `ctx` from `requireContext()` or `requirePermission(action)` and filter on `ctx.studio.id`. When an id comes from the browser, filter on the id and the studio together. *(New tables: `tests/isolation.test.ts`.)*
2. **Check permission on the server**, in every page and every server action. Add new actions to `lib/auth/permissions.ts`. *(`tests/permissions.test.ts`.)*
3. **One zod schema per form**, in `lib/validation`. The form uses it through `zodResolver`, and the server action parses its input with the same schema. Server actions return `{ ok: false, fieldErrors }` with the form's own field names so messages land beside the right field.
4. **Money is integer cents**, through `lib/pricing`. Never do money maths in a component, and never ask a model to.
5. **Clients never see cost, supplier or margin.** Build what a client sees from client prices only.
6. **AI results are drafts.** Add the model to `lib/ai/models.ts`, give the function a mock branch for `AI_MOCK`, and keep result schemas to 16 or fewer nullable fields.
7. **Any address a person supplies is fetched with `safeFetch`** (`lib/net/safe-fetch.ts`). Supplier sites go through `fetchSupplierPage`, which adds the crawler's name and the robots check.
8. **Files are private.** Store under the studio's path and serve through a route that checks the studio. Check uploads by content with `sniffImage`, not by name.
9. **Every screen has help.** Add the route to `routeHelp` in `content/help/registry.ts`, and give every `HelpTip` a tip in `lib/help/tips.ts` that links to an article. *(`tests/help.test.ts`.)*
10. **Slow work is a background job**, started through `lib/jobs/start.ts`, with a status the screen can poll and a way to retry when it fails.

## Writing for the Screen

- Page titles and buttons are in Title Case.
- No em or en dashes in text people read.
- No monospace numerals and no coloured status dots.
- Say what happened and what to do next. Never show a raw error.
- Controls must work by touch: `e2e/mobile.spec.ts` fails if a screen scrolls sideways on a phone or a control is under 40 pixels tall.

## Adding a Screen

1. Create `app/(app)/your/path/page.tsx`. Export `instant = false` and a `metadata` title. Call `requirePermission(...)` first.
2. Put queries in `lib/<area>/queries.ts`, each taking `studioId`.
3. Put the form schema in `lib/validation/<area>.ts`.
4. Put mutations in an `actions.ts` beside the page, with `"use server"` at the top.
5. Build the form as a client component with `components/form/field.tsx` (`TextField`, `SelectField`, `TextAreaField`, `CheckboxField`, `FormError`).
6. Add the route to `routeHelp`, and write or extend a help article in `content/help/`.
7. Add the menu link in `app/(app)/layout.tsx` if it belongs in the menu.
8. Add a browser test.

## Changing the Database

1. Edit the schema file in `lib/db/schema/`.
2. `pnpm db:generate` writes a numbered SQL file in `lib/db/migrations/`. Read it.
3. `pnpm db:migrate` applies it. Because the database is shared, this changes production. Additive changes (new tables, new nullable columns) are safe to apply before the code merges. Anything that removes or renames needs a plan.
4. Commit the schema file, the SQL file and the files under `migrations/meta/` together.

## Adding a Background Job

1. Write the work as a plain function in `lib/`.
2. Add a workflow in `workflows/jobs.ts`: a function with `"use workflow"` that calls step functions marked `"use step"`. Steps can use Node and are retried. The workflow function itself only orchestrates.
3. Add a starter to `lib/jobs/start.ts`.
4. Pass ids, not objects. Everything passed between steps must be plain data.

## Tests

**Unit tests** live in `tests/` and cover pure code. Run one file with `pnpm exec vitest run tests/pricing.test.ts`.

**Browser tests** live in `e2e/`.

- `global-setup.ts` creates three throwaway studios and a set of people (`e2e/fixtures.ts`). `global-teardown.ts` removes them and their files.
- `signIn(page, email)` signs someone in by reading the code from the captured email file.
- Emails and texts are captured to files, not sent. Read them with `mailTo(address)`.
- AI and Xero are mocked. Rate limits are off.
- Tests share the real database, so give records names unique to the test and never assert on totals across the studio.

## Pull Requests

Work so far is a stack of pull requests, each based on the one before, because each phase builds on the last. Merge them in number order. New work should branch from `main` once the stack is merged.

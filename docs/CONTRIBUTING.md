# Contributing

How to make a change to Studio Anju: branching, what a pull request must include, and what a reviewer looks for.

Read [Development Guide](DEVELOPMENT.md) first for setup and conventions.

## Workflow

```mermaid
flowchart LR
  A["Branch from main"] --> B["Change code, tests, help and docs together"]
  B --> C["Run the checks"]
  C --> D["Open a pull request"]
  D --> E["Review"]
  E --> F["Merge"]
```

1. Branch from `main`. Name the branch for what it does, such as `feat/room-templates` or `fix/plan-save`.
2. Keep a pull request to one subject. A reviewer should be able to hold it in their head.
3. Change the code, its tests, its help article and its documentation in the same pull request.
4. Run the checks below.
5. Open the pull request and describe what changed and how you tested it.

## Checks Before Review

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

Then run the browser tests for the area you changed, having read the database caveat in [Testing](operations/testing.md).

CI runs typecheck, lint and unit tests on every pull request. Vercel builds a preview, which proves the production build.

## What a Pull Request Must Include

| If You | Also |
|---|---|
| Add a page | Add it to `routeHelp`, write or extend a help article, add a browser test, add it to [Routes](reference/routes.md) |
| Add a server action | Check permission first, parse input with a shared zod schema, scope by studio, add it to [Server Actions](reference/server-actions.md) |
| Add or change a table | Include the migration SQL and the `meta/` files in the same commit, and update [Data Model](DATA-MODEL.md) |
| Add an environment variable | Add it to `.env.example` if needed locally and to [Environment Variables](ENVIRONMENT.md), and make the code cope without it |
| Add an AI task | Add a mock branch, land the result as a draft, and add it to [AI](architecture/ai.md) with what it sends |
| Add a background job or cron route | Add it to [Background Work](architecture/background-work.md) |
| Add an outside service | Add it to [Integrations](INTEGRATIONS.md), give it a mock mode, and say in [Status](STATUS.md) whether it has been proven against the real service |
| Change who can do something | Update the matrix in `lib/auth/permissions.ts`, `tests/permissions.test.ts` and [Authorisation](architecture/authorisation.md) |
| Add a feature area | Add a guide under `docs/features/` using the template below, and list it in [Features](FEATURES.md) and the [documentation index](README.md) |

## Review Checklist

A reviewer checks these on every pull request.

| Check | Question |
|---|---|
| Studio scoping | Does every query filter by `ctx.studio.id`? Is an id from the browser matched with the studio? |
| Permission | Does every page and action check permission on the server? |
| Client safety | Could anything a client sees include trade cost, a supplier name or margin? |
| Money | Is every amount whole cents? Is all the maths in `lib/pricing/` or `lib/selection/figures.ts`? |
| Input | Is input parsed with the shared zod schema on the server? |
| Outside addresses | Is every address a person supplies fetched through `safeFetch`? |
| Files | Are files stored under the studio's path and served through a checking route? |
| Races | Is anything that must not happen twice done in one SQL statement? |
| Failure | Do expected problems return a result object with a plain message? Does a failed side effect leave the main action intact? |
| Secrets | Is anything sensitive encrypted at rest, kept out of logs and kept out of the browser? |
| Help and wording | Does the screen have help? Is the wording plain, in Title Case for titles and buttons, with no em or en dashes? |
| Touch and themes | Does it work on a phone, by touch, in both themes? |

## Commit Messages

The history uses short, plain sentences that say what changed for the person using the app, for example "Keep the plan editor in place when a plan is saved". Follow that style. One subject per commit.

## Code Style

- TypeScript throughout. ESLint with the Next.js configs is the only linter. There is no separate formatter config in the repository.
- Comments explain why, in plain sentences. The existing code is a good guide.
- Mark server only modules with `import "server-only"`.
- Import with the `@/` alias from the project root.
- Prefer a plain function in `lib/` with a unit test over logic in a component or an action.

## Documentation

Documentation lives in `docs/` and is part of the change.

| Rule | Detail |
|---|---|
| Accuracy over volume | Check every claim against the code. If something cannot be confirmed, write "Not confirmed in code" |
| Language | Plain English, Australian spelling, short sentences, Title Case headings, no em or en dashes, no emoji |
| Diagrams | Mermaid code blocks. Keep each small. Quote labels that contain punctuation |
| Reference material | Tables |
| No secrets | Environment variable names only, never values. No real names, addresses, emails or phone numbers. Use invented examples |
| Links | Relative links between documents. Check they resolve |
| Historical records | Do not edit `docs/PLAN.md`, `docs/specs/` or `docs/superpowers/`. They record what was planned at the time |

### Feature Guide Template

Each file under `docs/features/` uses these headings in this order:

1. Title and a one paragraph summary
2. What It Does
3. User Flow, with a Mermaid flowchart
4. Screens and Routes, as a table
5. Code Entry Points, as a table
6. Data Touched, as a table
7. Permissions
8. How It Works, with a sequence diagram where it helps
9. Edge Cases and Limits
10. Related

## Things Not To Do

- Do not run `pnpm db:migrate` without knowing which database `.env.local` points at.
- Do not commit `.env.local` or any secret.
- Do not add a public file address. Serve files through a route.
- Do not ask a model to calculate money.
- Do not send anything AI wrote to a client or supplier without a designer's accept step.
- Do not remove the generated Next.js block from `AGENTS.md`.

## Related

- [Development Guide](DEVELOPMENT.md)
- [Testing](operations/testing.md)
- [Deployment and Release](operations/deployment.md)
- [Key Decisions](DECISIONS.md)

# Scripts

Every command defined in `package.json`, and the other commands a developer uses.

The package manager is pnpm. Node 24 is pinned in `.nvmrc`. `package.json` requires Node 22.13 or later.

## Package Scripts

| Command | Runs | What It Does |
|---|---|---|
| `pnpm dev` | `next dev` | Runs the app locally on port 3000 with Turbopack |
| `pnpm build` | `next build` | Production build |
| `pnpm start` | `next start` | Serves a production build |
| `pnpm lint` | `eslint` | Lints the project with the config in `eslint.config.mjs` |
| `pnpm typecheck` | `next typegen && tsc --noEmit` | Generates route types, then checks types |
| `pnpm test` | `vitest run` | Unit tests in `tests/` |
| `pnpm test:e2e` | `playwright test` | Browser tests in `e2e/` on desktop, tablet and phone profiles. Starts its own server on port 3100 |
| `pnpm db:generate` | `drizzle-kit generate` | Writes a new numbered migration from changes to the schema files |
| `pnpm db:migrate` | `drizzle-kit migrate` | Applies migrations to the database in `.env.local` |
| `pnpm db:seed` | `tsx scripts/seed.ts` | Creates the first studio, its branding and admin users from `SEED_ADMIN_EMAILS`. Safe to run again |

## Useful Variations

| Command | What It Does |
|---|---|
| `pnpm exec vitest run tests/pricing.test.ts` | One unit test file |
| `pnpm exec vitest` | Unit tests in watch mode |
| `pnpm exec playwright test --project=desktop e2e/xero.spec.ts` | One browser test file on one profile |
| `pnpm exec playwright test --project=phone` | The device audit on the phone profile |
| `SEED_ADMIN_EMAILS="first@example.com,second@example.com" pnpm db:seed` | Seed two admins. The first becomes a platform `super_admin` if the seed creates the account |

## The Share Picture and Icons

`node scripts/build-share-image.mjs` draws the picture shown when a link is shared (`public/brand/studio-anju-share.png`) from the white wordmark in `public/brand/`, and makes the 192 pixel icon and `app/favicon.ico` from the main icon. The results are committed, so run it only when the brand changes. It uses `sips`, which ships with macOS, and fetches the body typeface from Google Fonts, falling back to a built-in typeface when offline. See [Page Titles and Metadata](metadata.md).

## Before Opening a Pull Request

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

Then run the browser tests for the area you changed. CI runs typecheck, lint and unit tests. It does not run the build or the browser tests.

## The Seed Script

`scripts/seed.ts` reads `.env.local` and:

1. Creates or renames the studio with slug `studio-anju`.
2. Creates its branding row with the logos that ship in `public/brand/`, if there is none.
3. For each address in `SEED_ADMIN_EMAILS`, creates the user if needed and adds a `studio_admin` membership.

It never deletes anything. Running it with no addresses still creates the studio.

The browser tests need the seeded studio to exist. Run the seed once before the first `pnpm test:e2e`.

## Database Commands and the Shared Database

`pnpm db:migrate` and `pnpm db:seed` act on whatever database `.env.local` points at. Read [Migrations](../operations/migrations.md) before running either.

## Related

- [Development Guide](../DEVELOPMENT.md)
- [Testing](../operations/testing.md)
- [Migrations](../operations/migrations.md)

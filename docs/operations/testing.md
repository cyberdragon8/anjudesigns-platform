# Testing

How the platform is tested, how to run each kind of test, and what to watch for.

## The Three Layers

```mermaid
flowchart LR
  U["Unit tests<br/>Vitest, tests/"] --> CI["CI on every pull request"]
  T["Typecheck and lint"] --> CI
  E["Browser tests<br/>Playwright, e2e/"] --> L["Run locally before a pull request"]
  P["Preview build on Vercel"] --> PR["Proves the production build"]
```

| Layer | Tool | Where | Runs In CI | Needs |
|---|---|---|---|---|
| Types | `tsc` after `next typegen` | Whole project | Yes | Nothing |
| Lint | ESLint with the Next.js configs | Whole project | Yes | Nothing |
| Unit tests | Vitest | `tests/*.test.ts` | Yes | Nothing. No database, no network |
| Browser tests | Playwright | `e2e/*.spec.ts` | No | The database, the file store, and a seeded studio |
| Production build | `next build` | Vercel preview | On Vercel, not in GitHub Actions | Environment variables |

CI is `.github/workflows/ci.yml`. It runs on every pull request and on pushes to `main`: install, `pnpm typecheck`, `pnpm lint`, `pnpm test`.

## Unit Tests

```bash
pnpm test
pnpm exec vitest run tests/pricing.test.ts
```

`vitest.config.mts` includes `tests/**/*.test.ts` and maps the `@/` alias to the project root. There are 36 test files.

Unit tests cover pure code: functions with no database or request access. The code is organised to make that possible. Rules live in plain modules, and the queries that feed them live beside them.

| Area | Test Files |
|---|---|
| Money and pricing | `pricing.test.ts`, `trade.test.ts`, `optimise.test.ts`, `finance.test.ts`, `card-payments.test.ts` |
| Access and safety | `permissions.test.ts`, `isolation.test.ts`, `validation.test.ts`, `team.test.ts` |
| Catalogue and imports | `scraping.test.ts`, `product-looks.test.ts`, `search.test.ts`, `suggest.test.ts` |
| Design tools | `plans.test.ts`, `layouts.test.ts`, `renders.test.ts`, `schemes.test.ts`, `moodboard-layout.test.ts`, `inspiration.test.ts` |
| Client facing | `presentations.test.ts`, `presentation-summary.test.ts`, `present-live.test.ts`, `signatures.test.ts`, `client-home.test.ts` |
| Operations | `orders.test.ts`, `xero.test.ts`, `inbox.test.ts`, `project-flow.test.ts`, `site-visits.test.ts`, `finishes.test.ts` |
| Documents | `documents.test.ts`, `proposal-pdf.test.ts`, `schedule-pdf.test.ts` |
| Help | `help.test.ts`, `help-content.test.ts` |
| Ask AI | `ask.test.ts` |

### Guard Tests

Three tests exist to stop a class of mistake, not to check one feature.

| Test | Fails When |
|---|---|
| `tests/isolation.test.ts` | A table has no `studio_id` and is not on the list of deliberately shared tables |
| `tests/help.test.ts` | A registered article has no file, a tooltip links to a missing article, or a signed in screen has no help article |
| `tests/help-content.test.ts` | A help article uses an unknown component or icon, or contains an em or en dash |

## Browser Tests

```bash
pnpm test:e2e
pnpm exec playwright test --project=desktop e2e/xero.spec.ts
```

`playwright.config.ts` sets this up:

| Setting | Value |
|---|---|
| Server | Starts its own `next dev` on port 3100. It does not reuse a running server |
| Workers | One. Tests run in order, not in parallel |
| Retries | None |
| Timeout | 90 seconds per test, because the dev server compiles each page on first visit |
| Traces | Kept for failures |

### Device Profiles

| Project | Device | Runs |
|---|---|---|
| `desktop` | Desktop Chrome | Every spec except `mobile.spec.ts` |
| `ipad` | iPad Pro 11, in Chromium | `shell.spec.ts` and `mobile.spec.ts` |
| `phone` | iPhone 14, in Chromium | `mobile.spec.ts` |

`mobile.spec.ts` is a device audit. It fails if a screen scrolls sideways or a control is too small to tap. Set `MOBILE_SHOTS` to a folder to save a picture of every screen.

### Mock Modes in Browser Tests

The test server is started with these switches. None of them works in production.

| Variable | Effect |
|---|---|
| `AI_MOCK=1` | AI tasks return fixed results |
| `XERO_MOCK=1` | A pretend Xero in `lib/xero/mock.ts` answers. `/api/xero/mock-pay` marks one of its documents paid |
| `STRIPE_MOCK=1` | A pretend checkout at `/api/payments/mock-checkout` stands in for the payment page |
| `RATE_LIMITS=off` | The app's own request limits are off, because tests sign the same people in many times |
| `EMAIL_CAPTURE_FILE` | Emails are written to a file. Tests read sign in codes and notices from it |
| `SMS_CAPTURE_FILE` | Texts are written to a file |
| `RESEND_API_KEY` set to empty | No real email is ever sent |
| Test only webhook signing values | Let tests send correctly signed Xero, Stripe and inbound mail webhooks to the app |

The signing values in `playwright.config.ts` are for tests only. They are not secrets and are not used anywhere else.

### Helpers

`e2e/fixtures.ts` provides:

| Helper | Purpose |
|---|---|
| `people` | The test accounts, all on a reserved test email domain |
| `signIn(page, email)` | Signs someone in by reading the code from the captured email file |
| `mailTo(address)` | Emails captured for an address |
| `latestCode(email)` | The most recent sign in code for an address |
| `projectTab`, `openProjectMore` | Find a project tab |
| `settled(page)` | Waits until the page has loaded its scripts, so a form is not filled before it is ready |

## The Shared Database Caveat

Browser tests are not isolated from real data. They run against the database and file store in `.env.local`. The existing project notes record that this is the same database production uses. Read this section before running them.

What `e2e/global-setup.ts` does before the tests:

1. Requires the seeded studio to exist. Run `pnpm db:seed` first.
2. Deletes any leftover test studios and test accounts from an interrupted run.
3. Creates three throwaway studios and one project in another studio for cross studio checks.
4. Creates the test accounts. Three of them, an admin, a designer and a client, are added as members of the seeded studio. The others belong to throwaway studios.

What `e2e/global-teardown.ts` does afterwards:

1. Deletes files under each throwaway studio's path in the file store.
2. Deletes the throwaway studios, which removes everything under them.
3. Deletes test support requests, audit entries by test accounts, test sign in codes and the test accounts.
4. Resets the seeded studio's branding colours to their defaults.

Consequences:

| Consequence | What To Do |
|---|---|
| For the length of a run, three test accounts are members of the real seeded studio | Do not run the browser tests while the studio is being shown to a client |
| Teardown resets the seeded studio's branding colours | If the studio has chosen its own colours, they need setting again after a run. Check before running against a database in real use |
| An interrupted run leaves test data behind | The next run cleans it up at the start |
| Tests share data with everything else in the database | Give records names unique to the test. Never assert on totals across a studio |
| A failure midway may leave files in the store | Teardown removes them on the next complete run |

The safest arrangement is a separate database branch for tests and previews. See [Migrations](migrations.md).

## Writing a Browser Test

- Use the throwaway studio accounts for anything that creates projects.
- Filter locators to visible elements, because Next.js keeps the previous page mounted and hidden: `page.getByRole("button", { name }).filter({ visible: true })`.
- Name things uniquely, for example with a timestamp.
- Read emails with `mailTo`. Do not expect real delivery.
- Add a cross studio check when you add a new kind of record: sign in as someone from another studio, open the record's address, and expect Not Found.

## What Is Not Covered by Tests

Mocks stand in for every outside service, so the tests cannot prove the real services behave as the mocks do. The launch notes list what needs a check against the real thing. See [Status](../STATUS.md) and [Launch Runbook](../LAUNCH.md).

## Related

- [Development Guide](../DEVELOPMENT.md)
- [Scripts](../reference/scripts.md)
- [Troubleshooting](troubleshooting.md)

# Deployment and Environments

Where the platform runs, how the hosts are laid out, and what differs between production, preview and local work.

## Deployment Diagram

```mermaid
flowchart TB
  subgraph Users
    BR["Browsers"]
  end

  subgraph Vercel["Vercel project"]
    direction TB
    EDGE["Vercel network<br/>TLS, static assets"]
    FN["Functions in syd1<br/>pages, actions, API routes"]
    WF["Vercel Workflow<br/>background jobs"]
    CR["Vercel Cron<br/>four schedules"]
    BLOB[("Vercel Blob<br/>private store")]
    GW["AI Gateway"]
    BOT["BotID"]
  end

  DB[("Neon Postgres<br/>Sydney")]

  subgraph Outside["Outside services"]
    RS["Resend"]
    MM["MessageMedia"]
    XE["Xero"]
    SP["Stripe"]
    OX["Oxylabs proxy<br/>optional"]
    MP["Model providers<br/>overseas"]
  end

  BR --> EDGE --> FN
  CR --> FN
  FN --> WF
  FN --> DB
  WF --> DB
  FN --> BLOB
  WF --> BLOB
  FN --> GW
  WF --> GW
  GW --> MP
  FN --> BOT
  FN --> RS
  FN --> MM
  FN <--> XE
  FN <--> SP
  RS --> FN
  WF --> OX
```

## Hosts

`NEXT_PUBLIC_ROOT_DOMAIN` sets the root domain and defaults to `studioanju.com.au`.

| Host | Serves | Behaviour in `proxy.ts` |
|---|---|---|
| `app.` plus the root domain | The product | `/` redirects to `/dashboard` |
| The root domain and `www.` | The public holding page, privacy and terms | Any app path redirects to the same path on the `app.` host |
| Any other host, such as a preview address or `localhost` | Everything | No host redirects |

Sign in is tied to the app host. Better Auth trusts the `app.` origin and the Vercel deployment addresses. See [Authentication](authentication.md).

## Configuration Files

| File | Sets |
|---|---|
| `vercel.ts` | Framework, the `syd1` region, and the four cron schedules. This replaces a `vercel.json` |
| `next.config.ts` | Cache Components, security headers, MDX, Workflow, external server packages |
| `drizzle.config.ts` | Where the schema and migrations are, and which connection string migrations use |
| `.nvmrc` | Node 24 |
| `package.json` | `engines.node` at 22.13 or later, pnpm as the package manager |
| `.github/workflows/ci.yml` | Typecheck, lint and unit tests |

## Environments

```mermaid
flowchart LR
  DEV["Local<br/>pnpm dev"] --> PR["Pull request"]
  PR --> CI["GitHub Actions<br/>typecheck, lint, unit tests"]
  PR --> PV["Vercel preview deployment<br/>proves the production build"]
  CI --> MG["Merge to main"]
  PV --> MG
  MG --> PD["Vercel production deployment"]
```

| | Local | Preview | Production |
|---|---|---|---|
| Started by | `pnpm dev` | A push to a branch with a pull request | A push to `main` |
| Address | `localhost:3000` | A Vercel deployment address | The `app.` host |
| `NODE_ENV` | `development` | `production` | `production` |
| Mock switches (`AI_MOCK`, `XERO_MOCK`, `STRIPE_MOCK`) | Honoured | Ignored, because `NODE_ENV` is `production` | Ignored |
| `RATE_LIMITS=off` | Honoured | Ignored | Ignored |
| Email and SMS capture files | Honoured | Ignored | Ignored |
| Better Auth rate limits | Off | On | On |
| Bot check | Skipped, not on Vercel | Runs | Runs |
| Cron jobs | Do not run. Call the route by hand | Do not run | Run |
| Background jobs | Workflow local mode, using Node's built in SQLite | Vercel Workflow | Vercel Workflow |
| Passkeys | Tied to `localhost` | Tied to the preview address, so they do not carry over | Tied to the production address |

The mock switches check `NODE_ENV`, not the Vercel environment. A preview deployment is a production build, so mocks are off there and it talks to the real services its environment variables point at.

## One Database

The existing project notes record that production, previews and local work share one database, and that giving previews their own database branch was a task still to do. Whether that has since changed cannot be confirmed from code, because it is a setting in Vercel and Neon, not in the repository. Treat any local or preview change as real until you have checked. See [Migrations](../operations/migrations.md) and [Testing](../operations/testing.md).

## Region and Data Location

| Data | Where |
|---|---|
| Database | Neon Postgres in Sydney |
| Functions | `syd1`, set in `vercel.ts` |
| Files | Vercel Blob. The existing notes record the store as being in Sydney. Not confirmed in code |
| AI processing | Model providers overseas, reached through the AI Gateway |
| Email, SMS, accounting, payments | Each provider's own infrastructure |

See [Security](../SECURITY.md) for what is stored where.

## Build

`pnpm build` runs `next build`. `pnpm typecheck` runs `next typegen` first, which generates the route types that pages use (such as `LayoutProps`), then `tsc --noEmit`.

Vercel builds every pull request as a preview. CI does not run the build or the browser tests. The preview build is what proves the production build.

## Related

- [Deployment and Release](../operations/deployment.md)
- [Environment Variables](../ENVIRONMENT.md)
- [Launch Runbook](../LAUNCH.md)
- [Monitoring](../operations/monitoring.md)

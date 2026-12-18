# Deployment and Release

How a change gets from a branch to production, and what to check along the way. For where things run, see [Deployment and Environments](../architecture/deployment.md).

## The Path to Production

```mermaid
flowchart TD
  A["Branch from main"] --> B["Make the change"]
  B --> C["Local checks<br/>typecheck, lint, unit tests, build"]
  C --> D["Browser tests for the area changed"]
  D --> E["Open a pull request"]
  E --> F["CI: typecheck, lint, unit tests"]
  E --> G["Vercel builds a preview"]
  F --> H{"All green and reviewed"}
  G --> H
  H -- Yes --> I["Merge to main"]
  I --> J["Vercel deploys production"]
  J --> K["Check the release"]
```

Vercel deploys from Git. A push to a branch with a pull request builds a preview. A push to `main` builds production. There is no separate deploy command in the repository.

## Before You Open a Pull Request

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

Then run the browser tests for the area you changed. Read [Testing](testing.md) first, because they write to the database.

## If the Change Includes a Migration

Migrations are applied by hand, not by the deployment. Read [Migrations](migrations.md).

| Change | Order |
|---|---|
| Additive: new table, new optional column | Apply the migration first, then merge the code |
| Anything that renames or removes | Split it into safe steps across more than one release |

## If the Change Needs a New Environment Variable

1. Add it in Vercel for Production and Preview before merging.
2. Add its name to `.env.example` if a developer needs it locally.
3. Add it to [Environment Variables](../ENVIRONMENT.md) with what happens without it.
4. Make the code behave sensibly when it is missing. The existing pattern is to switch the feature off and say so on a settings screen.

A variable whose name starts with `NEXT_PUBLIC_` is built into the browser bundle. Changing it needs a new build to take effect.

## Checking a Preview

A preview is a production build, so the mock switches are off and it talks to the real services its variables point at. On a preview, check:

- The pages you changed load, signed in as each role that can reach them.
- A client cannot reach studio pages and sees no cost, supplier or margin.
- Both themes, and a phone width.

Passkeys made on a preview address do not work elsewhere. Sign in with an email code.

## Checking a Release

After production deploys:

| Check | How |
|---|---|
| The deployment is the commit you expect | The footer shows the first seven characters of the commit |
| Sign in works | Sign in with an email code |
| No new errors | Search runtime logs for `request_error`. See [Monitoring](monitoring.md) |
| Scheduled jobs still listed | Cron Jobs in the Vercel project should show four |
| Background jobs run | Start something small, such as analysing an inspiration image |

## Rolling Back

Vercel keeps earlier deployments. Promote the previous production deployment from the Vercel dashboard to roll the code back.

A rollback does not undo a migration. If the release included a migration that the older code cannot work with, fix forward instead. This is another reason to keep migrations additive.

## Scheduled Jobs and Releases

Cron schedules live in `vercel.ts` and take effect when production deploys. Cron jobs run only against the production deployment.

## Release Notes for People Using the App

There is no changelog file in the repository. When a release changes how a screen works, update its help article in `content/help/` in the same pull request. `pnpm test` fails if a new screen has no article.

## First Time Setup of an Environment

The one time tasks for a new environment are in [Launch Runbook](../LAUNCH.md): domains, the sending domain for email, webhooks, the Xero app, seeding the first admins.

## Related

- [Deployment and Environments](../architecture/deployment.md)
- [Migrations](migrations.md)
- [Monitoring](monitoring.md)
- [Contributing](../CONTRIBUTING.md)

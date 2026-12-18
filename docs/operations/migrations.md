# Migrations

How the database structure changes, and how to change it safely.

## How It Works

The schema is TypeScript in `lib/db/schema/`. Drizzle Kit compares it with the last snapshot and writes a numbered SQL file. Applying migrations runs any files the database has not seen.

```mermaid
flowchart LR
  A["Edit a schema file"] --> B["pnpm db:generate"]
  B --> C["New SQL file and snapshot<br/>in lib/db/migrations"]
  C --> D["Read the SQL"]
  D --> E["pnpm db:migrate"]
  E --> F["Commit schema, SQL and meta together"]
```

| Part | Where |
|---|---|
| Schema | `lib/db/schema/*.ts`, exported from `lib/db/schema/index.ts` |
| Migrations | `lib/db/migrations/NNNN_name.sql` |
| Snapshots and journal | `lib/db/migrations/meta/` |
| Config | `drizzle.config.ts` |
| Connection used | `DATABASE_URL_UNPOOLED`, falling back to `DATABASE_URL`, read from `.env.local` |

There are 24 migrations, `0000` to `0023`.

## Commands

| Command | What It Does |
|---|---|
| `pnpm db:generate` | Writes a migration from schema changes. Touches no database |
| `pnpm db:migrate` | Applies unapplied migrations to the database in `.env.local` |

Migrations are not run automatically. Nothing in the build, the deployment or CI applies them. Someone runs `pnpm db:migrate` by hand.

## The Shared Database

The existing project notes record one database shared by production, previews and local work. If that is still so, `pnpm db:migrate` from a laptop changes production straight away, before the code that needs the change is deployed.

That makes the order of work matter:

| Kind of Change | Safe To Apply Before the Code Merges | Why |
|---|---|---|
| New table | Yes | Old code does not know it exists |
| New optional column | Yes | Old code ignores it |
| New required column with a default | Yes | Old inserts still work |
| New required column without a default | No | Old inserts fail |
| Rename a column or table | No | Old code breaks the moment it is applied |
| Drop a column or table | No | Old code breaks, and the data is gone |
| Change a column type | Usually no | Depends on the change |
| New value on an enum | Yes | Old code never writes it |
| Remove a value from an enum | No | Existing rows may hold it |

For anything in the "No" rows, split the change so each step is safe on its own:

1. Add the new thing. Deploy code that writes both old and new.
2. Copy the data across.
3. Deploy code that reads only the new.
4. Remove the old thing in a later migration.

## Checklist for a Schema Change

1. Edit the schema file. New tables need `studio_id`, or `tests/isolation.test.ts` fails.
2. Run `pnpm db:generate`.
3. Read the generated SQL. Check it does only what you meant. Drizzle Kit may ask whether a change is a rename or a drop and create. Answer carefully.
4. Run `pnpm test`.
5. Decide whether it is safe to apply before merging, using the table above.
6. Check which database `.env.local` points at.
7. Run `pnpm db:migrate`.
8. Commit the schema file, the SQL file and everything under `migrations/meta/` in one commit.
9. Update [Data Model](../DATA-MODEL.md).

## Merge Conflicts in Migrations

Two branches that each add a migration will both create a file with the same number and both edit `meta/_journal.json`. When that happens:

1. Take the other branch's migration files and journal as they are.
2. Delete your own generated SQL file and snapshot.
3. Run `pnpm db:generate` again so your change is written as the next number on top.

Do not edit a migration that has already been applied to a database. Write a new one.

## Extensions

Vector columns need the Postgres `vector` extension. It is enabled by a migration. A fresh database gets it when migrations are applied.

## Backups and Restore

Neon keeps a history that allows restoring to a moment in time from its console. How long that history is depends on the plan. The existing launch notes record that the project was on the free plan with a short history and a size limit, and that moving to a paid plan with at least seven days of history was a task before real client work. Whether that has been done is not confirmed in code.

Files in the file store are not versioned. A database restore does not bring back deleted files.

## Recommended Setup

A separate database branch for previews and tests removes most of the risk on this page. Neon can create a branch per preview deployment through its Vercel integration. This is a setting in Vercel and Neon, not in the repository.

## Related

- [Data Model](../DATA-MODEL.md)
- [Development Guide](../DEVELOPMENT.md)
- [Deployment and Release](deployment.md)
- [Launch Runbook](../LAUNCH.md)

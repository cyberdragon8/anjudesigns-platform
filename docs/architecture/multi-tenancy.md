# Multi-Tenancy

How the platform keeps one studio's data apart from another's. A tenant is a studio. The platform is built for many studios and one is in use.

## The Model

```mermaid
erDiagram
  studios ||--o{ memberships : "has"
  users ||--o{ memberships : "has"
  studios ||--o{ projects : "owns"
  projects ||--o{ project_members : "invites"
  users ||--o{ project_members : "is invited as"
```

| Thing | Meaning |
|---|---|
| `studios` | A design studio. Everything else belongs to one |
| `users` | A person. Not owned by a studio |
| `memberships` | Links a person to a studio with a role. Unique per studio and person |
| `project_members` | Links a client to a single project in a studio |

Everything runs on one deployment, one database and one file store. Separation is by a `studio_id` column on every row, not by separate databases.

## Resolving the Studio

The studio is never taken from the address or from anything the browser sends. It comes from the session.

`getContext()` in `lib/auth/session.ts` reads the session, then reads the person's memberships ordered by when they were created and takes the first. The result is `{ user, studio, role }`.

Two consequences:

- A person works in one studio. There is no studio switcher.
- `inviteTeamMember` refuses an email address that already belongs to another studio, with the message that it "cannot be added here yet". The schema allows a person to hold memberships in several studios, but the application does not yet support using more than the first.

## Scoping Every Query

Three habits keep data apart.

| Habit | Example |
|---|---|
| Take the studio from the context | `const ctx = await requirePermission("projects.manage")` then use `ctx.studio.id` |
| Filter every query by studio | `where(eq(clients.studioId, ctx.studio.id))` |
| When an id comes from the browser, match the id and the studio together | `where(and(eq(clients.studioId, ctx.studio.id), eq(clients.id, clientId)))` |

The third habit means an id from another studio finds nothing. The page shows Not Found, exactly as it would for an id that does not exist. Nothing reveals that the record exists elsewhere.

Query functions in `lib/<area>/queries.ts` take `studioId` as their first argument, so it is hard to forget.

Background jobs follow the same rule. Each workflow is started with the studio id and passes it to every step. See [Background Work](background-work.md).

## The Isolation Test

`tests/isolation.test.ts` reads every table from the Drizzle schema and fails when a table has no `studio_id` column and is not on a short list of deliberately shared tables.

| Shared Table | Why It Has No Studio |
|---|---|
| `users` | A person can belong to more than one studio. Access is through memberships |
| `sessions` | Sign in sessions, managed by the sign in library |
| `accounts` | Managed by the sign in library |
| `verifications` | One time codes, managed by the sign in library |
| `rate_limits` | Request counters keyed by address or person |
| `passkeys` | Belong to a person, not a studio |
| `studios` | The studios themselves |

The same test fixes which tables may have an optional `studio_id`: `audit_log`, `sign_in_events` and `support_requests`. These also record platform level events, such as a platform operator with no studio signing in.

A new table without `studio_id` fails the test until it is given the column or added to the list with a reason.

## Files

Files follow the same rule by path. Every stored file sits under `studios/{studioId}/`, and most under `studios/{studioId}/projects/{projectId}/`. Upload tokens are issued only for a path inside a project that belongs to the caller's studio, and every file is served by a route that loads the owning record by id and studio first. See [File Storage](storage.md).

## Shared by Design

| Thing | Scope |
|---|---|
| Catalogue, suppliers, finishes | Per studio. Each studio has its own catalogue. Nothing is shared across studios |
| Help articles | The same for every studio. They are files in the repository |
| AI models | The same for every studio, named in `lib/ai/models.ts` |
| Xero connection, branding, finance settings | One per studio |
| Environment variables | Per deployment, so shared by every studio. For example there is one Stripe account and one Xero app for the whole platform |

## Browser Tests

The browser tests create three throwaway studios and try to open another studio's project, plan, render, order and supplier, expecting Not Found each time. See [Testing](../operations/testing.md).

## Related

- [Authorisation](authorisation.md)
- [Request Flow](request-flow.md)
- [Data Model](../DATA-MODEL.md)

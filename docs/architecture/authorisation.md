# Authorisation

What each person is allowed to do. Authentication answers "who is this". Authorisation answers "may they do this".

## Roles

A person has one role in their studio, held on their `memberships` row.

| Role | Value | Who |
|---|---|---|
| Studio Admin | `studio_admin` | Runs the studio. Everything a designer can do, plus team, branding, pricing policy and accounting |
| Designer | `designer` | Runs projects, suppliers and the catalogue. Sees trade cost and margin |
| Client | `client` | Reviews what is shared with them on the projects they are invited to |

There is also a platform level role, `super_admin`, held in `users.platform_role`. It is for platform operators and passes every permission check.

## The Permissions Helper

All of it is one file, `lib/auth/permissions.ts`.

| Export | Purpose |
|---|---|
| `Action` | The union of every permission name |
| `can(actor, action)` | Returns true or false. `actor` is `{ platformRole, role }` |
| `permissionsFor(role)` | The list of actions a role holds |
| `allActions` | Every action, in display order |
| `roleLabels`, `actionLabels` | Plain words for the Team pages and the Roles and Permissions help article |

`can` works like this:

```mermaid
flowchart TD
  A["can(actor, action)"] --> N{"Is there an actor"}
  N -- No --> F["false"]
  N -- Yes --> S{"platformRole is super_admin"}
  S -- Yes --> T["true"]
  S -- No --> R{"Does the actor have a studio role"}
  R -- No --> F
  R -- Yes --> M{"Is the action in that role's list"}
  M -- Yes --> T
  M -- No --> F
```

## Role by Permission Matrix

Taken from the `matrix` constant in `lib/auth/permissions.ts`.

| Permission | In Plain Words | Studio Admin | Designer | Client |
|---|---|---|---|---|
| `studio.manage_team` | Add and remove people, change roles and sign people out | Yes | No | No |
| `studio.manage_branding` | Logos and colours on presentations, proposals and emails | Yes | No | No |
| `studio.manage_pricing_policy` | The target margin and how client prices are worked out | Yes | No | No |
| `studio.manage_accounting` | Connect Xero, approve and pay supplier bills | Yes | No | No |
| `suppliers.manage` | Trade discounts, product imports and price lists | Yes | Yes | No |
| `projects.manage` | Briefs, selections, renders, presentations and orders | Yes | Yes | No |
| `projects.view_costs` | Supplier prices, discounts and studio margin | Yes | Yes | No |
| `presentations.review` | View, comment on and approve what is shared | Yes | Yes | Yes |
| `support.request` | Send a request to the support team | Yes | Yes | Yes |

`tests/permissions.test.ts` checks this matrix.

## Where Checks Happen

Every check is on the server. Hiding a menu link or a button is for tidiness only.

| Place | How |
|---|---|
| Pages | `requirePermission(action)` at the top, or `requireContext()` when any signed in person may view |
| Project pages | `loadProject(params)` in `lib/projects/load.ts`, which requires `projects.manage` |
| Server actions | `requirePermission(action)` as the first line |
| API routes | `getContext()` then `can(...)`, answering 401, 403 or 404 |
| Menus and tabs | `can(actor, action)` decides which links are drawn in `app/(app)/layout.tsx` and the project layout |
| Parts of a page | `can(actor, "projects.view_costs")` decides whether cost and margin figures are loaded and shown |

## Checks Beyond the Matrix

Some access rules depend on the record, not only the role.

| Rule | Where |
|---|---|
| A client sees only projects they are a member of | `project_members`, checked in `lib/presentations/access.ts`, `lib/portal/`, `lib/messages/server.ts` and `lib/signatures/queries.ts` |
| A presentation viewer is the studio team, an invited client, or a guest holding a session from a one time link | `getViewer` in `lib/presentations/access.ts` |
| Only a client on an invoice's project can pay it by card | `startCardPayment` in `app/(app)/portal/pay-actions.ts` |
| A studio must keep at least one admin | The team actions in `app/(app)/settings/team/actions.ts` |
| A person acts only on their own sessions and passkeys on the Security page | `app/(app)/settings/security/actions.ts` |
| The Xero callback must be completed by the same person in the same studio who started it | `app/api/xero/callback/route.ts` |
| Ask AI is refused to clients, and cost figures are left out for anyone without `projects.view_costs` | `app/api/ask/route.ts` |

## What Clients Never See

Clients never see trade cost, supplier names or margin. This is not done by hiding columns in a page. It is done where the data is prepared:

- `lib/presentations/content.ts` builds what a presentation contains from client prices only.
- The client copy of the schedule PDF at `/api/present/[presentationId]/schedule-pdf` covers client prices only.
- Client invoices never carry trade cost.
- Clients cannot reach any page under `/projects`, `/catalogue`, `/suppliers`, `/finance` or `/settings` apart from `/settings/security`.

`e2e/presentations.spec.ts` searches the client's pages for cost and supplier text and fails if any appears.

## Adding a Permission

1. Add the name to the `Action` union.
2. Add it to each role's list in `matrix`.
3. Add its plain words to `actionLabels`.
4. Use it with `requirePermission` in the page and the action.
5. Update `tests/permissions.test.ts` and the matrix on this page.

## Related

- [Authentication](authentication.md)
- [Multi-Tenancy](multi-tenancy.md)
- [Routes](../reference/routes.md)
- [Server Actions](../reference/server-actions.md)

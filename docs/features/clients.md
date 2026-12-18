# Clients

A client is the person or household the studio is working for. The client record holds contact details and notes, and links the studio's projects for that client together. It is separate from a client's sign in account: a client record exists without anyone being invited to the portal.

## What It Does

- Lists every client in the studio by name, with how many projects each has.
- Adds and edits a client's name, email, phone, address and notes.
- Shows one client's page: their projects, budget across projects, what has been invoiced, paid and is owing, and who has portal access.
- Starts a new project already linked to the client.
- Creates a client on the fly from the project form or from an imported document.

## User Flow

```mermaid
flowchart TD
  A[Clients list] --> B[Add Client]
  A --> C[Open a client]
  B --> C
  C --> D[Edit contact details]
  C --> E[Start a New Project for this client]
  C --> F[Open one of their projects]
  G[Project form or imported document] -->|New client name| A
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/clients` | Clients list | Studio admin, designer |
| `/clients/new` | Add Client form | Studio admin, designer |
| `/clients/[clientId]` | Client page: key facts, projects, edit form, portal access | Studio admin, designer |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/clients/page.tsx` | List, using `listClientsWithCounts` |
| `app/(app)/clients/new/page.tsx` | Add Client |
| `app/(app)/clients/[clientId]/page.tsx` | Client page and its figures |
| `app/(app)/clients/actions.ts` | `saveClient` server action, create and update |
| `components/clients/client-form.tsx` | The form, a client component |
| `lib/projects/queries.ts` | `listClients`, `getClient`, `listClientsWithCounts` |
| `lib/validation/projects.ts` | `clientSchema`, shared by the form and the action |
| `app/(app)/projects/actions.ts` | `findOrCreateClient`, used by `saveProject` and `acceptDraft` |

## Data Touched

| Table | How It Is Used |
|---|---|
| `clients` | The record itself. Scoped by `studio_id` |
| `projects` | Linked by `client_id`. Deleting a client sets it to null on its projects |
| `invoices` | Read on the client page for Invoiced, Paid and Owing. Draft and voided invoices are left out |
| `project_members`, `users`, `sessions` | Read to list who has portal access to the client's projects and when they were last seen |
| `audit_log` | `client.created` and `client.updated` entries |

## Permissions

- All three screens and `saveClient` require `projects.manage`.
- Invoiced, Paid and Owing are shown only with `projects.view_costs`. Both studio roles have it today.
- Clients themselves have no access to these screens.

## How It Works

`saveClient` parses its input with `clientSchema`, lowercases the email, turns empty strings into nulls, and inserts or updates the row inside the studio. An update that finds no row returns a form error and writes nothing.

When a project is saved with a new client name, or an imported draft carries a client name, `findOrCreateClient` looks for a client with exactly that name in the studio and reuses it. Otherwise it creates one. From an imported draft it also stores the email and phone found in the document.

The client page works its figures out on each request. Total Budget is the sum of the client's project budgets. Portal Access counts distinct people invited to any of the client's projects through `project_members`. Inviting someone is done from a presentation (see [Presentations and Approvals](presentations-and-approvals.md)), not from this page.

## Edge Cases and Limits

- Matching by name is exact and case sensitive in the database query, so "Lee Household" and "lee household" would become two clients.
- There is no delete client action in the code.
- The email on a client record is for reference. It is not used to invite the client. Invitations take their own email address.
- Validation: name 2 to 120 characters, phone 6 to 20 characters of digits, spaces, plus, brackets or hyphens, address up to 300 characters, notes up to 4,000.
- The client page reads every project in the studio and filters in memory.

## Related

- [Projects and Rooms](projects-and-rooms.md)
- [Documents and Brief Import](documents-and-brief-import.md)
- [Client Portal](client-portal.md)
- [Invoices and Bills](invoices-and-bills.md)
- [Multi-Tenancy](../architecture/multi-tenancy.md)
- [Data Model](../DATA-MODEL.md)

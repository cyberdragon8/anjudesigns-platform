# Projects and Rooms

A project is the record everything else hangs from: the client, the site, the brief, the budget, the rooms and the stage the job has reached. This guide covers the project list, the project workspace and its tabs, rooms, the budget summary, stages, the next step suggestion and the activity page.

## What It Does

- Lists every project in the studio, most recently changed first, each with a cover picture.
- Creates a project by hand, or from an uploaded document (see [Documents and Brief Import](documents-and-brief-import.md)).
- Holds the brief, scope, constraints, dates, client budget and the pricing settings used later by selections.
- Splits the job into rooms, each with optional dimensions, a room budget and notes.
- Shows a workspace with one tab per area of the job, a header with key figures, and a single suggested next step.
- Tracks the project stage. Stages move forward by themselves when certain things happen, and can be set by hand at any time.
- Shows an activity timeline built from the audit log.

## User Flow

```mermaid
flowchart TD
  A[Projects list] --> B{How to start}
  B -->|Enter details| C[New Project form]
  B -->|Upload or paste a document| D[Draft review]
  C --> E[Project overview]
  D --> E
  E --> F[Add rooms]
  F --> G[Follow the next step card]
  G --> H[Work through the tabs]
  H --> I[Stage moves forward]
  I --> G
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects` | Projects list with cover, client, stage, budget and room count | Studio admin, designer |
| `/projects/new` | New Project: start from a document or enter details | Studio admin, designer |
| `/projects/[projectId]` | Overview: next step, budget, rooms summary, brief, recent messages, activity and documents | Studio admin, designer |
| `/projects/[projectId]/edit` | Edit Project details | Studio admin, designer |
| `/projects/[projectId]/rooms` | Rooms: add, edit and remove rooms, scheme status per room | Studio admin, designer |
| `/projects/[projectId]/activity` | Activity timeline, latest 500 entries | Studio admin, designer |

Every page under `/projects/[projectId]` sits inside `app/(app)/projects/[projectId]/layout.tsx`. The layout draws the header (name, stage, client, site address, Budget, Selected, Margin, Target Date) and the tab bar.

| Tab | Route | Notes |
|---|---|---|
| Overview | `/projects/[projectId]` | |
| Rooms | `.../rooms` | Shows the room count. Also active on scheme pages |
| Selections | `.../schedule` | Shows the count of items still to choose |
| Inspiration | `.../inspiration` | Also active on the moodboard |
| Plans | `.../plans` | |
| Renders | `.../renders` | |
| Presentations | `.../presentations` | |
| Proposal | `.../proposal` | |
| Ordering | `.../orders` | Only with `projects.view_costs` |
| Money | `.../money` | Only with `projects.view_costs` |
| Messages | `.../messages` | Shows the unread count |
| Activity | `.../activity` | |
| Site Visits, Finishes, Documents | `.../visits`, `.../finishes`, `.../documents` | Listed under the More menu |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/page.tsx` | Projects list |
| `app/(app)/projects/new/page.tsx` | New Project screen with the import panel and the form |
| `app/(app)/projects/[projectId]/layout.tsx` | Workspace header and tabs |
| `app/(app)/projects/[projectId]/page.tsx` | Overview |
| `app/(app)/projects/[projectId]/rooms/page.tsx` | Rooms |
| `app/(app)/projects/[projectId]/activity/page.tsx` | Activity |
| `app/(app)/projects/actions.ts` | Server actions: `saveProject`, `setStage`, `saveRoom`, `deleteRoom` and the import and proposal actions |
| `lib/projects/load.ts` | `loadProject`: permission check, studio scoped lookup, Not Found |
| `lib/projects/queries.ts` | Studio scoped queries for clients, projects, rooms, documents and proposals |
| `lib/projects/workspace.ts` | Header figures and tab counts, read once per request |
| `lib/projects/flow.ts` | Facts the next step needs: schemes, renders, presentations, approvals, orders, invoices |
| `lib/projects/next-step.ts` | `nextStep` and `tallyApprovals`, pure functions |
| `lib/projects/stage.ts` | `advanceStage` and `advanceWhenApproved` |
| `lib/projects/activity.ts`, `lib/projects/activity-text.ts` | Activity timeline from the audit log |
| `lib/projects/covers.ts` | Cover picture and room count per project |
| `lib/pricing/budget.ts` | `summariseBudget` |
| `lib/validation/projects.ts` | Shared zod schemas for the project, room and stage forms |

## Data Touched

| Table | How It Is Used |
|---|---|
| `projects` | One row per project: name, client, stage, brief, scope, constraints, budget, GST flag, target margin, sell policy, dates |
| `rooms` | Rooms of a project with dimensions in millimetres, room budget, notes and sort order |
| `clients` | Linked through `projects.client_id`. A new client can be created from the project form |
| `audit_log` | Every create, update and stage change is recorded, and read back for the activity page |
| `room_slots`, `slot_options` | Read for the Selected and Margin figures and the count of items to choose |
| `room_schemes`, `renders`, `presentations`, `presentation_sections`, `presentation_decisions`, `supplier_requests`, `invoices` | Read to work out the next step |
| `project_messages`, `documents`, `inspiration_items` | Read for the overview panels, counts and cover pictures |

See [Data Model](../DATA-MODEL.md) for columns.

## Permissions

- Every project page and action requires `projects.manage`. Studio admins and designers have it. Clients do not, so a client never reaches a project page.
- The Ordering and Money tabs, the Margin figure and cost details in the activity timeline need `projects.view_costs`.
- Target margin and the client pricing settings (`sellPolicy`, `sellAdjust`) are only saved when the person has `studio.manage_pricing_policy`. Without it, `saveProject` leaves those columns unchanged.
- Every query filters on the studio id and the project id together, so an id from another studio shows Not Found.

See [Authorisation](../architecture/authorisation.md).

## How It Works

### Creating and Editing

`saveProject` parses the form with `projectSchema`. The client field is empty, an existing client id, or `new` with a name. A new name that matches an existing client in the studio reuses that client. Money is typed as text and stored as integer cents. Percentages are stored as basis points, where 2500 means 25 percent.

### Budget

`summariseBudget` takes the project budget, whether it includes GST (Goods and Services Tax), the target margin and the room budgets. It returns the budget with and without GST, the total allocated to rooms, what is left unallocated, whether rooms are over allocated, the target margin in dollars, and the most the studio can spend with suppliers before GST and still reach that margin. Room budgets are entered on the same GST basis as the project budget. Room budgets may add up to more than the project budget. The screen reports it and does not block it.

### Stages

A project has seven stages in a fixed order. `advanceStage` moves a project forward when an event shows it has reached a stage. It never moves a project backwards, and it can skip stages. The update repeats the stage check in its `WHERE` clause, so two events at once cannot move the stage back. Each automatic move writes a `project.stage_auto` audit entry with the reason. A designer can also pick any stage by hand with `setStage`, in either direction, which writes `project.stage_changed`.

```mermaid
stateDiagram-v2
  [*] --> brief
  brief --> concept: proposal signed
  concept --> selection: scheme chosen
  selection --> presentation: presentation published
  presentation --> approved: all items approved
  presentation --> approved: selections signed
  approved --> ordering: purchase order sent
  ordering --> complete: set by hand
  complete --> [*]
```

| Moves To | Reason Code | Trigger | Called From |
|---|---|---|---|
| Concept | `proposal_signed` | A client signs a proposal | `app/sign/actions.ts` |
| Selection | `scheme_chosen` | A designer chooses a room scheme | `app/(app)/projects/scheme-actions.ts` |
| Presentation | `presentation_published` | A presentation is published | `app/(app)/projects/presentation-actions.ts` |
| Approved | `all_approved` | A client approval leaves every item in the presentation approved | `app/present/actions.ts` through `advanceWhenApproved` |
| Approved | `selections_signed` | A client signs the final selections | `app/sign/actions.ts` |
| Ordering | `order_sent` | A supplier request of kind `order` is sent | `app/(app)/projects/order-actions.ts` |
| Complete | None | Only by hand with `setStage` | `app/(app)/projects/actions.ts` |

The diagram shows the usual path. Because moves only need to be forward, a project in Brief that publishes a presentation jumps straight to Presentation.

### Next Step

`nextStep` returns the first of these that applies, or nothing when all are done:

| Order | Condition | Suggestion |
|---|---|---|
| 1 | No budget | Add the Budget |
| 2 | No rooms | Add Rooms |
| 3 | No inspiration | Add Inspiration |
| 4 | A room has no chosen scheme and no selected items | Propose Schemes for that room |
| 5 | Items without a selected product | Finish Selections |
| 6 | No finished render of chosen products | Make a Render |
| 7 | No published presentation | Create a Presentation |
| 8 | Items the client has not answered | Items Waiting on the Client |
| 9 | No purchase order sent | Check Stock and Order |
| 10 | No invoice | Invoice the Client |

Steps 9 and 10 are only suggested to people who can see costs. Renders made automatically for proposed schemes do not count for step 6.

`tallyApprovals` works out the client's current answer per item. A decision on the item itself wins over a decision on its whole section. When an item appears in more than one presentation, the most recent answer counts, and each item is counted once.

### Activity

`loadProjectActivity` reads `audit_log` for the studio and keeps entries that belong to the project in one of three ways: the project is the target, the project id is in the entry's `meta`, or the target is a presentation, document, proposal, supplier request, invoice or bill of the project. `describeActivity` turns each entry into a sentence. The overview shows the latest five. The Activity page shows up to 500.

## Edge Cases and Limits

- Deleting a room cascades to its items, schemes and renders through foreign keys. The Rooms screen asks to confirm first (`components/projects/rooms-manager.tsx`). The server action itself deletes straight away.
- A project started from a document is first saved as "Untitled Project" so the upload has somewhere to live.
- Older links to `#messages`, `#rooms` and `#finishes` on the overview redirect to the matching tab.
- The projects list has no paging or filter. It reads every project in the studio.
- The stage `complete` is never set automatically.
- Text limits: name 120 characters, brief, scope and constraints 10,000 each, room notes 2,000. Room dimensions are 0.1 to 100 metres. Target margin is 0 to 90 percent.

## Related

- [Clients](clients.md)
- [Documents and Brief Import](documents-and-brief-import.md)
- [Room Schemes](room-schemes.md)
- [Selections and Budget](selections-and-budget.md)
- [Dashboard and Inbox](dashboard-and-inbox.md)
- [Pricing Engine](../architecture/pricing-engine.md)
- [Routes Reference](../reference/routes.md)
- [Server Actions Reference](../reference/server-actions.md)
- [Glossary](../reference/glossary.md)

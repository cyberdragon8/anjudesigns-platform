# Finishes and Samples

A finish is a surface: a paint, tile, floor, fabric, stone, timber or wallpaper. The studio keeps one library of finishes that every project shares. A finish can be put on a project with a note of where it goes, and physical samples of finishes or catalogue products can be tracked from request to return on a board.

## What It Does

- Keeps a studio wide library of finishes with name, brand, code, colour, picture, supplier, sheen or finish, price note, tags and notes.
- Puts a finish on a project, for the whole project or one room, with a location such as Feature Wall or Floor.
- Marks each project finish as proposed or approved.
- Passes the project's finishes to the image model when a room is rendered, as a style hint.
- Tracks physical samples through four stages: Requested, Ordered, Arrived, Returned.
- Flags samples that are due back soon or overdue.

## User Flow

```mermaid
flowchart TD
  A[Finishes library] --> B[Add or edit a finish]
  B --> C[Upload a picture or give a colour]
  A --> D[Open a project then Finishes]
  D --> E[Add a finish with a room and location]
  E --> F{Agreed with the client}
  F -- Yes --> G[Mark as approved]
  F -- No --> H[Leave as proposed or remove]
  A --> I[Request a sample]
  I --> J[Samples board]
  J --> K[Requested]
  K --> L[Ordered]
  L --> M[Arrived]
  M --> N[Returned]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/finishes` | Finishes library | Studio Admin, Designer |
| `/finishes/samples` | Samples board | Studio Admin, Designer |
| `/projects/[projectId]/finishes` | Finishes on one project | Studio Admin, Designer |
| `/api/finishes/image` (POST) | Stores an uploaded finish picture | `suppliers.manage` |
| `/api/finishes/[finishId]/image` (GET) | Serves a stored finish picture | `projects.manage` |

A sample can also be requested from a product page in the [Catalogue](catalogue.md).

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/finishes/page.tsx`, `samples/page.tsx` | Library and board screens |
| `app/(app)/projects/[projectId]/finishes/page.tsx` | Project finishes screen |
| `app/(app)/finishes/actions.ts` | `saveFinish`, `deleteFinish`, `addProjectFinish`, `setProjectFinishStatus`, `removeProjectFinish`, `requestSample`, `moveSample`, `setSampleDueBack`, `deleteSample` |
| `components/finishes/` | `finish-library.tsx`, `finish-form.tsx`, `project-finishes.tsx`, `sample-board.tsx`, `sample-request-form.tsx`, `swatch.tsx`, `sheet.tsx` |
| `lib/finishes/validation.ts` | Shared zod schemas, finish kinds, upload path prefix and size limit |
| `lib/finishes/queries.ts` | Studio scoped queries, `finishImageSrc`, `finishesForRender`, `describeFinish` |
| `lib/finishes/samples.ts` | Pure rules for moving a sample and for due back warnings |
| `app/api/finishes/image/route.ts`, `app/api/finishes/[finishId]/image/route.ts` | Picture upload and serving |

## Data Touched

| Table | How It Is Used |
|---|---|
| `finishes` | The library. `kind` is one of paint, tile, flooring, fabric, stone, timber, wallpaper, other |
| `project_finishes` | A finish on a project, with optional `room_id`, a `location` and a status of `proposed` or `approved` |
| `sample_requests` | One row per sample, linked to a finish or a product, with optional project, supplier, quantity, status, `arrived_at` and `due_back_on` |
| `suppliers`, `products`, `projects`, `rooms` | Read to check that linked records belong to the studio |
| `audit_log` | Finish created, updated, deleted. Project finish added, status changed, removed. Sample requested, moved, deleted |

## Permissions

| Action | Permission |
|---|---|
| View and edit the library, upload a picture | `suppliers.manage` |
| Request, move and delete samples | `suppliers.manage` |
| Add, approve or remove a finish on a project | `projects.manage` |
| Load a stored finish picture | `projects.manage` |

Studio Admins and Designers hold both permissions. Clients hold neither and cannot reach these screens.

## How It Works

### The Library

`saveFinish` validates with `finishSchema`. The colour must be a six digit hex value such as `#E8E2D6` or be left empty. Tags are typed as a comma separated list. A linked supplier must belong to the studio.

A picture can come from two places:

- **An upload.** The browser posts the file to `/api/finishes/image`. The route checks the file by its content, accepts JPG, PNG or WebP up to 8 MB, and stores it in the private store under `studios/{studioId}/finishes/`. It returns the path, which the form saves with the finish. `saveFinish` refuses a path outside the signed in studio's folder.
- **A web link.** Saved as `image_url` and shown directly.

`finishImageSrc` prefers the stored copy and falls back to the link. Replacing or deleting a finish removes its old stored picture.

### Finishes on a Project

`addProjectFinish` checks that the finish is in the studio's library and that the room, when given, belongs to the project. With no room the finish applies to the whole project. `setProjectFinishStatus` switches between `proposed` and `approved`. This status is set by the studio. It is separate from client approvals in a presentation.

### Finishes in Renders

When a room is rendered, `finishesForRender` lists up to twelve finishes for that room and for the whole project, approved ones first. Each becomes a line such as "Feature Wall: Example Paints Natural White (paint, low sheen, #ece6da)". The render prompt tells the image model to apply each finish to the surface it names. A problem reading finishes never stops a render. See [Renders](renders.md).

### Samples

`requestSample` creates a sample for a finish or a catalogue product. The supplier is taken from the finish or the product. A project and a due back date are optional. Quantity is 1 to 50.

```mermaid
stateDiagram-v2
  [*] --> requested
  requested --> ordered
  ordered --> arrived
  arrived --> returned
  requested --> arrived: Skip ahead
  requested --> returned: Skip ahead
  ordered --> returned: Skip ahead
  ordered --> requested: Back one step
  arrived --> ordered: Back one step
  returned --> arrived: Back one step
```

Rules from `lib/finishes/samples.ts`:

- A sample can move forward any number of steps, since a supplier sometimes sends one straight away.
- A sample can move back one step at a time, to correct a slip.
- Moving to Arrived stamps `arrived_at`. Moving back before Arrived clears it.
- A sample that has arrived and has a due back date shows as overdue once the date has passed, and as due soon within three days. Today is taken in Brisbane time.

On the board each sample moves between columns with buttons, or by dragging on a desktop. The server applies the same rules, so a move that is not allowed is refused.

## Edge Cases and Limits

- **Deleting a finish** removes it from every project that used it, because `project_finishes.finish_id` cascades. Sample requests keep their row and lose the link.
- **GIFs are not accepted** as finish pictures.
- **A finish picture is studio private.** It is served only through the route that checks the session and the studio.
- **Price note is text.** A finish has no price in cents and is not part of budget or margin figures.
- **Finishes are not catalogue products.** Tiles, paint and flooring can also exist as catalogue products with their own product types. The two lists are separate.
- **No email is sent** when a sample is requested. The board is a tracker. Not confirmed in code that any supplier message is generated from a sample.

## Related

- [Catalogue](catalogue.md)
- [Suppliers](suppliers.md)
- [Renders](renders.md)
- [Projects and Rooms](projects-and-rooms.md)
- [File Storage](../architecture/storage.md)
- [Server Actions](../reference/server-actions.md)
- [Data Model](../DATA-MODEL.md)

# Presentations and Approvals

A presentation is an ordered set of screens built from a project: notes, the moodboard, renders and a room's selected items at client prices. The studio publishes it, the client looks through it, comments, and approves or asks for changes. Every decision is kept, and the designer is emailed as it happens.

## What It Does

- The designer builds a presentation from sections. The kinds are `note`, `moodboard`, `render` and `items`, plus `tour` (the photo tour, once migration 0034 has run) and `walkthrough` (Walk the Home, once migration 0035 has run, see below).
- Publishing makes it visible to invited clients and to one time links, and emails (and texts, where a mobile is on file) every client invited to the project.
- A client reaches a presentation in one of two ways: by signing in as an invited client, or by opening a one time link that needs no account.
- Clients comment on any section. They approve or decline a moodboard, a render, or each item in a room. A decline is shown to the client as asking for changes.
- Approving an item locks that selection on the project, and records the product and client price the client saw.
- If the designer later swaps or reprices an approved item, it is flagged "Changed Since Approval" and counts as waiting again.
- A closing screen lets the client approve everything still waiting in one go.
- One reminder is sent for a presentation that has had no decision three days after publishing.
- A client copy of the schedule (the list of furniture and finishes) can be downloaded as a PDF from inside the presentation.

Trade cost, supplier names, discounts and margin are never part of what a presentation loads. See [Selections and Budget](selections-and-budget.md) for how client prices are worked out.

## User Flow

```mermaid
flowchart TD
  A[Create presentation] --> B[Add sections]
  B --> C[Publish]
  C --> D{How does the client get in}
  D -->|Invited client| E[Sign in with email code]
  D -->|One time link| F[Press Open on the link page]
  E --> G[View the deck]
  F --> G
  G --> H[Comment]
  G --> I[Approve or ask for changes]
  I --> J[Designer is emailed]
  I --> K{Every item approved}
  K -->|Yes| L[Project moves to Approved stage]
  K -->|No| G
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/presentations` | List of presentations, client access for the project | Studio with `projects.manage` |
| `/projects/[projectId]/presentations/[presentationId]` | The builder: sections, publish, one time links, activity, signatures | Studio with `projects.manage` |
| `/present/[token]` | One time link landing page with an Open button | Anyone holding the link |
| `/present/view/[presentationId]` | The deck the client sees. The studio sees it as a preview | Studio, invited client, or link session |
| `/portal` | A client's home, which lists their published presentations | Client |
| `/api/present/[presentationId]/image` | Serves a render, a before image, a product picture or a moodboard image that belongs to the presentation | Anyone allowed to view the presentation |
| `/api/present/[presentationId]/schedule-pdf` | Client copy of the schedule as a PDF | Anyone allowed to view the presentation |
| `/api/cron/presentation-reminders` | Daily reminder job | Vercel Cron with `CRON_SECRET` |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/presentation-actions.ts` | Studio server actions: create, update, sections, publish, invite and remove clients, one time links, reply as studio |
| `app/present/actions.ts` | Viewer server actions: `openShareLink`, `recordOpen`, `addComment`, `decide`, `approveEverything` |
| `lib/presentations/access.ts` | `getViewer`, the single gate for every presentation page, image and action |
| `lib/presentations/content.ts` | `loadSections`, which builds exactly what a viewer is shown, and `imageBelongs` |
| `lib/presentations/summary.ts` | Pure logic: decision targets, tally, `changeSinceApproval` |
| `lib/presentations/tokens.ts` | Token creation, hashing, link states, expiry |
| `lib/presentations/notify.ts` | Emails and texts to clients, emails to the designer |
| `lib/validation/presentations.ts` | Zod schemas shared by forms and actions |
| `lib/projects/stage.ts` | `advanceStage` and `advanceWhenApproved` |
| `components/presentations/builder.tsx`, `deck.tsx` | The builder and the deck |

## Data Touched

| Table | How It Is Used |
|---|---|
| `presentations` | Title, intro, `status` of `draft` or `published`, `published_at`, `reminder_sent_at` |
| `presentation_sections` | One row per screen, with `kind`, optional `room_id` or `render_id`, and `sort_order` |
| `project_members` | Which client users are invited to the project, with an optional mobile number |
| `share_links` | One time links. Only `token_hash` is stored, with `recipient`, `expires_at`, `used_at`, `revoked_at` |
| `presentation_sessions` | The viewing session a link is exchanged for. Only `session_hash` is stored |
| `presentation_comments` | Comments by section, from the client or the studio |
| `presentation_decisions` | Every approval or decline, with the variant, product name and client price shown at the time |
| `presentation_events` | Activity feed: `opened`, `commented`, `approved`, `declined` |
| `slot_options` | The selected option is set to `locked` when its item is approved |
| `projects` | `stage` moves forward on publish and on full approval |
| `users`, `memberships` | A client account and `client` membership are created on first invite |
| `audit_log` | Created, published, unpublished, deleted, link created or cancelled, client invited or removed |

## Permissions

- Every builder action calls `requirePermission("projects.manage")` and scopes the presentation to the signed in studio.
- Viewer actions do not use the role table. They call `getViewer(presentationId)`, which returns one of three viewer kinds or nothing:

| Viewer | How They Qualify | Can Do |
|---|---|---|
| `studio` | Signed in to the owning studio with `projects.manage` and not a client | See drafts, preview, reply to comments. Cannot approve or decline |
| `client` | Signed in with the `client` role, a row in `project_members` for the project, and the presentation is published | View, comment, decide |
| `guest` | Holds the `anju_present` cookie for an unexpired session on this presentation, whose link has not been revoked, and the presentation is published | View, comment, decide, as the name the link was made for |

## How It Works

### Building and Publishing

`addSection` checks that a render section points at a finished render from the same project and that any room belongs to the project. A default heading is built from the room name when none is given. `setPublished` refuses to publish with no sections. On publish it:

1. Sets `status` to `published`, stamps `published_at` and clears `reminder_sent_at`.
2. Moves the project to the Presentation stage through `advanceStage`, which only ever moves forward.
3. After the response, copies any product pictures shown that the studio does not yet hold, so a supplier moving an image cannot leave a gap.
4. Calls `notifyClients`, which emails each invited client a link to sign in, and texts those with a mobile number.

Unpublishing sets the status back to `draft`, which closes the deck to clients and guests at once because `getViewer` requires `published` for both.

### Inviting a Client

`inviteClient` finds or creates the user by email, gives them a `client` membership in the studio, and adds a `project_members` row. It refuses an email that already belongs to another studio or to a team member. If a presentation is already published, the client is told straight away.

### One Time Links

`createShareLink` only works on a published presentation. It makes a token from 32 random bytes, stores its SHA-256 hash, and returns the full link once. The link is shown to the designer to copy and send. The app does not email it, and it cannot be shown again because only the hash is kept. The designer chooses a life of 1, 3, 7, 14 or 30 days and can cancel a link at any time.

### Share Link and Client Approval

```mermaid
sequenceDiagram
  participant D as Designer
  participant App as Studio Anju
  participant DB as Postgres
  participant C as Client
  participant M as Email

  D->>App: createShareLink
  App->>DB: Insert share_links row with token hash
  App-->>D: Link shown once
  D->>C: Sends the link in their own message
  C->>App: Opens the link page
  Note over C,App: Loading the page spends nothing
  C->>App: Presses Open which calls openShareLink
  App->>DB: Rate limit check for this network address
  App->>DB: Update share_links set used_at where unused and not revoked
  DB-->>App: One row claimed
  App->>DB: Insert presentation_sessions with session hash
  App-->>C: Sets anju_present cookie and opens the deck
  C->>App: Loads the deck
  App->>DB: getViewer checks cookie hash, expiry and revocation
  C->>App: decide on an item
  App->>DB: Compare what the client saw with what is shown now
  App->>DB: Lock the selected option and insert presentation_decisions
  App->>DB: advanceWhenApproved checks every item
  App->>M: notifyDesigner emails the presentation author
  App-->>C: Decision saved
```

Points worth knowing:

- The link is claimed by one `UPDATE` that succeeds only while `used_at` and `revoked_at` are empty. Two people pressing Open at once cannot both get in.
- The link is spent by a button press, not a page load, so a mail scanner that previews the address does not use it up.
- The cookie is `httpOnly`, `sameSite=lax`, secure in production, and expires when the link would have. The same device can come back until then.
- Attempts to open links are limited to 20 per network address per 10 minutes.

### Decisions and Changed Since Approval

`decide` records what the client was looking at. The browser sends the variant and price it showed. The server compares that with the current selection and refuses with a "designer has just changed this item" message if they differ. On approval the selected `slot_options` row is locked, so the best margin optimiser will not move it.

Each decision row keeps `variant_id`, `product_name` and `client_price_cents`. `changeSinceApproval` in `lib/presentations/summary.ts` compares the latest approval with the current selection. A difference marks the item as changed and counts it as waiting again. Declines are not compared, because a change is expected after a request for changes. The current decision for a target is always the most recent row.

`approveEverything` approves only targets that are still waiting and still exactly as the client's screen listed them. Anything changed meanwhile is skipped and reported back.

### Stage Changes

`advanceWhenApproved` runs after every approval. When every selected item in every `items` section of the presentation has a current approval, the project moves to the Approved stage. A presentation with no items sections never moves the stage.

### Reminders

`/api/cron/presentation-reminders` runs daily at 23:00 UTC, which is 9 am Brisbane time. It selects up to 50 published presentations with no reminder sent, published more than three days ago, and with no decisions at all. It stamps `reminder_sent_at` first, then sends the reminder, so each presentation is reminded once. The same job also clears old rate limit counters and deletes sign-in records older than twelve months.

### Client Schedule PDF

`/api/present/[presentationId]/schedule-pdf` covers only the rooms the presentation shows items for. It is built with the client copy settings: client prices, no trade cost, no margin and no supplier names.

## Edge Cases and Limits

- A presentation holds at most 500 comments. After that the client is asked to contact the designer directly.
- Comments are up to 2,000 characters. Decision notes are up to 1,000.
- A note section cannot be approved. A render section with no render is not a decision target.
- The studio previewing a deck cannot decide. The action refuses with "You are previewing".
- A guest session only opens the one presentation its link was made for.
- Revoking a link also ends the session it opened, because `getViewer` checks `revoked_at` on every request.
- Unpublishing clears `published_at`. Publishing again resets the three day reminder clock.
- Images are served with `Cache-Control: private` and only if `imageBelongs` confirms the image is part of that presentation.
- Removing a section does not delete the decisions history of other sections. Decisions and comments on the removed section are deleted with it by cascade.
- Designer notices go to the person who created the presentation. If that user has been deleted, no notice is sent.

## Related

- [Live Presenting](live-presenting.md)
- [E-Signature](e-signature.md)
- [Client Portal](client-portal.md)
- [Selections and Budget](selections-and-budget.md)
- [Renders](renders.md)
- [Inspiration and Moodboard](inspiration-and-moodboard.md)
- [Email and SMS](../architecture/email-and-sms.md)
- [Authorisation](../architecture/authorisation.md)
- [Data Model](../DATA-MODEL.md)
- [Routes](../reference/routes.md)

## Walk the Home

A `walkthrough` section opens a read only 3D walkthrough of the project's plans, full screen, on a phone, an iPad or a computer. It uses the same `Walkthrough` component as the studio's 3D view (see [Floor Plans and 3D](floor-plans-and-3d.md)) without labels or capture.

- **Database.** Migration `0035_walkthrough` adds `walkthrough` to the `section_kind` enum. `walkthroughSupported` in `lib/presentations/walkthrough.ts` checks `pg_enum`, and until the migration has run the option is not offered and nothing else changes.
- **Adding it.** Only offered when the database supports it. `addSection` refuses it when the project has no plan with walls.
- **What the client gets.** `loadSections` builds the levels with `loadWalkLevels(..., "client")` and the finishes with `sceneFinishes(..., "client")`: plan geometry, piece names, product names, sizes, colour words and materials, and finish names, kinds and colours. No product or option ids, no pictures, no prices, no suppliers and no trade data.
- **Decisions.** None. Clients can comment on it like any section. `decide` refuses it.
- **In the deck.** A card explains how to walk, and Walk the Home opens the walkthrough over the deck. While it is open the arrow keys and swipes walk instead of changing screen. Close or Escape returns to the deck.
- **Portal.** The client home shows Walk Your Home in 3D, linking straight to the walkthrough screen of the latest published presentation that has one.


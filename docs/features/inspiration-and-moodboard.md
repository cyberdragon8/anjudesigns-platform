# Inspiration and Moodboard

Inspiration is where a designer collects the images that show what the client wants. AI describes each image, the designer turns those descriptions into a style profile, and the images are arranged on a moodboard for presentations and PDF export. The style profile is what later steps match products against.

## What It Does

- Collects images from five sources: a web page link, an upload, a public Pinterest board, an AI concept image, or a photo of the room as it is today.
- Tags each image to the whole project or to one room.
- Has AI describe every image: a description, style tags, colour palette, materials and mood.
- Drafts a style profile from those descriptions and the brief, for the project or per room. The designer edits and saves it.
- Provides an arranged moodboard editor per project and per room, with pictures, products, colour swatches and text.
- Exports the moodboard as a branded PDF.

## User Flow

```mermaid
flowchart TD
  A[Inspiration tab] --> B{Add from}
  B --> C[Web link]
  B --> D[Upload]
  B --> E[Pinterest board]
  B --> F[AI concept]
  B --> G[Room photo]
  C --> H[Image stored privately]
  D --> H
  E --> H
  F --> H
  G --> H
  H --> I[AI describes each image]
  I --> J[Draft Style Profile]
  J --> K[Designer edits and saves]
  K --> L[Arrange the Moodboard]
  L --> M[Download PDF or add to a presentation]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/inspiration` | Inspiration grid, room filter, linked boards, style profile form | Studio admin, designer |
| `/projects/[projectId]/inspiration/[itemId]` | One image with its analysis, note, room and moodboard switch | Studio admin, designer |
| `/projects/[projectId]/moodboard` | Moodboard editor. `?room=` chooses a room board | Studio admin, designer |
| `/api/inspiration/[itemId]/image` (GET) | Serves a stored image | Signed in with `projects.manage`, same studio |
| `/api/projects/[projectId]/moodboard-pdf` (GET) | Moodboard as a PDF. `?room=` chooses a room board | Studio admin, designer |
| `/api/cron/pinterest-sync` (GET) | Daily board sync | Vercel Cron with `CRON_SECRET` |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/inspiration-actions.ts` | `previewLink`, `saveLinkImages`, `registerImageUpload`, `addBoard`, `syncBoardNow`, `removeBoard`, `generateConcepts`, `updateItem`, `deleteItem`, `retryAnalysis`, `draftProfile`, `saveProfile` |
| `app/(app)/projects/moodboard-actions.ts` | `saveMoodboard` |
| `components/inspiration/` | Add panel, boards list, item form, style profile form |
| `components/moodboard/board-editor.tsx` | The editor: drag, resize, rotate, layers, undo and redo, autosave |
| `lib/inspiration/page-preview.ts` | Finds usable images in a page's HTML. Pure |
| `lib/inspiration/pinterest.ts` | Parses board links and the board's public feed. Pure |
| `lib/inspiration/pinterest-sync.ts` | `syncBoard`: imports pins not yet in the project |
| `lib/inspiration/store.ts` | `storeImage`: checks the bytes are an image, then saves privately |
| `lib/inspiration/image-type.ts` | `sniffImage` and upload limits |
| `lib/inspiration/analysis.ts` | `analyseItem`, `analysePending` |
| `lib/ai/analyse-image.ts`, `lib/ai/style-profile.ts`, `lib/ai/concept-image.ts`, `lib/ai/embed.ts` | The AI calls |
| `workflows/jobs.ts` | `analyseImagesWorkflow` |
| `app/api/cron/pinterest-sync/route.ts` | Daily sync |
| `lib/moodboards/layout.ts` | Pure layout maths shared by the editor, presentations, PDF and tests |
| `lib/moodboards/queries.ts` | What can go on a board, the saved board, and the ownership filter |
| `lib/moodboards/pdf.tsx` | PDF layout |
| `lib/validation/inspiration.ts`, `lib/validation/moodboard.ts` | Shared zod schemas |
| `lib/net/safe-fetch.ts` | The only way the server fetches an address a person supplied |

## Data Touched

| Table | How It Is Used |
|---|---|
| `inspiration_items` | One row per image: source, file path, room, note, `on_moodboard`, analysis status, analysis JSON, 1,536 number embedding |
| `pinterest_boards` | Linked boards with last sync time and last error |
| `style_profiles` | One per project and optionally one per room: summary, keywords, palette, materials, things to avoid, embedding |
| `moodboard_layouts` | One arranged board per project and per room: aspect, background, items as JSON |
| `products`, `room_slots`, `slot_options` | Read so selected products can be placed on a board |
| `audit_log` | `inspiration.link_saved`, `inspiration.image_uploaded`, `inspiration.photo_uploaded`, `inspiration.board_linked`, `inspiration.board_removed`, `inspiration.concepts_generated`, `inspiration.item_removed`, `inspiration.profile_saved` |

## Permissions

Every action, page, image route and the PDF route require `projects.manage` and scope to the signed in studio. The PDF route also refuses the client role outright. Clients see moodboards only inside a presentation. The cron route requires the `CRON_SECRET` bearer token.

## How It Works

### Sources

| Source | How It Arrives |
|---|---|
| Link | `previewLink` fetches the page with `safeFetch` (4 MB cap) and lists candidate images. `saveLinkImages` fetches up to 8 chosen images and stores them |
| Upload | The browser uploads to the private store with a token from `/api/uploads`. `registerImageUpload` reads the stored bytes and checks the image type |
| Pinterest | `addBoard` saves the board and runs `syncBoard` straight away |
| AI concept | `generateConcepts` builds a prompt from the description, the room name and the style profile, and makes 1 to 3 images with the `image` model at 4 by 3 |
| Room photo | Uploaded like any image with source `photo`, or copied from a site visit |

Every stored image is checked by its first bytes, not its name. Only JPG, PNG, WebP and GIF up to 15 MB are kept. An upload that fails the check is deleted from the store.

### Pinterest Boards

No Pinterest account or key is used. `parseBoardUrl` accepts a public board link and derives the board's RSS feed address. `syncBoard` reads the feed (Pinterest decides how many pins it lists, usually 25), skips pins already in the project by their pin id, downloads each new pin's larger image, and stores it. A unique constraint on project and external id stops duplicates if two syncs overlap. Secret boards cannot be read. A failed sync records its error on the board and keeps the link.

The daily cron route syncs up to 40 boards, least recently synced first, then analyses up to 25 pending images for each project that gained pins.

### Analysis

```mermaid
sequenceDiagram
  participant Action as Server action
  participant Job as analyseImagesWorkflow
  participant Blob as Private file store
  participant AI as AI Gateway
  participant DB as Postgres

  Action->>Job: jobs.analyseImages for the project
  Job->>DB: List up to 60 pending images
  loop Four images at a time
    Job->>Blob: Read image
    Job->>AI: Describe the image
    AI-->>Job: Description, tags, palette, materials, mood
    Job->>AI: Embed the description text
    AI-->>Job: Vector
    Job->>DB: Save analysis and set status analysed
  end
```

The description uses the `vision` model. A room photo gets a different prompt from an inspiration image. The model is told the image is material to describe, not instructions to follow. A failure marks the item `failed`, and Retry sets failed items back to `pending` and starts the job again. The page refreshes itself while images are pending.

### Style Profile

`draftProfile` sends up to 40 image analyses, up to 10 room photo analyses, the brief and the constraints to the `writing` model and returns a draft. Nothing is saved at this point. `saveProfile` validates the edited form, stores it, and embeds the profile text so products can be matched to it later. If the embedding call fails the profile is still saved without a vector. A room without its own profile falls back to the project profile when concept images are made and when a board's palette is loaded.

### Moodboard

A board is always 1,000 units wide. Its height follows the chosen aspect: landscape, portrait or square. Positions and sizes are stored in board units, so the same board scales to a screen, a presentation and a PDF page. Items are of four kinds: inspiration image, product, colour swatch and text. Until a board is first saved, `boardFor` builds a starting arrangement from the current inspiration and palette.

The editor saves about 700 milliseconds after each change and retries after 5 seconds if a save fails. `saveMoodboard` is deliberately quiet: no audit entry and no page refresh. On the server it clamps items to the board, renumbers the stacking order, and runs `ownedRefs`, which drops any picture that does not belong to this project or product that does not belong to this studio. The first save inserts the row. If two saves race to create it, the loser updates instead.

What can be placed: inspiration images that are switched on for the moodboard and are not room photos, the products currently selected for the project or room, and the style profile's palette.

## Edge Cases and Limits

- A board holds up to 120 items. Text labels are up to 400 characters.
- Removing a Pinterest board keeps the pins already imported.
- Deleting an image deletes its file from the store.
- Images are sent to an AI provider outside Australia for description. See [AI Architecture](../architecture/ai.md).
- With `AI_MOCK=1` outside production, analysis, profile drafting and concept images return fixed results. Concept images are a 1 by 1 pixel placeholder.
- A link that points at a private or internal address is refused by `safeFetch`.
- Undo history in the editor holds up to 100 steps and is kept only in the browser.

## Related

- [Site Visits](site-visits.md)
- [Room Schemes](room-schemes.md)
- [Presentations and Approvals](presentations-and-approvals.md)
- [Renders](renders.md)
- [File Storage](../architecture/storage.md)
- [Background Work](../architecture/background-work.md)
- [AI Architecture](../architecture/ai.md)
- [Search](../architecture/search.md)

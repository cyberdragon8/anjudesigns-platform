# File Storage

Where files live and how they are protected. Every file is in one private Vercel Blob store. Nothing has a public address. The browser only ever sees a file through a route in the app that checks who is asking.

## What Is Stored

| Kind of File | Path in the Store | Recorded In |
|---|---|---|
| Project documents: proposals, specifications, other uploads | `studios/{studioId}/projects/{projectId}/...` | `documents.blob_pathname` |
| Inspiration images, concept images, room photos | `studios/{studioId}/projects/{projectId}/inspiration/{uuid}.{ext}` | `inspiration_items.blob_pathname` |
| Floor plan uploads | Under the project prefix | `floor_plans.source_pathname` |
| Renders and their starting images | Under the project prefix | `renders.result_pathname`, `renders.base_pathname` |
| Site visit photos and voice notes | `studios/{studioId}/projects/{projectId}/visits/{visitId}/...` | `site_visit_items.blob_pathname` |
| Product picture copies | `studios/{studioId}/products/{productId}.{ext}` | `products.image_blob_pathname` |
| Finish pictures | `studios/{studioId}/finishes/...` | `finishes.image_pathname` |
| Studio logos | `studios/{studioId}/branding/{which}-{uuid}.{ext}` | `studio_branding.logo_path`, `logo_on_dark_path` |

`projectPrefix(studioId, projectId)` in `lib/storage/index.ts` builds the project prefix. Access checks compare a path against that prefix.

## Uploads From the Browser

Large files go straight from the browser to the store. The app only issues a short lived token.

```mermaid
sequenceDiagram
  participant B as Browser
  participant U as Upload token route
  participant S as Private store
  participant A as Server action

  B->>U: Ask for a token with the path and a payload
  U->>U: Session and projects.manage
  U->>U: Project belongs to the studio
  U->>U: Path sits under the project prefix
  U-->>B: Token limited by type and size
  B->>S: Upload the file
  S-->>B: Stored pathname
  B->>A: Register the upload
  A->>A: Check the path prefix again
  A->>S: Read the first bytes to check the content
  A-->>B: Record created, job started
```

`/api/uploads` (`app/api/uploads/route.ts`) decides what the token allows from the payload the browser sends.

| Payload | Purpose | Allowed Types | Size Limit |
|---|---|---|---|
| `projectId` | Documents | The types in `uploadMeta.types` in `lib/validation/projects.ts` | 25 MB |
| `projectId` then `image` | Inspiration images and room photos | JPEG, PNG, WebP, GIF | 15 MB |
| `projectId` then `plan` | Floor plans | PDF, JPEG, PNG, WebP | 25 MB |
| `projectId` then `audio` | Site visit voice notes | The types in `audioUploadTypes` in `lib/validation/site-visits.ts` | 25 MB |

The two parts of the payload are joined by a vertical bar. Every token adds a random suffix to the file name.

The token is refused when there is no session, the role lacks `projects.manage`, the project is not in the caller's studio, the path is outside the project's prefix, or the path contains `..`.

The server action that registers the upload repeats the prefix check. It does not trust the pathname the browser reports.

## Uploads Through the Server

Smaller files are sent to a route that stores them itself.

| Route | What | Check |
|---|---|---|
| `/api/branding/logo` | A studio logo | `studio.manage_branding`. The file's contents decide whether it is accepted |
| `/api/finishes/image` | A finish picture | `suppliers.manage` |

Files the server fetches or creates are also stored directly: images saved from a link or a Pinterest board, AI concept images, renders, and product picture copies made during catalogue upkeep.

## Checking Content

Images are checked by their first bytes, not by their name or the type the browser declares. `sniffImage` in `lib/inspiration/image-type.ts` recognises JPEG, PNG, WebP and GIF. A file that fails is not kept.

File names are cleaned by `safeFilename` in `lib/storage/index.ts`: unusual characters are removed, spaces become hyphens and the name is clipped to 120 characters.

## Serving Files

Every read goes through a route handler that loads the owning record by id and studio before it streams the file.

| Route | Serves | Who |
|---|---|---|
| `/api/inspiration/[itemId]/image` | An inspiration image | Studio team of the owning studio |
| `/api/renders/[renderId]/image` | A render or its starting image | Studio team of the owning studio |
| `/api/plans/[planId]/source` | An uploaded plan | Studio team of the owning studio |
| `/api/products/[productId]/image` | A stored product picture | Studio team of the owning studio |
| `/api/finishes/[finishId]/image` | A finish picture | Studio team of the owning studio |
| `/api/site-visits/[itemId]/file` | A visit photo or voice note | Studio team of the owning studio |
| `/api/present/[presentationId]/image` | An image that is part of a presentation | Anyone allowed to view that presentation |
| `/api/branding/[studioId]/[which]` | A studio logo | Anyone |

Studio logos are the one exception to "nothing is public". A logo appears on client presentations, emails and PDFs, so its route needs no sign in. It serves only the two logo files, with a long cache life.

`readPrivateFile(pathname)` in `lib/storage/index.ts` reads a file into memory for server side use, such as sending an image to an AI model or embedding a logo in a PDF.

## Generated Files That Are Not Stored

PDFs are made on request and streamed. They are not kept in the store.

| PDF | Route |
|---|---|
| Proposal | `/api/projects/[projectId]/proposals/[proposalId]/pdf` |
| Schedule | `/api/projects/[projectId]/schedule-pdf`, and the client copy at `/api/present/[presentationId]/schedule-pdf` |
| Moodboard | `/api/projects/[projectId]/moodboard-pdf` |
| Purchase order | `/api/orders/[requestId]/pdf` |

## Deleting

Files are not versioned. `removeStoredFile` in `lib/inspiration/store.ts` deletes a file when its record is removed. Whether every kind of record removes its file on delete is not confirmed in code for all cases. There is no retention period or recycle bin.

## Configuration

The store is reached with `BLOB_READ_WRITE_TOKEN`, which the Vercel Blob integration adds to the project. The code never reads the variable by name. The `@vercel/blob` package reads it.

The content security policy in `next.config.ts` allows the browser to connect to `*.blob.vercel-storage.com` so direct uploads work.

## Related

- [Multi-Tenancy](multi-tenancy.md)
- [Security](../SECURITY.md)
- [Documents and Brief Import](../features/documents-and-brief-import.md)
- [Routes](../reference/routes.md)

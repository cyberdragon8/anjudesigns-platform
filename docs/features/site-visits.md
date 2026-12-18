# Site Visits

A site visit is a capture session at the client's home. On a phone or tablet the designer takes photos, records voice notes, types notes and enters measurements, each tagged to a room. When the visit is finished, AI transcribes the voice notes and drafts additions to the brief, scope, constraints and rooms. The designer reviews the draft before anything is applied.

## What It Does

- Starts a visit on a project, titled with the day's date.
- Captures four kinds of item: photo, voice note, note and measurement.
- Tags each item to an existing room or to a room name typed on site.
- Queues uploads on the device and retries them when the connection returns.
- Transcribes voice notes and drafts a summary, brief additions, scope, constraints, things to keep, and rooms with sizes.
- Applies the reviewed draft by adding to the project. It never replaces what is already there.
- Copies a visit photo into Inspiration as a photo of the room as it is today.

## User Flow

```mermaid
flowchart TD
  A[Site Visits tab] --> B[Start Visit]
  B --> C[Capture photos, voice notes, notes and measurements]
  C --> D[Finish Visit]
  D --> E[Status Being Read]
  E --> F{Draft made}
  F -->|Yes| G[Draft Ready to Review]
  F -->|No| H[Could Not Be Read]
  H -->|Finish again or reopen| C
  G -->|Reopen to add more| C
  G --> I[Edit and apply]
  I --> J[Brief and rooms updated]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/visits` | Site Visits list and Start Visit button | Studio admin, designer |
| `/projects/[projectId]/visit/[visitId]` | The visit: capture, timeline, then review | Studio admin, designer |
| `/api/site-visits/[itemId]/file` (GET) | Serves a visit photo or voice note | Signed in with `projects.manage`, same studio |
| `/api/uploads` (POST) | Upload token for photos (`projectId|image`) and voice notes (`projectId|audio`) | Signed in with `projects.manage` |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/[projectId]/visits/page.tsx` | List of visits with status |
| `app/(app)/projects/[projectId]/visit/[visitId]/page.tsx` | One visit |
| `components/site-visits/capture.tsx` | Capture screen: camera input, voice recorder, upload queue, offline notice |
| `components/site-visits/timeline.tsx` | What has been captured so far |
| `components/site-visits/visit-review.tsx` | Draft review form |
| `app/(app)/projects/visit-actions.ts` | `startVisit`, `addVisitNote`, `addVisitMeasurement`, `registerVisitFile`, `retagVisitItem`, `deleteVisitItem`, `finishVisit`, `reopenVisit`, `applyVisitDraft`, `sendPhotoToInspiration` |
| `workflows/jobs.ts` | `siteVisitWorkflow` |
| `lib/site-visits/process.ts` | `transcribeItem` and `draftVisit` |
| `lib/ai/site-visit.ts` | `transcribeVoiceNote`, `draftSiteVisit`, the draft schema and the mock |
| `lib/site-visits/draft.ts` | Pure functions that turn a draft into form values and a form into project changes |
| `lib/site-visits/measure.ts` | Parsing metres, and working out room sizes from measurement labels |
| `lib/site-visits/audio.ts` | `sniffAudio`: checks a recording by its first bytes |
| `lib/validation/site-visits.ts` | Shared zod schemas and audio upload limits |
| `app/api/site-visits/[itemId]/file/route.ts` | Private file serving with byte range support for audio |

## Data Touched

| Table | How It Is Used |
|---|---|
| `site_visits` | One row per visit: title, status, summary, the AI draft as JSON, error |
| `site_visit_items` | One row per captured item: kind, room tag, file path, text or transcript, measurement, link to an inspiration item |
| `projects` | Brief, scope and constraints are added to on apply |
| `rooms` | Created or updated on apply |
| `inspiration_items` | A copy of a photo is added with source `photo` |
| `audit_log` | `site_visit.started`, `site_visit.finished`, `site_visit.applied` |

Visit status values: `capturing`, `processing`, `ready`, `applied`, `failed`.

## Permissions

Every action, page and file route requires `projects.manage` and checks that the visit belongs to the signed in studio. Files are stored under `studios/{studioId}/projects/{projectId}/visits/{visitId}/` and `registerVisitFile` rejects any other path.

## How It Works

### Capturing

Photos are resized in the browser to about 2,000 pixels on the long side and saved as JPEG before upload. Voice notes are recorded with the browser's `MediaRecorder`. Each file is uploaded straight to the private store with a token from `/api/uploads`, then `registerVisitFile` reads the stored bytes and checks what the file really is. A photo must be JPG, PNG, WebP or GIF. A recording must be WebM, MP4, Ogg, WAV or MP3 and no larger than 25 MB. A file that fails the check is deleted from the store.

A room tag is either an existing room id or a typed name. A typed name that matches an existing room, ignoring case, links to that room.

Items can only be added or deleted while the visit status is `capturing`.

### Finishing

```mermaid
sequenceDiagram
  actor Designer
  participant Actions as Server actions
  participant Job as siteVisitWorkflow
  participant AI as AI Gateway
  participant DB as Postgres

  Designer->>Actions: finishVisit
  Actions->>DB: Set status processing
  Actions->>Job: jobs.processSiteVisit
  loop Voice notes, four at a time
    Job->>AI: Transcribe one recording
    AI-->>Job: Text
    Job->>DB: Save transcript on the item
  end
  Job->>AI: Draft from notes, measurements and up to 12 photos
  AI-->>Job: Structured draft
  Job->>DB: Save draft and set status ready
  Designer->>Actions: applyVisitDraft with the reviewed form
  Actions->>DB: Append to brief, update and add rooms, set status applied
```

`transcribeItem` uses the `transcription` model. A recording that cannot be transcribed is marked done with no text, so one bad file does not hold up the visit. `draftVisit` then sends the project name, the existing brief, scope and constraints, the existing room names, every note, transcript and measurement with its room, and up to 12 photos to the `vision` model. If nothing usable was captured the visit fails with a message that says so.

### Reviewing and Applying

`draftFromVisit` builds the review form. Rooms in the draft are matched to existing rooms by name. Room sizes come from the draft, or from measurements whose label clearly names a dimension, such as "Living Room Length". Labels that mention a window, door, bench or similar feature are not treated as room sizes.

`applyVisitDraft` runs only while the status is `ready`:

- Brief: the accepted paragraph is appended unless the brief already contains it.
- Scope and constraints: accepted lines are appended, skipping lines already present. Things the client wants to keep are included with the constraints.
- Existing rooms: only measured sizes are set, the type is filled if empty, and notes are appended.
- New rooms: created at the end of the room order. Items tagged on site to that room name are linked to the new room.

### Reopening

`reopenVisit` returns a `ready` or `failed` visit to `capturing` and discards the draft. Finishing again makes a new draft. Voice notes already transcribed are not transcribed again.

## Edge Cases and Limits

- A visit with no items cannot be finished.
- Notes are up to 4,000 characters. Measurements are 0.01 to 100 metres and stored as whole millimetres.
- Only the first 12 photos are sent to the model.
- An applied visit cannot be reopened.
- Sending a photo to Inspiration makes a copy, so removing it from Inspiration does not remove the visit's photo. A photo can be sent once.
- The audio route answers byte range requests, which Safari needs before it will play audio.
- Photos, transcripts and notes are sent to AI providers outside Australia. Recordings are sent for transcription. See [AI Architecture](../architecture/ai.md).
- With `AI_MOCK=1` outside production, transcription and drafting return fixed sample results.

## Related

- [Projects and Rooms](projects-and-rooms.md)
- [Inspiration and Moodboard](inspiration-and-moodboard.md)
- [Documents and Brief Import](documents-and-brief-import.md)
- [File Storage](../architecture/storage.md)
- [Background Work](../architecture/background-work.md)
- [AI Architecture](../architecture/ai.md)

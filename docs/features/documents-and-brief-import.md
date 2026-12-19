# Documents and Brief Import

A designer can start a project, or fill in an existing one, from a document the client or studio already has. The platform reads the document with AI and drafts the project name, client, brief, scope, constraints, budget, dates and rooms. Nothing reaches the project until the designer reviews the draft and accepts it.

## What It Does

- Accepts a PDF, a Word file (`.docx`), a text or Markdown file, or pasted text.
- Stores the file in the private file store under the project's folder.
- Reads it in a background job and saves a structured draft on the document record.
- Shows the draft as an editable form, with open questions the document left unclear.
- Applies the reviewed draft to the project and adds the rooms the designer kept.
- Lists every document on the project with its status, and lets a failed read be retried.

## User Flow

```mermaid
flowchart TD
  A[New Project or Documents tab] --> B{Source}
  B -->|Upload a file| C[File goes to private store]
  B -->|Paste text| D[Text saved on the document]
  C --> E[Status Being read]
  D --> E
  E --> F{Read worked}
  F -->|Yes| G[Draft ready to review]
  F -->|No| H[Could not be read]
  H -->|Try Again| E
  G --> I[Designer edits and accepts]
  I --> J[Project and rooms updated]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/new` | Start From a Document panel | Studio admin, designer |
| `/projects/[projectId]/documents` | Documents list and import panel | Studio admin, designer |
| `/projects/[projectId]/documents/[documentId]` | Review Imported Document | Studio admin, designer |
| `/api/uploads` (POST) | Issues a short lived upload token | Signed in with `projects.manage` |

## Code Entry Points

| File | Role |
|---|---|
| `components/projects/import-panel.tsx` | Upload and paste panel |
| `components/projects/draft-review.tsx` | Draft form, the watcher that refreshes while reading, and the retry button |
| `app/api/uploads/route.ts` | Checks the person, the project and the path, then issues the upload token |
| `app/(app)/projects/actions.ts` | `createProjectForImport`, `getUploadPrefix`, `registerUpload`, `importPastedText`, `retryExtraction`, `acceptDraft` |
| `lib/jobs/start.ts` | `jobs.readDocument` starts the background job |
| `workflows/jobs.ts` | `readDocumentWorkflow` |
| `lib/documents/extraction.ts` | `runExtraction`: loads the file, gets its text, calls the model, saves the draft or the failure |
| `lib/ai/extract-brief.ts` | `extractBrief`, the schema the model fills, and the mock result |
| `lib/documents/draft.ts` | `draftFromExtraction`: turns model output into form values |
| `lib/validation/projects.ts` | `importTextSchema`, `registerUploadSchema`, `draftSchema`, `checkUpload` |
| `lib/projects/document-status.ts` | Status wording |

## Data Touched

| Table | How It Is Used |
|---|---|
| `documents` | One row per import: kind, filename, file path, text, the extracted draft (`extracted`), status and error |
| `projects` | Created as "Untitled Project" for a new import. Updated when the draft is accepted |
| `rooms` | New rooms inserted on accept |
| `clients` | Found by name or created on accept when the draft has a client name |
| `audit_log` | `document.imported`, `document.draft_accepted`, `project.created` |

Document status values: `extracting`, `draft`, `accepted`, `failed`, `stored`.

## Permissions

All actions and screens require `projects.manage`. The upload route checks the same permission, that the project belongs to the person's studio, and that the path starts with that project's folder. `registerUpload` repeats the path check on the server.

## How It Works

Creating a project from a document, end to end:

```mermaid
sequenceDiagram
  actor Designer
  participant Browser
  participant Actions as Server actions
  participant Uploads as Uploads route
  participant Blob as Private file store
  participant Job as readDocumentWorkflow
  participant AI as AI Gateway
  participant DB as Postgres

  Designer->>Browser: Choose a file on New Project
  Browser->>Actions: createProjectForImport
  Actions->>DB: Insert Untitled Project
  Actions-->>Browser: projectId and upload prefix
  Browser->>Uploads: Ask for an upload token
  Uploads->>DB: Check session, permission and project
  Uploads-->>Browser: Token limited to path, type and size
  Browser->>Blob: Upload the file directly
  Browser->>Actions: registerUpload
  Actions->>DB: Insert document with status extracting
  Actions->>Job: jobs.readDocument
  Job->>Blob: Read the file
  Job->>AI: extractBrief with text or PDF
  AI-->>Job: Structured draft
  Job->>DB: Save draft and set status draft
  Browser->>Actions: Review page refreshes until the draft is ready
  Designer->>Browser: Edit the draft and accept
  Browser->>Actions: acceptDraft
  Actions->>DB: Update project, add rooms, set status accepted
```

### Reading the File

`runExtraction` chooses how to send the content:

| Content | What Is Sent to the Model |
|---|---|
| Pasted text, text file, Markdown | The text, up to 200,000 characters |
| Word file | Plain text pulled out with the `mammoth` library |
| PDF | The PDF file itself, as a file attachment |

A file with fewer than 40 readable characters fails with a message the designer can read. Any other failure stores a general message and sets the status to `failed`.

### The Model Call

`extractBrief` uses the `extraction` model from `lib/ai/models.ts` and asks for a structured object. Providers limit how many optional fields a schema may have, so the schema sent to the model uses empty strings for missing text and only numbers are nullable. `toExtraction` converts that back to the stored shape. With `AI_MOCK=1` outside production a fixed sample draft is returned and no model is called.

### Review and Accept

`draftFromExtraction` turns the draft into form values. Anything out of range becomes empty so the form never opens in an invalid state: budgets above the money limit, dimensions outside 0.1 to 100 metres, badly formed dates, emails and phone numbers. Open questions, budget notes and timing notes are listed above the form.

`acceptDraft` runs only while the document status is `draft`. It parses the form with `draftSchema`, finds or creates the client, updates the project fields, inserts the rooms that were ticked and whose names are not already on the project, and marks the document `accepted`. This is the only path by which model output reaches a project.

### If the Job System Is Down

`jobs.readDocument` first tries to start a durable workflow. If that fails, the same work runs after the response is sent, so the document is still read. See [Background Work](../architecture/background-work.md).

## Edge Cases and Limits

- Maximum file size is 25 MB. Pasted text must be 80 to 200,000 characters.
- Allowed upload types: PDF, Word `.docx`, plain text and Markdown. The upload token enforces type and size at the store.
- Up to 60 rooms are taken from a draft.
- A draft can be accepted once. A second attempt reports that it has already been used.
- Rooms are matched by name without regard to case. A room that already exists is skipped, not updated.
- Accepting a draft overwrites the project's name, address, budget, dates, brief, scope and constraints with the form values. The client is only changed when the draft has a client name.
- Document content is sent to an AI provider outside Australia. See [AI Architecture](../architecture/ai.md).
- The `documents.kind` enum also has `plan` and `photo`, but the import form only offers proposal, specification and other.

## Related

- [Projects and Rooms](projects-and-rooms.md)
- [Clients](clients.md)
- [Proposals](proposals.md)
- [Site Visits](site-visits.md)
- [File Storage](../architecture/storage.md)
- [Background Work](../architecture/background-work.md)
- [AI Architecture](../architecture/ai.md)
- [Environment Variables](../ENVIRONMENT.md)

# Proposals

A proposal is a written document the studio sends a client before design work starts. The platform drafts it with AI from the facts already on the project, the designer edits it, and it is downloaded as a branded PDF or sent for e-signature.

## What It Does

- Writes a proposal from the project's brief, scope, constraints, budget, dates, rooms, an optional design fee and the designer's own notes.
- Lets the designer edit the title and every section before anyone else sees it.
- Keeps each generated proposal as its own version. The screen shows the latest.
- Produces a PDF with the studio's logo and colours.
- Locks the text once it is out for signature or signed, and prints the signed copy with a signing certificate.

## User Flow

```mermaid
flowchart TD
  A[Proposal tab] --> B[Add notes and design fee]
  B --> C[Write Proposal]
  C --> D[AI drafts title and sections]
  D --> E[Designer edits and saves]
  E --> F[Download PDF]
  E --> G[Send for signature]
  G --> H[Text is locked]
  H --> I[Client signs or declines]
  E --> J[Write a New Version]
  J --> D
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/proposal` | Proposal: start form, editor or locked view, signature panel | Studio admin, designer |
| `/api/projects/[projectId]/proposals/[proposalId]/pdf` (GET) | The proposal as a PDF download | Signed in with `projects.manage` |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/[projectId]/proposal/page.tsx` | Loads the latest proposal and whether it is locked |
| `components/projects/proposal-forms.tsx` | `ProposalStart` (notes and fee) and `ProposalEditor` (title and sections) |
| `app/(app)/projects/actions.ts` | `createProposal` and `saveProposal` |
| `lib/ai/generate-proposal.ts` | `generateProposal`: the prompt, the rules and the mock |
| `lib/documents/proposal-pdf.tsx` | PDF layout with `@react-pdf/renderer` |
| `lib/documents/pdf-kit.ts` | Shared PDF helpers: branding, fonts, images |
| `app/api/projects/[projectId]/proposals/[proposalId]/pdf/route.ts` | Permission check, loads branding and any signature, returns the PDF |
| `components/signatures/signature-panel.tsx` | Send, resend and cancel a signature request |
| `lib/signatures/queries.ts` | `signatureLocked`, `latestSigned` |
| `lib/validation/projects.ts` | `proposalNotesSchema`, `proposalContentSchema` |

## Data Touched

| Table | How It Is Used |
|---|---|
| `proposals` | One row per generated version: `content` (title and sections as JSON) and `designer_notes` |
| `projects`, `rooms`, `clients` | Read for the facts given to the model |
| `studio_branding` | Read for the PDF logo and colours |
| `signature_requests`, `signatures` | Read to decide whether the proposal is locked and to print the signed copy |
| `audit_log` | `proposal.generated`, `proposal.updated` |

## Permissions

The page, both actions and the PDF route require `projects.manage`. The PDF route answers Not Found, not Forbidden, to anyone else. Clients never open this page. They receive a proposal only through a signature request, covered in [E-Signature](e-signature.md).

## How It Works

### Writing

`createProposal` gathers the facts and calls `generateProposal`, which uses the `writing` model. The system prompt tells the model to:

- use only the facts given and never invent prices, dates, inclusions or promises
- never mention trade pricing, supplier discounts or studio margin
- write up to eight named sections in a fixed order, skipping any with no facts
- use Title Case headings and plain text bodies, with no em or en dashes
- keep to roughly 500 to 800 words

The budget is sent as formatted text, such as an amount "including GST" or "plus GST". The design fee is sent as an amount including GST. Trade cost and margin are not part of the facts. The result is saved as a new `proposals` row. If the model call fails, nothing is saved and the designer is asked to try again.

With `AI_MOCK=1` outside production a fixed three section proposal is returned.

### Editing and Locking

`saveProposal` validates the edited content (1 to 20 sections) and updates the row. It refuses when `signatureLocked` is true, which means a signature request for this proposal is sent and still open, or signed. To change a locked proposal the designer cancels the request or writes a new version, which is a new row and so is not locked.

### PDF

The PDF route loads the project, proposal, branding and the latest signed request. If the proposal was signed, the PDF prints the snapshot that was signed, not the current row, and adds a certificate as the last page with the signer's name and email, the typed name, the time, a masked network address, the device, the document hash and the words agreed to. The logo is embedded only when it is a PNG or JPG. Otherwise the studio name is printed as text. The response is sent with `Cache-Control: private, no-store`.

## Edge Cases and Limits

- Only the latest proposal is shown. Older versions stay in the table with no screen to browse them.
- Designer notes are limited to 4,000 characters, the title to 160, each heading to 120 and each section body to 8,000.
- The proposal is written from the project as it is now. Later changes to the brief do not update an existing proposal.
- Signing a proposal moves the project stage to Concept. See [Projects and Rooms](projects-and-rooms.md).
- Project facts, including the client's name and site address, are sent to an AI provider outside Australia. See [AI Architecture](../architecture/ai.md).

## Related

- [E-Signature](e-signature.md)
- [Projects and Rooms](projects-and-rooms.md)
- [Documents and Brief Import](documents-and-brief-import.md)
- [Team, Branding and Security](team-branding-and-security.md)
- [E-Signature Architecture](../architecture/e-signature.md)
- [AI Architecture](../architecture/ai.md)

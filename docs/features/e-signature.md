# E-Signature

The studio can send a proposal, or the final selections in a presentation, to one person on the project to sign online. The signer types their name, ticks an agreement and presses Sign. The exact document, a fingerprint of it, and evidence of who signed and from where are kept.

## What It Does

- Two kinds of document can be sent: a `proposal`, or a `presentation`, which means the final selections it shows with client prices.
- What is sent is copied at that moment (the snapshot) and fingerprinted with SHA-256 (the document hash).
- The signer gets an email with a private link. A signed in client on the project can also sign from their home page.
- The signer can sign or decline with a reason. The studio is emailed either way.
- The studio can cancel a waiting request, or resend it with a fresh link.
- A signed proposal prints with a Certificate of Signature as its last page.
- Signing a proposal moves the project to the Concept stage. Signing final selections moves it to the Approved stage. Stages only ever move forward.

The design of the fingerprint and the evidence is covered in [E-Signature Architecture](../architecture/e-signature.md).

## User Flow

```mermaid
flowchart TD
  A[Designer chooses Send for Signature] --> B[Pick recipient and time limit]
  B --> C[Document copied and fingerprinted]
  C --> D[Email with private link]
  D --> E{Signer response}
  E -->|Signs| F[Signature and evidence saved]
  E -->|Declines| G[Reason saved]
  E -->|No response| H[Request expires]
  F --> I[Studio emailed and stage moves forward]
  G --> J[Studio emailed]
  D --> K[Designer cancels or resends]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/proposal` | Proposal editor with the signature panel | Studio with `projects.manage` |
| `/projects/[projectId]/presentations/[presentationId]` | Presentation builder with the signature panel | Studio with `projects.manage` |
| `/sign/[token]` | The document and the signing form, opened from the emailed link | Anyone holding the link. Signs as the named recipient |
| `/portal/signatures/[requestId]` | The same view for a signed in person | A client on the project can sign. The studio can look but not sign |
| `/portal` | Client home, which lists documents waiting and signed | Client |
| `/api/projects/[projectId]/proposals/[proposalId]/pdf` | Proposal PDF, with the certificate page once signed | Studio |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/signature-actions.ts` | `sendForSignature`, `cancelSignature`, `resendSignature` |
| `app/sign/actions.ts` | `signDocument`, `declineDocument` |
| `lib/signatures/build.ts` | Builds the document to sign from what is saved now |
| `lib/signatures/document.ts` | Pure parts: canonical JSON, `documentHash`, agreement text, request states, expiry. Unit tested in `tests/signatures.test.ts` |
| `lib/signatures/queries.ts` | Access by link or by session, signer choices, lock check, lists |
| `lib/signatures/notify.ts` | Emails to the signer and to the studio |
| `lib/validation/signatures.ts` | Zod schemas for sending, signing and declining |
| `components/signatures/` | Signing view, sign form, signature pad, certificate, studio controls |

## Data Touched

| Table | How It Is Used |
|---|---|
| `signature_requests` | One row per request: `kind`, `target_id`, `snapshot`, `document_hash`, `status`, recipient, `token_hash`, `expires_at`, `decline_reason` |
| `signatures` | One row per signed request: typed name, optional drawn signature, the agreed words, network address, user agent, time |
| `proposals` | Read to build the proposal document. Locked for editing while a request is sent or signed |
| `presentations`, `presentation_sections` and the selections tables | Read to build the final selections document |
| `project_members`, `clients` | Who a document can be sent to |
| `projects` | `stage` moves forward on signing |
| `audit_log` | `signature.sent`, `signature.resent`, `signature.cancelled`, `signature.signed`, `signature.declined` |
| `rate_limits` | Attempts against emailed links per network address |

## Permissions

| Action | Rule |
|---|---|
| Send, cancel, resend | `requirePermission("projects.manage")`, and the request must belong to the signed in studio |
| Sign or decline by link | The token must hash to a request's `token_hash`. The signer acts as the recipient the request was sent to |
| Sign or decline while signed in | The `client` role and a `project_members` row for the request's project |
| View only | Studio users with `projects.manage` can open the signing page. `signDocument` and `declineDocument` refuse a studio viewer |

## How It Works

### Sending

`sendForSignature` checks the recipient is one of the signer choices: clients invited to the project, plus the project's client record if it has an email. For a presentation it requires the presentation to be published and to show at least one room of items. It then refuses if the same document already has a request waiting, or if a proposal is already signed. Only one request is out for a document at a time, so a client is never asked to sign two versions.

The request row stores the snapshot, its hash, a hash of the link token, and an expiry of 7, 14, 30 or 60 days.

### Signing

```mermaid
sequenceDiagram
  participant D as Designer
  participant App as Studio Anju
  participant DB as Postgres
  participant M as Email
  participant S as Signer

  D->>App: sendForSignature
  App->>DB: Build document, store snapshot and document hash
  App->>DB: Store hash of the link token
  App->>M: Email with private link
  M-->>S: Please Sign email
  S->>App: Opens the sign page
  App->>DB: accessByToken finds the request by token hash
  App-->>S: Shows the stored snapshot
  S->>App: signDocument with typed name and agreement
  App->>DB: Rebuild the document and compare its hash
  App->>DB: Update request to signed where still sent and in date
  App->>DB: Insert signatures row with evidence
  App->>DB: advanceStage forward
  App->>M: Notify the person who sent it
  App-->>S: Certificate shown
```

Before a signature is accepted, the document is rebuilt from the live proposal or presentation and hashed again. If the hash no longer matches, the signer is told the document has changed and to ask for the latest version. The request is claimed by one `UPDATE` that succeeds only while the status is `sent` and the expiry is in the future, so two submissions cannot both sign. If saving the signature row then fails, the request is put back to `sent`.

Opening the page signs nothing. A mail app that previews the link changes no state.

### Declining, Cancelling and Resending

- **Decline** sets the status to `declined` with an optional reason of up to 1,000 characters, and emails the sender.
- **Cancel** sets the status to `cancelled` and clears `token_hash`, so the emailed link stops working at once.
- **Resend** first rebuilds and re-hashes the document. If it has changed the resend is refused and the request must be cancelled and sent again. Otherwise a new token replaces the old one, the expiry is renewed for at least 7 days, and a new email goes out. The old link stops working.

### Expiry

Expiry is not a stored status. A request with status `sent` whose `expires_at` has passed is shown as expired by `requestState`.

### Proposal Locking

While a proposal has a request that is sent or signed, `saveProposal` refuses edits. The designer must cancel the request or write a new version.

## Edge Cases and Limits

- A drawn signature is optional. It must be a PNG data URL of at most 200,000 characters.
- Attempts against emailed links are limited to 30 per network address per 10 minutes.
- A presentation can be sent again after it is signed, because selections can change. A signed proposal cannot. A new proposal version is needed.
- The client home lists only requests that are waiting or signed. Declined, cancelled and expired ones are not listed there.
- The certificate shows the network address with its last part hidden, and a short device description.
- The agreement words are stored with every signature exactly as shown.
- If the email cannot be sent, the request is still created and the action reports `emailed: false`. The designer can resend.
- The certificate page is added to the proposal PDF. A PDF certificate for signed selections is not confirmed in code.

## Related

- [E-Signature Architecture](../architecture/e-signature.md)
- [Proposals](proposals.md)
- [Presentations and Approvals](presentations-and-approvals.md)
- [Client Portal](client-portal.md)
- [Projects and Rooms](projects-and-rooms.md)
- [Email and SMS](../architecture/email-and-sms.md)
- [Data Model](../DATA-MODEL.md)

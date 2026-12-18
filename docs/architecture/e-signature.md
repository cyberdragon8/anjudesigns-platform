# E-Signature Architecture

How a signed document is made tamper evident: what is stored, how the fingerprint is worked out, and what evidence is kept. The user facing flow is in the [E-Signature feature guide](../features/e-signature.md).

## Design in One Paragraph

When a document is sent, the app stores a full copy of it (the snapshot) and a SHA-256 fingerprint of that copy (the document hash). The signer sees the stored snapshot. At the moment of signing, the app rebuilds the document from live data and requires the same fingerprint. The signature row then records who signed, the exact words they agreed to, and where they signed from. Nothing here uses certificates or a third party signing service. It is a typed name electronic signature with evidence.

## What Is Stored

```mermaid
erDiagram
  signature_requests ||--o| signatures : "signed by"
  projects ||--o{ signature_requests : has
  signature_requests {
    uuid id
    text kind
    uuid target_id
    jsonb snapshot
    text document_hash
    text status
    text recipient_email
    text token_hash
    timestamp expires_at
  }
  signatures {
    uuid request_id
    text typed_name
    text drawn_signature
    text agreed_text
    text ip_address
    text user_agent
    timestamp signed_at
  }
```

`signatures.request_id` has a unique index, so a request can hold one signature only.

## The Snapshot

`lib/signatures/build.ts` builds the document from what a client is already shown.

| Kind | Contents |
|---|---|
| `proposal` | Title and each section's heading and body |
| `presentation` | Title, intro, and for each items section: its title, each item's name, product, quantity, client price and total, plus the room and overall totals |

Trade cost, supplier and margin never enter the snapshot, because it is built from the same `loadSections` output a client sees.

## The Fingerprint

`documentHash` in `lib/signatures/document.ts` does three things:

1. **Normalise.** Line endings in text are converted to `\n`, because they differ between devices.
2. **Canonical JSON.** Object keys are sorted, undefined values are dropped, and no spacing is used. The same document always gives the same text whatever order its fields were written in.
3. **Hash.** SHA-256 over the UTF-8 text, as 64 lowercase hex characters.

The hash is shown on the certificate in groups of eight characters so it can be compared by eye.

## Why It Is Tamper Evident

| Risk | What Prevents It |
|---|---|
| The studio edits a proposal after sending | `saveProposal` refuses while a request is sent or signed. At signing, the document is rebuilt and its hash must equal the stored hash |
| Selections or prices change after sending | The rebuilt presentation document has a different hash, so signing is refused with "this document has changed" |
| The stored snapshot is altered later | Its hash would no longer match `document_hash`, which can be recomputed from the snapshot at any time |
| Two people sign at once | The status change is one `UPDATE` with `status = 'sent'` and `expires_at > now` in the condition |
| A resend silently changes the document | `resendSignature` rebuilds and compares the hash first, and refuses if it differs |
| A leaked database reveals signing links | Only `token_hash` is stored. The token is 32 random bytes, shown once in the email |

This shows a change. It does not stop someone with direct database write access from replacing both the snapshot and the hash together. The audit log and the emailed notices are separate records of the event.

## Link Tokens

Tokens reuse `lib/presentations/tokens.ts`: 32 random bytes as base64url, hashed with SHA-256 before storage. `accessByToken` looks the request up by the hash. Cancelling clears `token_hash`, and resending replaces it, so an old link finds nothing. Link attempts are limited to 30 per network address per 10 minutes through `lib/security/rate-limit.ts`.

## Evidence

Each `signatures` row keeps:

| Field | Meaning |
|---|---|
| `signer_user_id` | Set when a signed in client signed. Empty when signed from the emailed link |
| `signer_name`, `signer_email` | The viewer's identity: the client's account, or the recipient the link was sent to |
| `typed_name` | What the signer typed |
| `drawn_signature` | Optional PNG data URL, size limited |
| `agreed_text` | The exact agreement sentence shown beside the checkbox |
| `ip_address` | The first address in the forwarded-for header, as the platform reports it |
| `user_agent` | Up to 500 characters |
| `signed_at` | The same moment the request was marked signed |

The certificate masks the last part of the address and shows a short device description. The full values stay in the database.

## Request States

`status` holds four stored values. Expired is worked out from the expiry time.

```mermaid
stateDiagram-v2
  [*] --> sent
  sent --> signed: signDocument
  sent --> declined: declineDocument
  sent --> cancelled: cancelSignature
  sent --> expired: expires_at passes
  sent --> sent: resendSignature
  expired --> sent: resendSignature
  expired --> cancelled: cancelSignature
  signed --> [*]
  declined --> [*]
  cancelled --> [*]
```

A request with status `sent` past its expiry is displayed as expired. `signDocument` and `declineDocument` use the worked out state, so both refuse it. `cancelSignature` and `resendSignature` check the stored status only, which is still `sent`, so an expired request can still be cancelled, or resent with a fresh link and a renewed expiry.

## Stage Side Effects

| Signed Kind | Stage Reached | Reason Recorded |
|---|---|---|
| `proposal` | `concept` | `proposal_signed` |
| `presentation` | `approved` | `selections_signed` |

`advanceStage` never moves a project backwards and never throws.

## Related

- [E-Signature Feature Guide](../features/e-signature.md)
- [Authentication](authentication.md)
- [Email and SMS](email-and-sms.md)
- [Data Model](../DATA-MODEL.md)

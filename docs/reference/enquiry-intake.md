# Website Enquiry Intake

The studio's marketing website posts its enquiry form to the platform, server to server, and each enquiry becomes a lead.

- Route: `app/api/public/enquiry/route.ts`
- Payload rules: `lib/validation/enquiry.ts`. It imports only zod, so the website can copy the file and check the form with the same rules.
- Signature, studio choice, lead id and note: `lib/leads/enquiry.ts`. Saving and emails: `lib/leads/enquiry-intake.ts`, `lib/email/enquiry.ts`.

## Switching It On

Set `ENQUIRY_SECRET` on the platform and the same value on the website. Set `ENQUIRY_STUDIO_SLUG` to the studio that receives enquiries. `ENQUIRY_NOTIFY_EMAILS` (comma separated) adds people to the New Enquiry email, for example someone who is not on the platform yet. Without the secret the address answers 404. See [ENVIRONMENT.md](../ENVIRONMENT.md).

Post from the website's server only, never from the browser: the secret must not reach the page. The route sends no CORS headers and reads no cookies.

## Request

`POST https://app.studioanju.com.au/api/public/enquiry`

| Header | Value |
|---|---|
| `Content-Type` | `application/json` |
| `X-Enquiry-Timestamp` | The time of sending, in whole seconds since 1970 (not milliseconds) |
| `X-Enquiry-Signature` | HMAC SHA-256 of `${timestamp}.${rawBody}` with `ENQUIRY_SECRET`, as lower case hex. A `sha256=` prefix is accepted |

Sign the exact bytes that are sent. Build the JSON string once, sign that string and send that string. A request more than five minutes old, or dated more than five minutes ahead, is refused, so sign again on every retry. The body may be up to 32 KB.

### Body

| Field | Required | Rules |
|---|---|---|
| `enquiryId` | Yes | A UUID made once per submission and sent again on every retry of it |
| `fullName` | Yes | 2 to 120 characters |
| `email` | Yes | A valid address. Saved in lower case |
| `mobile` | No | An Australian mobile: `0412 345 678`, `+61 412 345 678`, `61412345678` or `+61 (0)412 345 678`, with or without spaces. Saved as `+61412345678`. Anything else is an error |
| `suburb` | No | Up to 80 characters |
| `projectType` | No | `furniture_styling`, `interiors_finishes`, `full_interior_design` or `not_sure` (the default) |
| `rooms` | No | A list of up to 20 names, each up to 60 characters |
| `budgetRange` | No | `under_10k`, `10k_to_25k`, `25k_to_50k`, `50k_to_100k`, `100k_to_250k`, `over_250k` or `not_sure` |
| `timing` | No | `asap`, `within_3_months`, `3_to_6_months`, `6_to_12_months`, `over_12_months` or `flexible` |
| `heardFrom` | No | `google`, `instagram`, `facebook`, `pinterest`, `referral`, `past_client` or `other` |
| `message` | Yes | Up to 4,000 characters. Line breaks are kept |
| `consent` | Yes | Must be `true`. The required tick, shown as "I agree to be contacted about my enquiry." It allows messages about this enquiry only and is never consent to marketing |
| `marketingConsent` | No | `true` only when the visitor ticked the separate, optional box, shown as "I would also like to receive news and offers by email. I can unsubscribe at any time." Left out, `null` or `false` mean no. Any other value is an error. The box must never be ticked for the visitor |
| `context` | No | `pageUrl`, `referrer`, `utmSource`, `utmMedium`, `utmCampaign`, `utmTerm`, `utmContent`. Addresses must start with `http` or `https` and be under 500 characters. Anything unusable here is dropped without an error |

An optional field can be left out, or sent as `null` or `""`. Unknown fields are ignored. HTML tags and control characters are removed from every text field before it is saved.

### What Each Answer Becomes

| Answer | On the lead |
|---|---|
| `fullName`, `email`, `mobile` | Client name, email, phone |
| `projectType` | Proposal type. `not_sure` leaves it undecided |
| `rooms` | Rooms |
| `budgetRange` | Budget estimate in cents: $10,000, $17,500, $37,500, $75,000, $175,000 and $250,000 for the six bands in order. `not_sure` leaves it empty. The band is always in the notes |
| `heardFrom` | Source. `google` is Website, `instagram` is Instagram, `referral` is Referral, `past_client` is Repeat Client, the rest are Other. Left out, the source is Website |
| `message`, `suburb`, `timing` and the labels of the lists above | Notes |
| `context` | Kept with the lead's activity and shown on the lead page as "From the Website Enquiry Form" |

### Consent

The form has two boxes. Their wording is exported from `lib/validation/enquiry.ts` as `contactConsentLabel` and `marketingConsentLabel`, so the website shows the same words the platform records.

| Box | Field | Recorded as | What it allows |
|---|---|---|---|
| Required: "I agree to be contacted about my enquiry." | `consent` | `enquiry_contact` | Messages about that enquiry: the thank you email and the studio's replies. No news and offers |
| Optional, never pre-ticked: "I would also like to receive news and offers by email. I can unsubscribe at any time." | `marketingConsent` | `enquiry_form` | The same, plus News and Offers, until the person unsubscribes |

The wording ticked is kept with the record. Both are shown on the lead ("Agreed to be contacted about this enquiry only. Did not ask for news and offers", or "... and asked for news and offers"), in the lead's notes, and on the client's Messages and Consent panel.

The lead is added at the New stage. Studio admins are emailed, with replies going to the person who enquired, and see "New Enquiry From ..." in their inbox. The person who enquired gets a short thank you email.

## Responses

| Status | Body | Meaning |
|---|---|---|
| 201 | `{ "ok": true }` | The lead was made |
| 200 | `{ "ok": true }` | This `enquiryId` was already received. Nothing new was made and no email was sent |
| 400 | `{ "ok": false, "error": "..." }` | The body is not valid JSON |
| 401 | `{ "ok": false, "error": "..." }` | The signature or timestamp is missing, wrong or out of date |
| 404 | Empty | The intake is switched off, or the studio could not be worked out |
| 413 | `{ "ok": false, "error": "..." }` | The body is over 32 KB |
| 415 | `{ "ok": false, "error": "..." }` | The content type is not `application/json` |
| 422 | `{ "ok": false, "fieldErrors": { "mobile": ["..."] } }` | One or more fields failed. Each message is written to show beside its field |
| 429 | `{ "ok": false, "error": "..." }` | Too many requests. Wait for the seconds in `Retry-After` |
| 500 | `{ "ok": false, "error": "..." }` | The lead could not be saved. Retry with the same `enquiryId` |

Retry on 429, 500 and network failures, always with the same `enquiryId`. Do not retry 400, 401, 413, 415 or 422.

Limits: 30 requests a minute from one address, and 120 correctly signed requests an hour for the studio.

## Sending an Enquiry From Node

```ts
import { createHmac, randomUUID } from "node:crypto";

export async function sendEnquiry(form: { fullName: string; email: string; message: string; mobile?: string; wantsNews?: boolean }) {
  const body = JSON.stringify({
    enquiryId: randomUUID(), // Keep this and reuse it if the post is retried.
    fullName: form.fullName,
    email: form.email,
    mobile: form.mobile,
    projectType: "full_interior_design",
    rooms: ["Living Room", "Kitchen"],
    budgetRange: "50k_to_100k",
    timing: "within_3_months",
    heardFrom: "instagram",
    message: form.message,
    consent: true, // The required box.
    marketingConsent: form.wantsNews === true, // The optional box. Never ticked for the visitor.
    context: { pageUrl: "https://www.studioanju.com.au/contact", utmSource: "instagram" },
  });

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac("sha256", process.env.ENQUIRY_SECRET!).update(`${timestamp}.${body}`).digest("hex");

  const response = await fetch("https://app.studioanju.com.au/api/public/enquiry", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Enquiry-Timestamp": timestamp, "X-Enquiry-Signature": signature },
    body,
  });

  if (response.status === 422) return { ok: false as const, fieldErrors: (await response.json()).fieldErrors as Record<string, string[]> };
  return { ok: response.ok as boolean };
}
```

## How a Repeat Is Recognised

The lead's id is worked out from the studio and the `enquiryId`, so a second post of the same enquiry asks the database for a row that already exists and is turned away there. Two posts arriving at the same moment still make one lead. The check is by `enquiryId` only: a retry with different answers does not change the lead.

## Tests

- `tests/enquiry.test.ts`: the payload rules, the signature, the studio choice, the repeat check and the note.
- `e2e/enquiry.spec.ts`: a signed post becoming a lead on the board, a bad signature and a repeat post. It uses `ENQUIRY_SECRET` and `ENQUIRY_STUDIO_SLUG` from `playwright.config.ts`.

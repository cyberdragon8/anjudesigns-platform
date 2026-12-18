# Email and SMS

How the platform sends email and text messages, how tests capture them, and how supplier replies come back in.

For which events send a message to whom, see [Notifications and Inbox](notifications-and-inbox.md).

## Email Out

All email goes through one function, `sendEmail` in `lib/email/index.ts`, which uses Resend.

```mermaid
flowchart TD
  A["sendEmail"] --> C{"EMAIL_CAPTURE_FILE set and not production"}
  C -- Yes --> F["Append the message to the capture file"]
  C -- No --> K{"RESEND_API_KEY set"}
  K -- Yes --> R["Send through Resend"]
  K -- No --> P{"Production"}
  P -- Yes --> E["Throw an error"]
  P -- No --> T["Print the message to the terminal"]
```

| Situation | What Happens |
|---|---|
| Normal | Sent through Resend from the address in `EMAIL_FROM` |
| No `RESEND_API_KEY`, local | Printed to the terminal, so sign in codes are usable without a mail account |
| No `RESEND_API_KEY`, production | Throws. Nobody can sign in, because codes cannot be sent |
| `EMAIL_CAPTURE_FILE` set, not production | Written as one JSON line per message to that file. Browser tests read it |
| Resend reports an error | Throws with the provider's message |

A message can carry a `replyTo` address, a `fromName` and attachments. With `fromName`, a supplier sees the studio's name, sent from the platform's verified address.

### The Layout

The same file holds the HTML building blocks so every email looks alike: `layout`, `para`, `note`, `button`, `quote`, `codeBlock` and `escapeHtml`. Every message is sent as both HTML and plain text. Anything a person typed is passed through `escapeHtml` before it goes into HTML.

Images in email must load from a public address, so they are served from the production address under `/brand/`.

### Who Calls It

| Caller | Message |
|---|---|
| `lib/email/sign-in-code.ts` | The sign in code |
| `lib/email/passkey-added.ts` | A passkey was added to your account |
| `app/(app)/settings/team/actions.ts` | Welcome to the team |
| `lib/presentations/notify.ts` | Presentation ready, reminders, and notices to the studio |
| `lib/signatures/notify.ts` | A document to sign, and the outcome |
| `lib/messages/server.ts` | A new message on a project |
| `lib/payments/notify.ts` | A card payment was received |
| `app/(app)/projects/order-actions.ts` | Availability checks and purchase orders to suppliers |
| `app/api/webhooks/resend-inbound/route.ts` | Tells the designer a supplier replied |
| `app/(app)/help/support/actions.ts` | A support request, to `SUPPORT_EMAIL` |

## Email In

Supplier replies are the only inbound email.

```mermaid
sequenceDiagram
  participant D as Designer
  participant A as App
  participant R as Resend
  participant S as Supplier

  D->>A: Send request
  A->>R: Email with a reply address holding the request token
  R->>S: Delivered
  S->>R: Reply
  R->>A: POST to the inbound webhook
  A->>A: Check the signature and timestamp
  A->>A: Find the request by the token
  A->>A: Store the message once
  A->>D: Email that a reply arrived
```

| Part | Detail |
|---|---|
| Reply address | `orders+<token>@<INBOUND_EMAIL_DOMAIN>`. The token is `supplier_requests.reply_token` |
| Without `INBOUND_EMAIL_DOMAIN` | Replies go to the designer's own inbox and can be pasted onto the request by hand |
| Webhook | `/api/webhooks/resend-inbound`. The signature check is in `lib/orders/webhook.ts` and uses `RESEND_WEBHOOK_SECRET` |
| Without `RESEND_WEBHOOK_SECRET` | Inbound deliveries are refused |
| Duplicates | `email_messages.provider_id` is unique, so a delivery that arrives twice is stored once |

The full flow is in [Ordering](../features/ordering.md).

## SMS

Text messages go through `sendSms` in `lib/sms/index.ts`, which calls MessageMedia. A text is always an extra to an email. If texts are not set up or one fails, the email has still gone, so a problem is logged and never stops the action.

| Behaviour | Detail |
|---|---|
| Numbers | Australian mobiles only. `normaliseMobile` accepts `04xxxxxxxx`, `614xxxxxxxx` and `+614xxxxxxxx` and converts to international form. Anything else is skipped |
| Length | Clipped to 459 characters |
| Not set up | Without `MESSAGEMEDIA_API_KEY` and `MESSAGEMEDIA_API_SECRET`, texts are skipped. Locally the text is printed to the terminal |
| Sender | `MESSAGEMEDIA_SENDER` when set, as an alphanumeric sender name |
| Timeout | Ten seconds |
| Capture | `SMS_CAPTURE_FILE` outside production writes the text to a file for tests |

The only caller is `lib/presentations/notify.ts`: a presentation is ready, and its reminder. The number comes from `project_members.phone`.

## Test and Local Behaviour

| Variable | Effect | Honoured in Production |
|---|---|---|
| `EMAIL_CAPTURE_FILE` | Emails are written to this file | No |
| `SMS_CAPTURE_FILE` | Texts are written to this file | No |

The browser tests set both and read codes and notices back with helpers in `e2e/fixtures.ts`. See [Testing](../operations/testing.md).

## Not Proven

The existing launch notes record that sending real email, the shape of real inbound deliveries and sending a real text had not been proven against the live services when they were written. Whether that has changed is not confirmed in code. See [Status](../STATUS.md).

## Related

- [Notifications and Inbox](notifications-and-inbox.md)
- [Ordering](../features/ordering.md)
- [Environment Variables](../ENVIRONMENT.md)
- [Integrations](../INTEGRATIONS.md)

# Notifications and Inbox

How people find out that something needs them. The platform has three channels: email, SMS (text message) for one event, and the studio's in-app inbox. There is no notifications table and no queue. Emails and texts are sent inline by the action that causes them, and the inbox is computed from existing records each time it is read.

## Overview

```mermaid
flowchart LR
  subgraph Events
    A[Client action]
    B[Studio action]
    C[Supplier reply webhook]
    D[Payment webhook]
    E[Daily reminder cron]
    F[Background job finishes]
  end
  subgraph Channels
    M[Email through Resend]
    S[SMS through MessageMedia]
    I[Inbox feed computed on read]
  end
  A --> M
  B --> M
  B --> S
  C --> M
  D --> M
  E --> M
  E --> S
  A --> I
  C --> I
  F --> I
  I --> G[Bell, Dashboard and Inbox page]
  M --> H[Studio team, clients and suppliers]
  S --> J[Invited clients with a mobile on file]
```

| Channel | Reaches | Code |
|---|---|---|
| Email | Studio team, clients, suppliers, the support address | `lib/email/index.ts` |
| SMS | Invited clients with an Australian mobile on their project membership | `lib/sms/index.ts` |
| Inbox | Studio admins and designers | `lib/inbox/feed.ts`, `lib/inbox/group.ts` |

Clients have no inbox. They are told by email, and see what is waiting on their portal home.

## Design Rules

- **A notice never undoes the action.** Each sender wraps its email in a try and catch and logs the failure. The message, decision or payment is already saved. The one exception is sending a supplier request, where a failed email returns an error and nothing is marked sent.
- **No stored notifications.** The inbox reads the same tables the screens read, so it cannot drift from the truth and needs no clean up.
- **Per person "new" marker.** One timestamp, `memberships.inbox_seen_at`, records when a person last marked the inbox as seen.
- **Studio scoping.** Every inbox query filters on `studio_id`. Cost related items are only read for people with the matching permission.

## Emails Sent

| Event | To | Sent From |
|---|---|---|
| Sign in code requested | The person signing in | `lib/email/sign-in-code.ts`, called by `lib/auth/index.ts` |
| Passkey added to an account | The account owner | `lib/email/passkey-added.ts`, called by `lib/auth/index.ts` |
| Team member invited, or invite resent | The new team member | `app/(app)/settings/team/actions.ts` |
| Presentation published | Every client invited to the project | `notifyClients` in `lib/presentations/notify.ts`, called by `setPublished` |
| Client invited while a presentation is already published | That client | `notifyClients`, called by `inviteClient` |
| Presentation waiting three days with no decisions | Every invited client, once | `notifyClients` with `reminder`, called by `/api/cron/presentation-reminders` |
| Client comments, approves, asks for changes, or approves everything | The designer who created the presentation | `notifyDesigner`, called by `app/present/actions.ts` |
| Client writes a project message | The project's designers, or every studio admin if none found | `emailDesigners` in `lib/messages/server.ts` |
| Studio writes a project message | Every client invited to the project | `emailClients` in `lib/messages/server.ts` |
| Document sent for signature, or resent | The named recipient | `emailSigningRequest` in `lib/signatures/notify.ts` |
| Document signed or declined | The person who sent the request | `notifyStudioOfResponse` in `lib/signatures/notify.ts` |
| Stock check or purchase order sent | The supplier, with the purchase order PDF attached for orders | `sendRequest` in `app/(app)/projects/order-actions.ts` |
| Supplier replies by email | The person who created the request | `app/api/webhooks/resend-inbound/route.ts` |
| Card payment received | The person who raised the invoice | `notifyCardPayment` in `lib/payments/notify.ts`, called by the Stripe webhook |
| Support request submitted | The address in `SUPPORT_EMAIL`, with reply to set to the requester | `app/(app)/help/support/actions.ts` |

A one time presentation link is not emailed by the platform. `createShareLink` returns the link for the designer to send themselves.

## SMS Sent

Only one event sends a text: a presentation is ready, or its reminder. `notifyClients` sends the email first, then calls `sendSms` with the phone number stored on the client's `project_members` row.

- Only Australian mobiles are accepted. `normaliseMobile` converts the common typed forms to international form and skips anything else.
- Text is cut to 459 characters.
- If `MESSAGEMEDIA_API_KEY` and `MESSAGEMEDIA_API_SECRET` are not set, the text is skipped. The email has already gone.

## Local and Test Behaviour

| Setting | Effect |
|---|---|
| `EMAIL_CAPTURE_FILE` set, not production | Emails are appended to that file as JSON lines and not sent |
| `RESEND_API_KEY` missing, not production | The email is printed to the server log |
| `RESEND_API_KEY` missing, production | `sendEmail` throws |
| `SMS_CAPTURE_FILE` set, not production | Texts are appended to that file and not sent |

See [Email and SMS](email-and-sms.md) and [Environment Variables](../ENVIRONMENT.md).

## The Inbox Feed

`inboxFeed(ctx, { limit })` returns `{ items, unreadCount, seenAt }`. It returns an empty feed for anyone without `projects.manage`.

```mermaid
flowchart TD
  A[inboxFeed called] --> B{Has projects.manage}
  B -->|No| Z[Empty feed]
  B -->|Yes| C[Run one limited query per source in parallel]
  C --> D[Map rows to inbox items with a link]
  D --> E[Fold scheme rows into one item per batch]
  E --> F[Sort newest first]
  F --> G[Count items newer than inbox_seen_at]
  G --> H[Trim to the limit]
```

### Sources

| Kind | Source Table | Condition | Window | Extra Permission |
|---|---|---|---|---|
| `message` | `project_messages` | From a client, with no later studio message in the thread | 30 days | |
| `comment` | `presentation_comments` | From a client, with no later studio reply on the section | 30 days | |
| `decision` | `presentation_decisions` | Any approval or request for changes | 30 days | |
| `signature` | `signature_requests` | Status signed or declined | 30 days | |
| `supplier` | `email_messages` | Direction in, request not closed | 30 days | `projects.view_costs` |
| `supplier` | `supplier_request_lines` | Status back ordered or unavailable, request not closed | None | `projects.view_costs` |
| `render` | `renders` | Ready or failed, not a scheme preview | 14 days | |
| `scheme` | `room_schemes` | A finished batch with nothing chosen | 14 days | |
| `plan` | `floor_plans` | Uploaded plan in draft or failed | 30 days | |
| `document` | `documents` | Draft or failed | 30 days | |
| `invoice` | `invoices` | In Xero or part paid, due date before today in Brisbane | None | `projects.view_costs` |
| `bill` | `bills` | In Xero, waiting for approval | None | `studio.manage_accounting` |

Each item carries an id made of its kind and row id, a title, a detail line, the project name, a time, a link to the page where it is dealt with, and an optional problem flag.

### Grouping and Folding

- **Scheme batches.** Schemes are proposed three at a time. `schemeBatchItems` makes one item per batch, and none while the batch is still being made or once a scheme has been chosen.
- **Filters.** The Inbox page offers eight chips. Some share kinds: Decisions and Signatures, Plans and Documents, Invoices and Bills.
- **By day.** `groupByWhen` splits items into Today, This Week (the six days before today) and Earlier, using the calendar in `Australia/Brisbane`.
- **Repeats.** `foldRepeats` merges items with the same kind, title and project into one row with a count. The dashboard and bell use it.

### Unread Counts

| Count | How It Is Worked Out | Where It Shows |
|---|---|---|
| Inbox new items | Items with a time after `memberships.inbox_seen_at`. Null means everything is new | Bell badge, Inbox page header |
| Project message unread, studio side | `project_messages` from a client with `read_by_studio_at` null | Messages tab on the project |
| Project message unread, client side | `project_messages` from the studio with `read_by_client_at` null | Client's project switcher and home |

`setInboxSeen` writes `now()` from the database clock so it lines up with when items were saved. It is called only when the person presses Mark All as Seen, on the Inbox page or in the bell. Opening the inbox does not mark it.

The message read stamps are per side, not per person. The inbox seen stamp is per person.

### Cost of the Feed

The app layout calls `inboxFeed` with a limit of 1 on every signed in studio page to get the bell count. Because each source is asked for at least 50 rows to keep the count correct, that is twelve small indexed queries per page view, run in parallel. A failure is caught, logged and shown as zero.

## Scheduled Reminder

`/api/cron/presentation-reminders` runs daily (9 am Brisbane, set in `vercel.ts`) behind the `CRON_SECRET` bearer token. It finds published presentations older than three days with no decisions and no reminder sent, stamps `reminder_sent_at` first, then notifies the invited clients. Stamping first means a failure partway cannot cause a second reminder. The same route also deletes sign in records older than the retention period. See [Background Work](background-work.md).

## Not Present in Code

- No push notifications or browser notifications.
- No per person notification preferences or unsubscribe.
- No digest emails.

## Related

- [Email and SMS](email-and-sms.md)
- [Background Work](background-work.md)
- [Authorisation](authorisation.md)
- [Dashboard and Inbox](../features/dashboard-and-inbox.md)
- [Messages](../features/messages.md)
- [Presentations and Approvals](../features/presentations-and-approvals.md)
- [Data Model](../DATA-MODEL.md)

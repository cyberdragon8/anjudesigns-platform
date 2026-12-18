# Client Portal

The client portal is what a person with the `client` role sees after signing in: a home page for their project, their messages with the studio, their presentations, documents to sign, invoices to pay, and help written for them. Everything on it is built from what the studio has already shared.

## What It Does

- **Home** greets the client and shows the current project with a hero picture, a seven step timeline, what is waiting on them, presentations, pictures, messages, documents and invoices.
- **Timeline** maps the project stage to plain steps: Brief, Concept, Selection, Presentation, Approved, Ordering, Complete.
- **Waiting on You** gathers decisions still to make, documents to sign and invoices owing.
- **Presentations** open the same deck described in [Presentations and Approvals](presentations-and-approvals.md).
- **Documents to Sign** lists signing requests that are waiting or signed. See [E-Signature](e-signature.md).
- **Your Invoices** lists issued invoices with what has been paid, a Pay by Card button where available, and a link to pay online through Xero when one exists.
- **Messages** is one conversation per project with the studio. See [Messages](messages.md).
- **Help** shows only articles written for clients or for everyone.
- A hint offers adding the app to the home screen. The installed app opens at the portal.

## User Flow

```mermaid
flowchart TD
  A[Studio invites client to a project] --> B[Client signs in with an email code]
  B --> C[Home page]
  C --> D[Open a presentation]
  C --> E[Sign a document]
  C --> F[Pay an invoice]
  C --> G[Message the studio]
  C --> H[Read help]
  D --> I[Comment and approve]
  I --> C
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/portal` | Client home. `?project=` switches project | Client. Studio users are redirected to `/dashboard` |
| `/dashboard` | Renders the same client home for a client | Everyone signed in |
| `/messages` | The client's conversation, one thread per project | Client. Studio users are redirected to `/inbox?type=message` |
| `/present/view/[presentationId]` | A presentation | Client invited to the project |
| `/present/live` | Join a live presentation with a code | Client invited to the project |
| `/portal/signatures/[requestId]` | Read and sign a document | Client on the request's project |
| `/portal/paid` | Thank You page after a card payment | Signed in user |
| `/help`, `/help/[slug]`, `/help/support` | Help for clients and contact support | Everyone signed in |
| `/settings/security` | The client's own passkeys, devices and sign-in history | Everyone signed in |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/portal/page.tsx` | The portal page |
| `components/portal/client-home.tsx` | The home page layout |
| `lib/portal/home.ts` | `loadClientHome`, which gathers everything shown |
| `lib/portal/timeline.ts` | Stage to timeline mapping. Pure |
| `lib/portal/invoices.ts` | Which invoices a client sees and which are owing or overdue. Pure |
| `lib/messages/server.ts` | `clientProjects`, thread loading and unread counts |
| `app/(app)/portal/pay-actions.ts` | `startCardPayment` |
| `app/(app)/layout.tsx` | The short client menu |

## Data Touched

| Table | How It Is Used |
|---|---|
| `project_members` | Decides which projects the client sees |
| `projects` | Name, stage, target date |
| `presentations` and its sections, decisions | Published presentations only, with a tally of waiting, approved and declined |
| `renders`, `inspiration_items` | Pictures, served only through the presentation image route |
| `invoices` | Issued invoices only |
| `signature_requests` | Requests sent to this project that are waiting or signed |
| `project_messages` | The conversation and unread counts |
| `studio_branding` | The studio's logos |
| `memberships`, `users` | The designer's name shown under Your Studio |

## Permissions

A client holds two permissions in `lib/auth/permissions.ts`: `presentations.review` and `support.request`. Access is then narrowed by project membership.

| What | Rule |
|---|---|
| Which projects | Only those with a `project_members` row for the user, in the user's studio |
| Presentations | Published only, and only for those projects |
| Invoices | Only for those projects, and only issued ones |
| Signing | Only requests on those projects |
| Project pages under `/projects` | Never. Every project page requires `projects.manage`, which clients lack, so they are redirected to the dashboard |

## How It Works

### What Is Loaded

`loadClientHome` reads the client's projects, picks the requested one or the most recently updated, and loads in parallel: unread message counts, published presentations, invoices that are not draft or voided, the latest messages, and signing requests. For each presentation it calls `loadSections`, the same function that builds the deck, so nothing reaches the home page that the deck would not show.

Pictures are addressed through `/api/present/[presentationId]/image`, which checks access again and confirms the image belongs to that presentation.

### What Is Hidden

| Hidden From Clients | How |
|---|---|
| Trade cost, supplier names, discounts and margin | Never included in `loadSections` output or the client schedule |
| Draft presentations | Only `published` rows are read, and `getViewer` refuses drafts |
| Draft and voided invoices, and invoices still waiting as drafts in Xero | Filtered by `isIssued` |
| Other projects and other clients | Every query is scoped to the client's `project_members` rows |
| The studio's menu, command palette, Ask AI and inbox | The layout builds a separate short menu for the `client` role |
| Studio only help articles | `articlesFor` filters them out and the article page answers Not Found |

### Invoices

An invoice shows a Pay by Card button when card payments are on and `canPayByCard` is true. A Pay Now or pay online link is shown when Xero has given an online invoice address and the invoice is not paid. See [Card Payments](card-payments.md).

### Menu

Clients get four menu items: Home, Messages, Help and Security.

## Edge Cases and Limits

- A client with no project invitations sees an empty home and a note that messages open once they are invited.
- A client invited to several projects can switch between them. Unread counts are shown per project.
- The home page shows the latest 30 messages by default.
- An email already used by a team member or by another studio cannot be invited as a client.
- If a client is later added to the team, their membership role changes to the team role and their project invitations are kept. They then see the studio workspace instead of the portal.
- Removing a client from a project removes their access to it at once, because every read checks `project_members`.

## Related

- [Presentations and Approvals](presentations-and-approvals.md)
- [Live Presenting](live-presenting.md)
- [E-Signature](e-signature.md)
- [Card Payments](card-payments.md)
- [Messages](messages.md)
- [Help Centre](help-centre.md)
- [Authorisation](../architecture/authorisation.md)
- [Multi-Tenancy](../architecture/multi-tenancy.md)
- [Data Model](../DATA-MODEL.md)

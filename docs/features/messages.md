# Messages

Each project has one conversation between the studio and the clients invited to that project. The studio writes from the project's Messages tab. A client writes from the Messages page in their portal. Each side is emailed when the other writes.

## What It Does

- Keeps one thread per project.
- Shows the studio's side on the project page and the client's side in the portal.
- Counts unread messages per side and per project.
- Emails the other side on every new message.
- Puts unanswered client messages in the studio's inbox.

## User Flow

```mermaid
flowchart TD
  A[Client opens Messages in the portal] --> B[Client writes a message]
  B --> C[Designers are emailed]
  B --> D[Item appears in the studio inbox]
  C --> E[Designer opens the project Messages tab]
  D --> E
  E --> F[Client messages marked read by studio]
  E --> G[Designer replies]
  G --> H[Invited clients are emailed]
  H --> I[Client opens the thread]
  I --> J[Studio messages marked read by client]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/messages` | The project's thread, studio side | Studio admin, designer |
| `/messages` | The client's threads, one per project they are invited to. `?project=` picks one | Client |
| `/messages` | Redirects to `/inbox?type=message` | Studio admin, designer |
| `/projects/[projectId]` | Overview shows the five most recent messages | Studio admin, designer |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/messages/page.tsx` | Client messages page |
| `app/(app)/projects/[projectId]/messages/page.tsx` | Studio thread page |
| `app/(app)/messages/actions.ts` | `sendMessage` and `markMessagesRead` |
| `components/messages/message-thread.tsx` | The thread and the compose box. Marks the thread read when shown |
| `components/messages/project-messages-panel.tsx` | Studio panel that loads the thread |
| `lib/messages/server.ts` | `threadSide`, `loadThread`, `unreadCounts`, `markThreadRead`, `insertMessage`, `projectDesigners`, `emailDesigners`, `emailClients`, `clientProjects` |
| `lib/messages/unread.ts` | Pure unread rules, shared with tests |
| `lib/validation/messages.ts` | `messageSchema` |

## Data Touched

| Table | How It Is Used |
|---|---|
| `project_messages` | One row per message: author id and name, `from_studio`, body, `read_by_client_at`, `read_by_studio_at` |
| `project_members` | Decides which projects a client may write on, and who is emailed when the studio writes |
| `projects`, `presentations`, `memberships`, `users` | Used to find the designers to email |
| `rate_limits` | Counter for the per person send limit |
| `audit_log` | `message.client_sent`, `message.studio_sent` |

## Permissions

`sendMessage` and `markMessagesRead` do not use a fixed permission. They call `threadSide`, which decides which side of the thread the person is on:

| Person | Rule | Side |
|---|---|---|
| Client | Must have a `project_members` row for this project in their studio | `client` |
| Studio admin or designer | Must hold `projects.manage` and the project must belong to their studio | `studio` |
| Anyone else | No access | None |

A person with no side gets "This conversation is not available to you" and nothing is written.

## How It Works

### Sending

```mermaid
sequenceDiagram
  actor Sender
  participant Action as sendMessage
  participant DB as Postgres
  participant Mail as Email provider

  Sender->>Action: Project id and message body
  Action->>Action: Validate with messageSchema
  Action->>DB: Read session and work out the side
  Action->>DB: Check rate limit counter
  Action->>DB: Insert message, already read by the sender's side
  Action->>DB: Write audit entry
  alt Sender is a client
    Action->>Mail: Email the project's designers
  else Sender is the studio
    Action->>Mail: Email every invited client
  end
  Action-->>Sender: ok
```

The author's name is stored on the message, so the thread still reads well if the person later leaves.

### Unread Rules

A message is unread for one side when the other side wrote it and this side has not opened the thread since. A message is inserted as already read by its own side. `markThreadRead` stamps every message from the other side in that project. The thread component calls it as soon as a thread with unread messages is shown.

Unread counts appear on the Messages tab of the project workspace and in the client's project switcher.

### Who Is Emailed

- When a client writes: `projectDesigners` finds whoever created the project or any of its presentations, if they are still a studio admin or designer. If none can be found, every studio admin is emailed, so a client message never goes unseen.
- When the studio writes: every person in `project_members` for the project is emailed, with a link to `/messages?project=...` and a reminder that sign in is by emailed code.

A failed email is logged and never undoes the message. Messages are not sent by SMS.

### Inbox

A client message shows in the studio inbox until someone in the studio writes a later message in the same thread, or 30 days pass. See [Dashboard and Inbox](dashboard-and-inbox.md).

## Edge Cases and Limits

- A message is 1 to 4,000 characters.
- Each person may send 20 messages in 10 minutes. `RATE_LIMITS=off` turns this off outside production.
- A thread page loads the latest 200 messages.
- Reading is tracked per side, not per person. When one designer opens the thread, it is read for the whole studio. The same applies to several clients on one project.
- There are no attachments, edits or deletes in the code.
- A client with no invited projects sees an empty state on `/messages`.
- A signed out sender is told to sign in again and the message is not saved.

## Related

- [Client Portal](client-portal.md)
- [Dashboard and Inbox](dashboard-and-inbox.md)
- [Presentations and Approvals](presentations-and-approvals.md)
- [Notifications and Inbox](../architecture/notifications-and-inbox.md)
- [Email and SMS](../architecture/email-and-sms.md)
- [Authorisation](../architecture/authorisation.md)

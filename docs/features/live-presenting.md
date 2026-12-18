# Live Presenting

Live presenting lets a designer run a published presentation in the room while clients follow on their own phones. The designer's screen position is stored in the database, and each follower's browser asks for it about once a second.

## What It Does

- The designer presses Present Live in the builder. The deck opens in presenter mode with a six digit join code and a QR code.
- A client joins by typing the code at `/present/live` or scanning the QR code, which opens the same page with the code filled in.
- Followers see the screen the presenter is on. When the presenter moves, followers move on their next poll.
- Followers can still approve or ask for changes. The presenter sees a toast naming who decided and what.
- The presenter sees how many people are following.
- Ending the session, or leaving it for 12 hours, stops it. Followers are offered the presentation to look through at their own pace.

The join code only finds the session. It grants no access. A follower must already be allowed to see the presentation.

## User Flow

```mermaid
flowchart TD
  A[Designer presses Present Live] --> B[Session created with join code]
  B --> C[Presenter deck shows code and QR]
  C --> D[Client enters code]
  D --> E{Allowed to view this presentation}
  E -->|No| F[Asked to sign in or open their link]
  E -->|Yes| G[Follower deck opens]
  G --> H[Follower polls for the screen]
  C --> I[Presenter changes screen]
  I --> H
  H --> J[Follower decides on an item]
  J --> K[Presenter sees a toast]
  C --> L[Presenter ends session]
  L --> M[Followers see session ended]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/presentations/[presentationId]` | Builder with the Present Live button | Studio with `projects.manage` |
| `/present/live` | Enter a join code | Anyone. Access is checked on join |
| `/present/live/[sessionId]` | The live deck, as presenter or follower | Studio as presenter. Invited client or link session as follower |
| `/api/present/live/[sessionId]` | Poll endpoint returning the live state | Same as the live deck |

## Code Entry Points

| File | Role |
|---|---|
| `app/present/live/actions.ts` | `startLiveSession`, `setLiveScreen`, `endLiveSession`, `joinLiveSession` |
| `lib/presentations/live-server.ts` | Database side: start, find by code, heartbeat, follower count, live state, set screen, end |
| `lib/presentations/live.ts` | Pure logic: join codes, liveness, poll delay, ETag, toast text. Unit tested in `tests/present-live.test.ts` |
| `app/api/present/live/[sessionId]/route.ts` | The poll route |
| `app/present/live/[sessionId]/page.tsx` | Renders the deck with presenter or follower props, and builds the QR code |
| `components/presentations/live.tsx` | Client side polling and presenter controls |
| `lib/presentations/access.ts` | `getViewer`, reused for every access check |

## Data Touched

| Table | How It Is Used |
|---|---|
| `presentation_live_sessions` | One row per session: `code`, `screen`, `started_at`, `ended_at`. A partial unique index keeps `code` unique among sessions that have not ended |
| `presentation_live_viewers` | One row per follower per session, keyed by `viewer_key`, with `last_seen_at` kept fresh by polling |
| `presentation_sections` | Counted to cap the screen number |
| `presentation_decisions` | Read to tell the presenter about the latest decision |
| `rate_limits` | Join attempts per network address |

## Permissions

| Action | Rule |
|---|---|
| Start a session | `getViewer` must return a `studio` viewer, and the presentation must be published |
| Change screen or end | `studio` viewer on that session's presentation |
| Join and follow | `getViewer` must return any viewer for the session's presentation, in the same studio as the session |
| Decide while following | Same rules as the ordinary deck. The studio cannot decide |

## How It Works

### Starting

`startSession` first closes any session older than 12 hours that nobody ended, which also frees its code. It then ends any earlier live session for the same presentation. It inserts a new row with a random six digit code. If the code collides with another live session the database refuses the insert, and it tries again, up to ten times.

### Joining

`joinLiveSession` normalises what was typed, so "482 913" and "482-913" both work. Joining is limited to 30 attempts per network address per 10 minutes. The code is looked up among live sessions only. Then `getViewer` decides whether this visitor may see the presentation. A visitor with no access gets a "no access" answer and is told to sign in or open their private link first.

### Polling

```mermaid
sequenceDiagram
  participant P as Presenter Browser
  participant F as Follower Browser
  participant App as Studio Anju
  participant DB as Postgres

  P->>App: setLiveScreen with the new screen number
  App->>DB: Update screen on the live session
  loop About once a second
    F->>App: GET live state with If-None-Match
    App->>DB: loadLive and getViewer
    App->>DB: Heartbeat upsert at most every 5 seconds
    App->>DB: Read screen and latest decision time
    alt State unchanged
      App-->>F: 304 with no body
    else State changed
      App-->>F: 200 with screen number
    end
  end
  P->>App: GET live state
  App-->>P: Follower count and latest decision
```

- The response carries a weak ETag built from the screen, end time, latest decision time and follower count. An unchanged state costs a 304.
- Responses are `private, no-store`. Each answer depends on who is asking.
- A follower polls every second while the page is visible, every 2.5 seconds while hidden, and backs off up to 15 seconds after failures.
- A follower counts as following while their last poll was within 15 seconds. The studio is never counted.
- The follower key is the user id for a signed in client and the link id for a one time link visitor, so one person counts once.
- Only the presenter's response includes the follower count and the description of the latest decision.

### Ending

`endSession` stamps `ended_at`. The state then reports the end time, polling stops, and the page shows a message with a link to the ordinary deck for followers or back to the builder for the presenter. A session past 12 hours is treated as ended even without the stamp.

## Edge Cases and Limits

- Only one live session per presentation. Starting a new one ends the old one.
- The screen number is capped at the number of sections plus one: the opening screen, each section, then the summary.
- Codes can be reused once a session ends, because uniqueness is enforced among live sessions only.
- This is polling, not a push connection. A follower can be up to about a second behind.
- A draft presentation cannot be presented live, because followers see exactly what a client would.
- If a link visitor's session expires or their link is revoked mid session, their next poll gets a 404.

## Related

- [Presentations and Approvals](presentations-and-approvals.md)
- [Client Portal](client-portal.md)
- [Rendering and Caching](../architecture/rendering-and-caching.md)
- [Data Model](../DATA-MODEL.md)
- [Routes](../reference/routes.md)

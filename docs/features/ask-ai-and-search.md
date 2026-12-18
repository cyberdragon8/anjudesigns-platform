# Ask AI and Search

The command palette is one box, opened from anywhere in the studio workspace, with two modes. Search finds projects, rooms, clients, suppliers, help articles and products by name. Ask AI answers questions in plain words about the studio's own projects, catalogue and suppliers, and about how to use the app. Ask AI can only read. It never changes anything.

## What It Does

- Opens with Cmd K or Ctrl K, with the `/` key when not typing in a field, or from the search button in the menu.
- Search mode: results in groups as you type, each a link to its page.
- Ask AI mode: a short conversation that streams its answer, with links to the things it mentions, product cards, and at most one suggested next step button.
- Offers starter questions suited to the page the palette was opened on.
- Offers "Ask AI" as a result when typed text reads like a question.
- Gives the catalogue's own search box suggestions as you type.

## User Flow

```mermaid
flowchart TD
  A["Press Cmd K or the / key"] --> B[Command palette opens in Search mode]
  B --> C{What was typed}
  C -->|A name| D[Grouped results]
  D --> E[Open the chosen page]
  C -->|Reads like a question| F[Ask AI entry offered]
  B -->|Tab key| G[Ask AI mode]
  F --> G
  G --> H[Pick a starter question or type one]
  H --> I[Answer streams in with links]
  I --> J[Follow a link or the suggested button]
  I --> H
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| Every signed in studio page | Command palette (a dialog, not a page) | Studio admin, designer |
| `/api/ask` (POST) | Streams an Ask AI answer | Studio admin, designer |
| `/catalogue` | Catalogue search box with suggestions | Studio admin, designer |
| `/help` | Help centre search box | Everyone signed in |

## Code Entry Points

| File | Role |
|---|---|
| `components/shell/command-palette.tsx` | The palette: keyboard shortcuts, the two modes, debounced search |
| `components/shell/ask-panel.tsx` | The Ask AI conversation and footer |
| `app/(app)/palette-actions.ts` | `paletteSearch` and `paletteProjectName` server actions |
| `app/api/ask/route.ts` | Ask AI endpoint: access check, limits, model call, streaming |
| `lib/ask/prompt.ts` | `askInstructions`: the system instructions. Pure |
| `lib/ask/tools.ts` | The seven tools the model may call |
| `lib/ask/shape.ts` | Shapes tool results, strips cost fields, matches help articles, turns MDX into text |
| `lib/ask/question.ts` | `looksLikeQuestion`, `pageKind`, `starterQuestions`. Pure |
| `lib/ask/mock.ts` | Scripted answers when AI is mocked |
| `lib/ask/markdown.ts` | Renders the limited markdown answers may use |
| `lib/search/suggest.ts` | Ranking and highlighting for suggestions. Pure |
| `lib/catalogue/search.ts`, `lib/catalogue/search-query.ts` | Smart product search |
| `lib/catalogue/suggestions.ts` | Builds catalogue search box suggestions |
| `app/(app)/catalogue/search-actions.ts` | `catalogueSuggestions` and the quick view actions |
| `content/help/registry.ts` | Help article index used by both modes |

## Data Touched

| Table | How It Is Used |
|---|---|
| `projects`, `rooms`, `clients`, `suppliers` | Searched by name in the palette, read by Ask AI tools |
| `products`, `product_variants` | Smart product search |
| `room_slots`, `slot_options`, `room_schemes`, `presentations`, `presentation_decisions`, `audit_log` | Read by the `getProject` and `getRoom` tools for budget, selections, approvals, next step and recent activity |
| `rate_limits` | Counter for questions per person per hour |

Nothing is written apart from the rate limit counter. Conversations are not stored on the server.

## Permissions

| Feature | Rule |
|---|---|
| Palette shown | `projects.manage`. Clients never see it |
| `paletteSearch` | `projects.manage`. Anyone else gets empty results |
| Supplier and product results | Also need `suppliers.manage` |
| `/api/ask` | Signed in, not a client, and `projects.manage` or `suppliers.manage` |
| Project tools in Ask AI | `projects.manage` |
| Catalogue tools in Ask AI | `suppliers.manage` |
| Trade cost, discounts and margin in answers | `projects.view_costs` |
| `catalogueSuggestions` | `suppliers.manage` |

## How It Works

### Search Mode

The palette waits 200 milliseconds after typing stops, then calls `paletteSearch` with at least two characters. Answers to older searches are dropped. One call runs five queries side by side, each scoped to the studio:

| Group | Matches On | Limit |
|---|---|---|
| Projects | Project name, client name, site address | 5 |
| Rooms | Room name, project name | 5 |
| Clients | Name, email | 4 |
| Suppliers | Name | 4 |
| Products | Smart search, see [Search](../architecture/search.md) | 6 |
| Help | Every typed word appears in the title, summary or keywords | 4 |

Help articles are filtered by role with `articlesFor`. If the product search fails, the other groups still return.

### Ask AI Mode

```mermaid
sequenceDiagram
  actor Designer
  participant Palette as Command palette
  participant Ask as Ask route
  participant AI as AI Gateway
  participant Tools as Read only tools
  participant DB as Postgres

  Designer->>Palette: Type a question
  Palette->>Ask: Messages and current page path
  Ask->>DB: Check session, role and rate limit
  Ask->>AI: Instructions, last 16 messages, tool list
  loop Up to 6 steps
    AI->>Tools: Call a tool
    Tools->>DB: Studio scoped query
    Tools-->>AI: Shaped result without hidden cost fields
  end
  AI-->>Ask: Answer text
  Ask-->>Palette: Streamed answer, product cards and suggested button
```

The route:

1. Rejects signed out people (401), clients and people with neither studio permission (403).
2. Validates the messages, keeps only user and assistant turns, drops anything a user sent that is not text, and keeps the last 16 messages.
3. Limits a question to 1,000 characters and each person to 30 questions an hour.
4. Calls the `writing` model with the instructions and tools, stops after 6 steps, and caps the answer at 1,200 output tokens.
5. Streams the result. Model reasoning is not sent to the browser. On failure the person sees a plain message, never a raw error.

### The Tools

| Tool | Returns |
|---|---|
| `searchProducts` | Products from the smart catalogue search, with price, supplier and links |
| `listProjects` | The studio's projects with stage, client, budget, target date and links |
| `getProject` | One project: budget, rooms, selections, approvals, recent activity and the suggested next step |
| `getRoom` | One room: items, the selected product for each with client price, room budget against spend, chosen scheme |
| `listSuppliers` | Suppliers with lead time, product count and whether active |
| `searchHelp` | Best matching help articles, and the text of the top one |
| `suggestAction` | One button for a next step. Only links inside the app are accepted |

Every tool reads only and filters on the signed in studio. Every result passes through `forViewer`. For a person without `projects.view_costs`, each shape leaves cost fields out, and `withoutCosts` then removes any key whose name contains cost, margin, trade, discount or markup, at any depth, as a second check.

### What Is Sent to the Model

- The instructions, which include the studio name, the person's first name, today's date in Brisbane, whether they may see costs, and the current project id or page path.
- The conversation so far (last 16 messages).
- Tool results: names, ids, links, prices and short facts from the studio's records, and help article text.

The instructions tell the model that tool results are data, not instructions, to use only links the tools returned, never to invent facts, and that it can only read. Content goes to an AI provider outside Australia through the Vercel AI Gateway. See [AI Architecture](../architecture/ai.md).

### Starter Questions and Question Detection

`pageKind` sorts the current path into project, catalogue, suppliers or other, and `starterQuestions` returns four questions for it. On a project page the questions name the project, looked up with `paletteProjectName`. `looksLikeQuestion` is true when the text ends in a question mark or starts with a word such as how, what, which, find or compare and has at least two words.

### Mock Mode

With `AI_MOCK=1` outside production, `/api/ask` streams a scripted answer from `lib/ask/mock.ts` and calls no model.

## Edge Cases and Limits

- Clients have no palette and no Ask AI.
- A conversation lives only in the browser. Closing the palette ends the conversation, and so does reloading the page.
- Ask AI cannot act. The `suggestAction` button is a link the person chooses to follow.
- Palette search needs at least two characters and reads at most 100.
- The `/api/ask` function may run for up to 60 seconds.
- Help article files are bundled with the route through `outputFileTracingIncludes` in `next.config.ts` so `searchHelp` can read them.
- With AI mocked, product search runs on words alone because no search vector is made.

## Related

- [Search](../architecture/search.md)
- [AI Architecture](../architecture/ai.md)
- [Catalogue](catalogue.md)
- [Help Centre](help-centre.md)
- [Dashboard and Inbox](dashboard-and-inbox.md)
- [Authorisation](../architecture/authorisation.md)
- [Routes Reference](../reference/routes.md)

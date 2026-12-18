# Help Centre

Help for the people using Studio Anju is built into the app. Articles are MDX files in the repository, every screen maps to an article, every tooltip links to one, and a unit test fails if any of those links is missing. A support form sits beside the articles.

## What It Does

- **Help Centre** at `/help` lists and searches articles. Studio users also see a "How a Project Flows" diagram linking each step to its guide.
- **Articles** are written in MDX (Markdown with components) and can use a small kit of diagram components: steps, flows, callouts, comparisons, key facts, screen maps and screen mockups.
- **Per screen help.** Each page header has a help link that opens the article mapped to that route.
- **Tooltips.** A question mark beside a field shows a short tip and links to an article.
- **Audiences.** Each article is for the studio, for clients, or for everyone. Clients only see articles written for them or for everyone.
- **Contact Support** saves a request and emails it to the support inbox when one is configured.
- **Ask AI** can search help articles and quote their steps. See [Ask AI and Search](ask-ai-and-search.md).

## User Flow

```mermaid
flowchart TD
  A[Person needs help] --> B{Where are they}
  B -->|On a screen| C[Help link in the page header]
  B -->|Beside a field| D[Tooltip with a link]
  B -->|Help Centre| E[Search or browse]
  C --> F[Article]
  D --> F
  E --> F
  F --> G{Still stuck}
  G -->|Yes| H[Contact Support form]
  H --> I[Request saved and emailed]
  G -->|No| J[Back to work]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/help` | Help Centre index and search | Everyone signed in. The list is filtered by role |
| `/help/[slug]` | One article | Everyone signed in. A studio only article answers Not Found for a client |
| `/help/support` | Contact Support form | Everyone signed in, needs `support.request` |

## Code Entry Points

| File | Role |
|---|---|
| `content/help/*.mdx` | The articles. 44 at the time of writing |
| `content/help/registry.ts` | `helpArticles` (slug, title, summary, category, audience, keywords), `routeHelp` (route to article), `getArticle`, `articlesFor` |
| `lib/help/tips.ts` | Tooltip text, each with the slug of its article |
| `components/help-tip.tsx` | The tooltip component |
| `components/help/` | The diagram kit used inside articles |
| `mdx-components.tsx` | Makes the diagram kit available in every article without an import |
| `components/shell/page-header.tsx` | `HelpLink`, which resolves a route to its article |
| `app/(app)/help/` | The index, the article page, search and the support form |
| `app/(app)/help/support/actions.ts` | `submitSupportRequest` |
| `lib/validation/support.ts` | Support form schema and topics |
| `tests/help.test.ts`, `tests/help-content.test.ts` | The coverage and content checks |
| `next.config.ts` | Enables MDX with GitHub flavoured Markdown, and includes the MDX files in the Ask AI route's bundle |

## Data Touched

| Table | How It Is Used |
|---|---|
| `support_requests` | One row per request: who, email, topic, subject, message, the page they came from, status |
| `audit_log` | `support.requested` |
| `rate_limits` | Support requests per person |

Articles and tips are files, not database rows.

## Permissions

| Action | Rule |
|---|---|
| Read the Help Centre | Any signed in person, through `requireContext` |
| Read an article | Any signed in person, except that a client cannot open an article whose audience is `studio` |
| Send a support request | `support.request`, which every role holds |

## How It Works

### The Registry

`helpArticles` is the list the index and search use. `routeHelp` maps each page route, written with its dynamic segments such as `/projects/[projectId]/orders`, to an article slug. `articlesFor(role)` returns everything for studio roles and leaves out `studio` articles for clients.

The article page loads the MDX file by slug with a dynamic import and renders it inside the help layout.

### Client Visible Articles

Articles with audience `client` or `everyone` at the time of writing:

| Slug | Audience |
|---|---|
| `signing-in` | Everyone |
| `passkeys` | Everyone |
| `client-home` | Client |
| `viewing-a-presentation` | Client |
| `contacting-support` | Everyone |
| `signatures` | Everyone |
| `card-payments` | Everyone |

The registry in `content/help/registry.ts` is the source of truth for this list.

### The Coverage Tests

`tests/help.test.ts` runs with `pnpm test` and in CI. It checks three things:

1. Every registered article has an MDX file.
2. Every tooltip in `lib/help/tips.ts` links to a real article.
3. Every `page.tsx` under `app/`, except the root page and anything under `api`, has an entry in `routeHelp` that points at a real article.

So adding a screen without help fails the build checks. `tests/help-content.test.ts` adds content rules: articles may only use components the diagram kit provides, only icons the kit knows, and no em or en dashes.

```mermaid
flowchart LR
  P[New page under app] --> T{Route in routeHelp}
  T -->|No| X[pnpm test fails]
  T -->|Yes| A{Article registered with an MDX file}
  A -->|No| X
  A -->|Yes| OK[Checks pass]
```

### Support Requests

`submitSupportRequest` validates the form (topic, subject of 5 to 120 characters, message of 20 to 5,000), applies a limit of five requests per person per hour, and saves the request first. It then emails the address in `SUPPORT_EMAIL` if one is set, with the person's email as the reply address. A mail problem never loses the request because it is already saved. The person is shown a short reference taken from the request id.

Topics are: a question about how something works, something is not working, sign in or account access, and a suggestion.

## Edge Cases and Limits

- Without `SUPPORT_EMAIL`, requests are saved but nobody is emailed. No screen in the app lists saved support requests. Not confirmed in code: any tool for reading them other than the database.
- The help index passes the route `/help-index` to its header, which has no entry in `routeHelp`, so `HelpLink` shows no help link on the Help Centre itself. Any route without an entry behaves the same way.
- Public pages (`/privacy`, `/terms`, `/sign-in`, `/present/...`, `/sign/[token]`) are also covered by the route test and mapped to an article, even where no signed in header shows the link.
- Articles are part of the build. Changing one needs a deployment.
- Help article text is read by Ask AI as plain text, so articles should make sense without their diagrams.

## Adding an Article

1. Create `content/help/your-slug.mdx`.
2. Add an entry to `helpArticles` in `content/help/registry.ts` with its audience.
3. Map any routes it explains in `routeHelp`.
4. Point any new tooltips at it in `lib/help/tips.ts`.
5. Run `pnpm test`.

## Related

- [Ask AI and Search](ask-ai-and-search.md)
- [Client Portal](client-portal.md)
- [Team, Branding and Security](team-branding-and-security.md)
- [Email and SMS](../architecture/email-and-sms.md)
- [Environment Variables](../ENVIRONMENT.md)
- [Routes](../reference/routes.md)

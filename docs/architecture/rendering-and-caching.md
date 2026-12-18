# Rendering and Caching

How pages are rendered and what is cached. The short answer: almost nothing is cached. Nearly every screen depends on who is signed in, so it is rendered on the server for each request.

This is Next.js 16, which differs from earlier versions. Check the guides shipped in `node_modules/next/dist/docs/` before assuming how something works.

## Settings in Use

From `next.config.ts`:

| Setting | Value | Effect |
|---|---|---|
| `cacheComponents` | `true` | Turns on Cache Components. Data is uncached by default, and caching is opted into with the `"use cache"` directive. Next.js also checks that routes can show something instantly on navigation |
| `partialPrefetching` | `true` | Links prefetch the part of a page that can be shown ahead of its data |
| `serverExternalPackages` | `@react-pdf/renderer`, `mammoth`, `undici` | These run as plain Node packages on the server instead of being bundled |
| `outputFileTracingIncludes` | Help articles for `/api/ask` | Ask AI reads help articles as text, so the files ship with that function |
| `turbopack.rules` | Tailwind loader for CSS | Tailwind v4 through Turbopack |

The config is wrapped with `withMDX` for help articles and `withWorkflow` for background jobs.

## The Model

```mermaid
flowchart TD
  A["A route"] --> Q{"Does it read the session or request data"}
  Q -- "Yes, at the top of the page" --> I["Export instant = false<br/>The page renders per request and may block"]
  Q -- "Yes, inside a Suspense boundary" --> S["Static shell first<br/>dynamic part streams in"]
  Q -- No --> P["Prerendered at build time"]
```

### Signed In Pages Export `instant = false`

With Cache Components on, Next.js validates that a navigation can show something at once. A page that reads the session at its top level has nothing to show until the session is known, so validation fails in development with an uncached data error.

Every signed in page therefore exports:

```ts
export const instant = false;
```

This opts that route segment out of the instant navigation check and lets it render on the server per request. 61 files in `app/` export it, including the project layout at `app/(app)/projects/[projectId]/layout.tsx`.

### The Shell Streams Behind Suspense

`app/(app)/layout.tsx` wraps the signed in shell in a `Suspense` boundary. The shell reads the session and cookies, builds the menu for the role and counts unread inbox items. Until that resolves, the fallback shows the studio name.

Pages outside the workspace that depend on request data do the same thing. `/present/[token]`, `/present/view/[presentationId]`, `/present/live`, `/present/live/[sessionId]` and `/sign/[token]` each put their dynamic part inside `Suspense`.

Loading skeletons are in `app/(app)/loading.tsx` and `app/(app)/projects/[projectId]/loading.tsx`.

### Static Pages

`/`, `/sign-in`, `/privacy` and `/terms` read no session and no request data at the top level, so they can be prerendered.

## What Is Cached

| Thing | How | Where |
|---|---|---|
| The year in the footer | `"use cache"` with `cacheLife("days")` | `components/shell/app-footer.tsx` |
| Studio logos served publicly | `Cache-Control: public, max-age=31536000, immutable` | `app/api/branding/[studioId]/[which]/route.ts` |
| Per request lookups | React `cache()` so the layout and the page share one read | `getContext` in `lib/auth/session.ts`, `findProject` in `lib/projects/load.ts`, `projectSchedule` and `loadWorkspaceSummary` in `lib/projects/workspace.ts` |

That is the whole list of deliberate caching found in the code. The footer year is the only use of `"use cache"`. There are no cache tags, and no calls to `revalidatePath`, `revalidateTag` or `updateTag`.

React `cache()` is not a cross request cache. It only removes duplicate reads within one request.

## Refreshing After a Change

Because pages are rendered per request, there is nothing to invalidate after a write. A client component calls a server action, and on success calls `router.refresh()` to fetch the page again with fresh data. This pattern appears throughout `components/`.

Screens that show background work poll instead. Examples are a document being read, a plan being redrawn, a render being generated and schemes being proposed. Each record carries a status column that the screen asks for until it settles. See [Background Work](background-work.md).

## Client Components and Hidden Pages

Next.js keeps the previous page mounted but hidden while navigating. Two rules follow, and both are easy to get wrong:

| Rule | Why |
|---|---|
| Element ids come from `useId()` | A fixed id can exist twice, once in the hidden page. A label would then point at the hidden copy. `components/form/field.tsx` does this for every form field |
| Browser tests filter to visible elements | `page.getByRole("button", { name }).filter({ visible: true })`. Otherwise a locator can match the hidden page |

## Runtime and Region

All routes run on the Node.js runtime. No route sets `runtime` to edge. Functions run in `syd1`, set in `vercel.ts`, next to the database. Two routes raise their time limit with `maxDuration`: `/api/ask` to 60 seconds and `/api/cron/pinterest-sync` to 300 seconds.

## Related

- [Request Flow](request-flow.md)
- [Background Work](background-work.md)
- [Development Guide](../DEVELOPMENT.md)

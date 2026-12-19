<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Keep Learn, Help and What's New Up to Date

Any change people can see (a new screen, a moved button, a renamed label, a new step in a flow) must, in the same pull request:

1. Update its Learn lesson step in `content/learn/modules.ts`: point `target` at the right `data-guide` anchor, keep the caption at 15 words or fewer at a Year 8 reading level, bump the step's `version` and set `changed` to today. A new signed in page needs a step, or a line with a reason in `content/learn/coverage.ts`.
2. Keep or add the `data-guide="<area>.<thing>"` attribute on the element the step points at. Never remove one a step uses.
3. Update its help article in `content/help/` and the What's New page (`content/help/whats-new.mdx`), where `<LessonUpdates date="YYYY-MM-DD" />` lists the changed steps for that day.
4. Run `pnpm learn:capture` (only the demo studio is ever captured; `--only <module or step>` for one) and commit the new pictures and `content/learn/manifest.json`.
5. Run `pnpm learn:check`. It fails on a missing anchor, an uncovered page, a missing help article, a caption over 15 words, text above a Year 8 level, or an em or en dash.

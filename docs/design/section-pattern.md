# The Section Pattern

Finance was the first page built this way, and Reports, Leads and Settings follow it. Use it for any page that
answers "how are we doing" or holds several views of one area. The shared pieces live in `components/section` and
the pure address helpers in `lib/section/tabs.ts` (unit tested in `tests/section-tabs.test.ts`).

## Order of a Section Page

1. **Header.** `PageHeader` with the title and a one line intro, no more. Actions on the right: one or two quiet
   ones (`PrintAction`, `QuietHeaderLink`, or a class of `quietHeaderButton`), then `SettingsIconLink` when the
   section has settings, then Help for This Page, which `PageHeader` adds by itself. A single primary button (New
   Lead) is fine when creating is the main job. Never three outlined buttons.
2. **Period** (only when figures depend on dates). `PeriodPicker` sits on one line under the header
   (`className="-mt-6 mb-5"`): This Month, This Quarter, This Financial Year, Last Financial Year, Custom with
   inline dates that apply by themselves. The one line summary goes in `summary`, the fuller explanation in `tip`
   (behind an info icon), and a quiet related link such as Hide the Comparison in `after`.
3. **Tabs.** `SectionTabs` with an icon for each tab, the current one underlined, a horizontal scroll with faded
   edges on phones, sticky under the top bar. Every tab is a real link with its own address (`?tab=`); the first
   tab is the default and has no `?tab=`. Build addresses with `tabHref` and read them with `resolveTab`, keeping
   the period and dropping anything that belongs to one tab only (a sort, a filter). Map old addresses: an old page
   becomes a redirect to its tab (see `app/(app)/reports/[slug]/page.tsx` and `legacyReportHref`), and old query
   values go in the `legacy` map. For a long list of pages (Settings), give tabs a `group` and let `SectionTabs`
   find the current one from the path.
4. **Overview tab.** `HeadlineFigures`: four large serif figures, a short label, one quiet line, and the change as
   quiet text with an arrow (`Change` from `lib/finance/format`). Optionally `SecondaryFigures` underneath. Then a
   chart in a `Panel` beside a column of `TopList` cards: the top three of something, a `SeeAllLink` to the tab
   with the rest, and a one line empty state.
5. **Other tabs.** One `Panel` per job. Its description is one line; anything longer goes in `Explain` ("How This
   Is Worked Out"). A two way choice inside a tab is a small segmented switch, also kept in the address
   (`?view=`), like Money In and Money Out on Finance.

## Rules

- Title Case for headings, labels, tabs and buttons. Australian spelling. No em or en dashes in visible text.
- Colour is text plus an icon: green (`text-[var(--success)]`) for good, clay (`text-clay`) for needs attention,
  `text-destructive` only for money going backwards. No coloured status dots, and no pill repeated on every row.
- Figures use `tabular-nums lining-nums` in the body face. Never a monospace face.
- Empty states are one calm line (`EmptyNote`), with the next step as a link where it helps.
- Check light and dark, 1440 and 390 wide, before calling it done.

## Settings Pages

Every settings page, and the personal pages (My Security, Notifications, Web Clipper), uses the same frame from
`components/settings`:

- `SettingsPage` sets the width. `SettingsHeader` puts the title and its actions on one line (quiet links with
  `settingsHeaderLink`, then Help as a 40px icon button) and one line of intro under it.
- `SettingsGrid` lays out the body with 24px gaps. With `aside`, two independent columns: status and connection
  cards on the left, the form on the right, so card tops line up and nothing is stretched. Without it, one column.
- `SettingsCard` has a small heading, its `status` on the right of the same row (`StatusLabel`: green Ready,
  clay Not Set Up, muted Waiting or Using Defaults), one `line`, and `explain` for a "How This Works" disclosure.
- Field sizing and layout come from the shared form components (`components/form`). Pages do not size fields
  themselves. A form ends with a compact `SaveBar` at the card's foot (give the form `cardForm`), and an on or off
  setting is a `SwitchRow`.
- The Settings tab bar has no group labels. Its first tab sits flush with the content's left edge.

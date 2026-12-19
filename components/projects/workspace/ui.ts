/**
 * Shared looks for the pages of a project, so every page lines up the same way. Use these with the Panel parts in
 * components/ui/panel, which are tightened inside the project workspace by "Project workspace" in globals.css.
 * A state is shown with <Pill>, which is quiet coloured words here, never a badge.
 */

/** A form that opens in place: a quiet box, small gaps, never wider than it needs to be. */
export const formBox = "grid max-w-3xl gap-3 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.07]";
/** A row of short fields side by side on wide screens. */
export const formRow = "grid gap-x-3 gap-y-3 sm:grid-cols-2";
/** The submit button and Cancel, in line with the fields. */
export const formActions = "flex flex-wrap items-center gap-2";
/** A label above a field that is not built with the shared form fields. */
export const fieldLabel = "mb-1 block text-[13px] font-medium";
/** A text field, select or date field that is not built with the shared form fields. */
export const fieldInput = "h-10 w-full rounded-xl border border-input bg-card px-3 text-sm pointer-coarse:h-11";
/** A narrow field for a number, a date or an amount. */
export const fieldNarrow = "sm:max-w-40";
/** Cancel, and other second actions beside a main button. */
export const secondAction = "inline-flex h-9 items-center rounded-full px-4 text-sm font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 pointer-coarse:h-11";
/** A row action shown as an icon. Give it a title (the tooltip) and an aria-label. */
export const iconAction = "flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:size-11";
export const iconActionDanger = "flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive pointer-coarse:size-11";
/** A row action shown as words. */
export const textAction = "text-sm font-medium underline decoration-foreground/25 underline-offset-4 transition-colors hover:decoration-foreground";
/** A small picture at the start of a row. */
export const rowThumb = "size-12 shrink-0 rounded-lg bg-muted object-cover ring-1 ring-foreground/10";
/** A grid of pictures, and one picture in it. */
export const imageGrid = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4";
export const imageTile = "group relative overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/10";
/** The second line of a row, and other small supporting words. */
export const quiet = "text-[13px] text-muted-foreground";
/** A figure at the right of a row. */
export const figure = "text-right tabular-nums";
/** What a list shows when it is empty: one calm line. Put the page's main action beside or under it. */
export const emptyLine = "text-sm text-muted-foreground";

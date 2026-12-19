"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { createContext, useContext, useEffect, useId, useRef, useState, type FormEventHandler, type KeyboardEvent, type ReactNode } from "react";
import { FormProvider, get, useController, useFormContext, useFormState, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { FormError } from "@/components/form/field";
import { HelpTip } from "@/components/help-tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TipKey } from "@/lib/help/tips";
import { cn } from "@/lib/utils";

// The one layout every full page form shares: titled sections of fields in two columns, an optional summary at
// the side, and one bar of actions that stays within reach. See docs/reference/forms.md.

const leaveQuestion = "You have unsaved changes. Leave without saving them?";

type PageContext = { cancel?: () => void; embedded?: boolean };
const FormPageContext = createContext<PageContext>({});

/**
 * A form laid out as a page. Ctrl or Cmd with S or Enter saves from anywhere in the form. Escape cancels when
 * nothing has been changed. Closing or reloading the tab with unsaved changes asks first.
 */
export function FormPage<T extends FieldValues>({
  form,
  onSubmit,
  onCancel,
  label,
  aside,
  embedded,
  children,
  className,
  bodyClassName,
}: {
  form: UseFormReturn<T>;
  onSubmit: FormEventHandler<HTMLFormElement>;
  /** Where Cancel goes. Asked about first when there are unsaved changes. */
  onCancel?: () => void;
  /** The form's accessible name, when it needs one. */
  label?: string;
  /** A summary shown beside the form on wide screens only. It repeats nothing the form needs. */
  aside?: ReactNode;
  /** The form sits inside a panel that is already a card, so its sections are divided by lines and not drawn as cards. */
  embedded?: boolean;
  children: ReactNode;
  className?: string;
  /** The grid the fields sit in, for a form that lays its fields out itself and has no sections. */
  bodyClassName?: string;
}) {
  const element = useRef<HTMLFormElement>(null);
  const { isDirty, isSubmitting } = form.formState;
  const unsaved = isDirty && !isSubmitting;

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const cancel = onCancel
    ? () => {
        if (unsaved && !window.confirm(leaveQuestion)) return;
        onCancel();
      }
    : undefined;

  const keyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if ((event.metaKey || event.ctrlKey) && (event.key === "s" || event.key === "S" || event.key === "Enter")) {
      event.preventDefault();
      if (!isSubmitting) element.current?.requestSubmit();
      return;
    }
    // Escape first closes whatever is open, such as a list of suggestions or a help tip. Only with nothing open
    // and nothing changed does it leave the form.
    if (event.key !== "Escape" || event.defaultPrevented || isDirty || !onCancel) return;
    if (!element.current?.contains(event.target as Node) || element.current.querySelector('[aria-expanded="true"]')) return;
    onCancel();
  };

  return (
    <FormProvider {...form}>
      <FormPageContext.Provider value={{ cancel, embedded }}>
        <form
          ref={element}
          onSubmit={onSubmit}
          onKeyDown={keyDown}
          noValidate
          aria-label={label}
          // Fields scroll clear of the action bar when they take the focus, so it never covers what is being typed.
          className={cn("grid items-start gap-5 [&_input]:scroll-mb-28 [&_select]:scroll-mb-28 [&_textarea]:scroll-mb-28", aside ? "xl:grid-cols-[minmax(0,48rem)_17rem] xl:gap-x-6" : embedded ? "" : "max-w-3xl", className)}
        >
          <div className={cn("grid min-w-0", bodyClassName ?? "gap-5")}>{children}</div>
          {aside ? <div className="min-w-0 max-xl:hidden xl:sticky xl:top-6">{aside}</div> : null}
        </form>
      </FormPageContext.Provider>
    </FormProvider>
  );
}

/**
 * A titled group of fields on a card. Fields sit two across from tablet width up. Wrap a field in `Wide` to give
 * it the full width, which suits addresses and long text.
 */
export function FormSection({ title, description, columns = 2, children, className, "data-guide": guide }: { title: string; description?: string; columns?: 1 | 2; children: ReactNode; className?: string; "data-guide"?: string }) {
  const { embedded } = useContext(FormPageContext);
  if (embedded) {
    return (
      <fieldset data-guide={guide} className={cn("min-w-0 border-t border-border/70 pt-5 first:border-t-0 first:pt-0", className)}>
        <legend className="float-left w-full font-heading text-[1.3rem] leading-tight">{title}</legend>
        {description ? <p className="clear-both pt-0.5 text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
        <div className={cn("clear-both grid gap-x-5 gap-y-2 pt-3", columns === 2 && "sm:grid-cols-2")}>{children}</div>
      </fieldset>
    );
  }
  return (
    <fieldset data-guide={guide} className={cn("min-w-0 rounded-2xl bg-card px-5 pb-4 pt-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-7 sm:pb-5 sm:pt-6", className)}>
      <legend className="float-left w-full font-heading text-[1.5rem] leading-tight">{title}</legend>
      {description ? <p className="clear-both pt-1 text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      <div className={cn("clear-both grid gap-x-5 gap-y-2 pt-4", columns === 2 && "sm:grid-cols-2")}>{children}</div>
    </fieldset>
  );
}

/** A field that takes the full width of its section. */
export function Wide({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("min-w-0 sm:col-span-2", className)}>{children}</div>;
}

/**
 * Save and Cancel together, on the right. On a long form the bar stays at the bottom of the screen until the end
 * of the form is reached. It says when there are unsaved changes and shows the form's own error.
 */
export function FormActions({
  submitLabel,
  busyLabel = "Saving",
  error,
  sticky = true,
  requireChanges,
  cancelLabel = "Cancel",
  children,
}: {
  /** Named for the thing being saved, such as Save Project. */
  submitLabel: string;
  busyLabel?: string;
  error?: string | null;
  /** Off for short forms and for pages that hold several forms. */
  sticky?: boolean;
  /** Save stays off until something has changed. For settings that are already saved. */
  requireChanges?: boolean;
  cancelLabel?: string;
  /** Other quiet actions, shown before Cancel. Never anything that deletes. */
  children?: ReactNode;
}) {
  const { cancel, embedded } = useContext(FormPageContext);
  const { isDirty, isSubmitting } = useFormState();
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-end gap-x-3 gap-y-2",
        !sticky && "border-t border-border/70 pt-4",
        sticky && "sticky bottom-0 z-20 border-t border-border/70 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur",
        // On a page the bar runs to the screen edges on a phone. Inside a panel it runs to the panel's edges.
        sticky && (embedded ? "-mx-6 bg-card/95 px-6 supports-[backdrop-filter]:bg-card/85 sm:-mx-8 sm:px-8" : "-mx-5 bg-background/95 px-5 supports-[backdrop-filter]:bg-background/85 sm:mx-0 sm:px-1"),
      )}
    >
      <div className="mr-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <FormError message={error} />
        {isDirty && !isSubmitting ? (
          <p role="status" className="text-sm text-muted-foreground">
            Unsaved Changes
          </p>
        ) : null}
      </div>
      {children}
      {cancel ? (
        <Button type="button" variant="ghost" className="pointer-coarse:h-11" disabled={isSubmitting} onClick={cancel}>
          {cancelLabel}
        </Button>
      ) : null}
      <Button type="submit" className="pointer-coarse:h-11" disabled={isSubmitting || (requireChanges && !isDirty)} aria-busy={isSubmitting || undefined}>
        {isSubmitting ? busyLabel : submitLabel}
      </Button>
    </div>
  );
}

/** Figures worked out from the form as it is filled in, such as a budget with and without GST. */
export function FormSummary({ title, items, note }: { title: string; items: { label: string; value: string; sub?: string }[]; note?: string }) {
  return (
    <aside aria-label={title} className="rounded-2xl bg-card px-5 py-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
      <h2 className="font-heading text-[1.35rem] leading-tight">{title}</h2>
      <dl className="mt-3 grid gap-y-3">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-[13px] text-muted-foreground">{item.label}</dt>
            <dd className="mt-0.5 text-[15px] font-medium">{item.value}</dd>
            {item.sub ? <p className="text-[13px] text-muted-foreground">{item.sub}</p> : null}
          </div>
        ))}
      </dl>
      {note ? <p className="mt-4 border-t border-border/70 pt-3 text-[13px] leading-relaxed text-muted-foreground">{note}</p> : null}
    </aside>
  );
}

const lines = (value: string | undefined) => (value ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
const iconButton = "flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-35 pointer-coarse:size-11";

/**
 * A list kept as one item per line, edited as rows that can be added, removed and put in order. The value saved
 * is the same text as before: the items joined by new lines. Enter adds a row under the one being typed in.
 */
export function RowList<T extends FieldValues>({
  name,
  label,
  tip,
  hint,
  addLabel = "Add Item",
  itemName = "item",
  placeholder,
  maxItemLength = 300,
}: {
  name: Path<T>;
  label: string;
  tip?: TipKey;
  hint?: string;
  addLabel?: string;
  /** What one row is called in the names of its buttons, such as "scope item". */
  itemName?: string;
  placeholder?: string;
  maxItemLength?: number;
}) {
  const id = useId();
  const { control, formState } = useFormContext<T>();
  const { field } = useController({ control, name });
  const error = (get(formState.errors, name) as { message?: string } | undefined)?.message;
  const saved = lines(field.value as string).join("\n");
  const [rows, setRows] = useState(() => lines(field.value as string));
  // The form was reset or filled from elsewhere: show what it holds now.
  const [seen, setSeen] = useState(saved);
  if (saved !== seen) {
    setSeen(saved);
    if (lines(rows.join("\n")).join("\n") !== saved) setRows(lines(saved));
  }
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (index: number) => requestAnimationFrame(() => inputs.current[index]?.focus());

  const commit = (next: string[]) => {
    setRows(next);
    const joined = lines(next.join("\n")).join("\n");
    setSeen(joined);
    field.onChange(joined);
  };
  const add = (after = rows.length - 1) => {
    commit([...rows.slice(0, after + 1), "", ...rows.slice(after + 1)]);
    focus(after + 1);
  };
  const remove = (index: number) => {
    commit(rows.filter((_, i) => i !== index));
    focus(Math.max(0, index - 1));
  };
  const move = (index: number, by: -1 | 1) => {
    const next = [...rows];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    commit(next);
    focus(index + by);
  };

  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} className="grid min-w-0 gap-1.5">
      <div className="flex min-h-6 items-center gap-1.5">
        <span id={`${id}-label`} className="text-sm font-medium leading-none">
          {label}
        </span>
        {tip ? <HelpTip tip={tip} /> : null}
      </div>
      {rows.length ? (
        <ol className="grid gap-1.5">
          {rows.map((row, index) => (
            <li key={index} className="flex items-center gap-1">
              <span aria-hidden className="w-6 shrink-0 text-right text-[13px] text-muted-foreground max-sm:hidden">
                {index + 1}.
              </span>
              <Input
                ref={(node) => {
                  inputs.current[index] = node;
                }}
                value={row}
                maxLength={maxItemLength}
                autoComplete="off"
                placeholder={placeholder}
                aria-label={`${label}, ${itemName} ${index + 1}`}
                aria-invalid={error ? true : undefined}
                className="bg-card"
                onChange={(event) => commit(rows.map((r, i) => (i === index ? event.target.value : r)))}
                onBlur={field.onBlur}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.metaKey && !event.ctrlKey) {
                    event.preventDefault();
                    if (row.trim()) add(index);
                  }
                  if (event.key === "Backspace" && row === "" && rows.length > 1) {
                    event.preventDefault();
                    remove(index);
                  }
                }}
              />
              <button type="button" className={cn(iconButton, "max-sm:hidden")} disabled={index === 0} aria-label={`Move ${itemName} ${index + 1} up`} onClick={() => move(index, -1)}>
                <ArrowUp aria-hidden className="size-4" strokeWidth={1.7} />
              </button>
              <button type="button" className={cn(iconButton, "max-sm:hidden")} disabled={index === rows.length - 1} aria-label={`Move ${itemName} ${index + 1} down`} onClick={() => move(index, 1)}>
                <ArrowDown aria-hidden className="size-4" strokeWidth={1.7} />
              </button>
              <button type="button" className={iconButton} aria-label={`Remove ${itemName} ${index + 1}`} onClick={() => remove(index)}>
                <X aria-hidden className="size-4" strokeWidth={1.7} />
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      <div className="flex min-h-[1.125rem] flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Button type="button" variant="outline" size="sm" className="pointer-coarse:h-11" onClick={() => add()}>
          <Plus aria-hidden />
          {addLabel}
        </Button>
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-[13px] font-medium text-destructive">
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

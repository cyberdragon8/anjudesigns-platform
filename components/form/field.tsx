"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { get, useFormContext, useWatch, type FieldValues, type Path, type PathValue } from "react-hook-form";
import { CircleAlert, CircleHelp } from "lucide-react";
import { HelpTip } from "@/components/help-tip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { formatInputMode, tidy, type FieldFormat } from "@/lib/forms/format";
import { sameLabel, splitLabelUnit } from "@/lib/forms/label-unit";
import type { TipKey } from "@/lib/help/tips";
import { formatAuMobile, formatAuPhone } from "@/lib/validation/common";
import { cn } from "@/lib/utils";

/**
 * How wide a field is, by what goes in it, so no box runs much longer than its longest likely answer.
 * xs 8rem: codes, numbers, percentages, days. sm 14rem: phone numbers, ABNs, dates, amounts. md 22rem: names,
 * emails, choices. lg 34rem: addresses, web links, long names. full 48rem: longer text only.
 */
export type FieldSize = "xs" | "sm" | "md" | "lg" | "full";
export const fieldWidth: Record<FieldSize, string> = {
  xs: "max-w-32",
  sm: "max-w-56",
  md: "max-w-[22rem]",
  lg: "max-w-[34rem]",
  full: "max-w-[48rem]",
};
/** The look every field control shares: 40px high (44px on touch screens), 15px text. */
export const controlClass = "h-10 bg-card text-[15px] md:text-[15px] pointer-coarse:h-11";

type BaseProps<T extends FieldValues> = {
  name: Path<T>;
  label: string;
  tip?: TipKey;
  hint?: string;
  /**
   * Keeps the label for screen readers and tests but does not show it. For a field whose section title already
   * says the same thing, such as a Notes box in a Notes section. A field whose label matches its section title is
   * hidden this way without being asked.
   */
  hideLabel?: boolean;
  /** The field's width. Each kind of field has a sensible one already, see FieldSize. */
  size?: FieldSize;
};

/** The title of the section a field sits in, so a field that would only repeat it can hide its own label. */
export const FieldSectionContext = createContext<{ title?: string }>({});

/**
 * How the fields inside lay themselves out.
 * `rows` or `flow` (the settings layout): fields sit in a regular grid of two equal columns, 16px apart both ways.
 * Short fields (names, emails, phones, numbers) take one column and long ones (addresses, links, notes) both, so
 * left and right edges line up. A narrow field (xs, sm) keeps its width, left aligned in its column.
 * `hints: "tip"`: a field's hint is a small question mark beside its label instead of a line under the field, so
 * every row of a short form lines up.
 */
export type FieldLayout = { rows?: boolean; flow?: boolean; hints?: "below" | "tip" };
export const FieldLayoutContext = createContext<FieldLayout>({});

/** Lays out the fields inside it, for a form that does not use FormPage's `layout`. */
export function FieldLayoutProvider({ rows, flow, hints, children }: FieldLayout & { children: ReactNode }) {
  const outer = useContext(FieldLayoutContext);
  return <FieldLayoutContext.Provider value={{ rows: rows ?? outer.rows, flow: flow ?? outer.flow, hints: hints ?? outer.hints }}>{children}</FieldLayoutContext.Provider>;
}

/**
 * The grid the settings layout puts fields in: two equal columns from 640px up, 16px between columns and rows.
 * Anything that is not a one column field (a long field, a switch, a preview, a save bar) takes both columns.
 * FormSection uses it. Use it around a form's fields when the form has no sections.
 */
export const fieldGrid = "grid w-full min-w-0 grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 sm:[&>*:not([data-span='1'])]:col-span-2";
/** The same grid. Kept under its earlier name. */
export const rowsGrid = fieldGrid;
export function FieldRows({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <FieldLayoutProvider rows>
      <div className={cn(fieldGrid, className)}>{children}</div>
    </FieldLayoutProvider>
  );
}

/**
 * Something in the settings grid that is not a field, such as a preview of how a client reads a setting. It takes
 * both columns, so it lines up with the fields' left and right edges.
 */
export function FieldColumn({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("min-w-0", className)}>{children}</div>;
}

// A help tip with words of its own, for a hint shown as a question mark rather than a line under the field.
export function HintTip({ text, label = "About this field" }: { text: string; label?: string }) {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        aria-label={label}
        className="relative inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-2 pointer-coarse:after:content-['']"
      >
        <CircleHelp className="size-4" aria-hidden />
      </PopoverTrigger>
      <PopoverContent side="top" className="w-64 p-3 text-[13px] leading-snug">
        {text}
      </PopoverContent>
    </Popover>
  );
}

/**
 * The frame every field shares: its label (with a help tip), the control, and a line under the control for its
 * message. `size` sets the control's width. In the rows layout the label and the hint sit in a column on the left.
 * Exported for fields with their own control, such as a number with a unit in proposal settings.
 */
export function FieldShell({
  id,
  label,
  labelHidden,
  tip,
  hint,
  error,
  aside,
  hideLabel,
  size = "md",
  children,
}: {
  id: string;
  /** The words shown. */
  label: ReactNode;
  /** Words read to screen readers after the label only, such as a unit in brackets. */
  labelHidden?: string;
  tip?: TipKey;
  hint?: string;
  error?: string;
  aside?: ReactNode;
  hideLabel?: boolean;
  size?: FieldSize;
  children: ReactNode;
}) {
  const { rows, flow, hints } = useContext(FieldLayoutContext);
  const grid = rows || flow;
  const asTip = (hints === "tip" && Boolean(hint)) || false;
  // Labels stay on one line. A label too long for its field is cut short with its full words on hover.
  const labelText = (
    <Label htmlFor={id} className={cn("min-w-0", hideLabel && "sr-only")}>
      <span className="truncate" title={typeof label === "string" ? label : undefined}>
        {label}
      </span>
      {labelHidden ? <span className="sr-only">{labelHidden}</span> : null}
    </Label>
  );
  const tips = (
    <>
      {tip ? (
        <span className={cn("flex", grid && "-my-1")}>
          <HelpTip tip={tip} />
        </span>
      ) : null}
      {asTip ? (
        <span className={cn("flex", grid && "-my-1")}>
          <HintTip text={hint!} />
        </span>
      ) : null}
    </>
  );
  const hintText = hint ? (
    <p id={`${id}-hint`} title={hint} className={cn("min-w-0 text-[13px] leading-4 text-muted-foreground", asTip ? "sr-only" : "truncate")}>
      {hint}
    </p>
  ) : null;
  const errorText = error ? (
    <p id={`${id}-error`} role="alert" className="flex min-w-0 items-start gap-1 text-[13px] font-medium leading-4 text-clay">
      <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" strokeWidth={2} />
      <span>{error}</span>
    </p>
  ) : null;

  if (grid) {
    // In the settings grid: label 6px above the field, the hint or message only when there is one, and no space
    // kept otherwise, so rows sit a regular 16px apart. A long field takes both columns.
    const wide = size === "lg" || size === "full";
    const line = errorText ?? (hint && !asTip ? hintText : null);
    return (
      <div data-span={wide ? undefined : "1"} className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-1.5">
        {hideLabel && !tip && !asTip ? (
          labelText
        ) : (
          <div className="flex h-4 min-w-0 items-center gap-1.5 whitespace-nowrap">
            {labelText}
            {tips}
          </div>
        )}
        <div className={cn("min-w-0", size === "xs" ? "w-32 max-w-full" : size === "sm" ? "w-56 max-w-full" : "w-full")}>{children}</div>
        {asTip ? hintText : null}
        {line || aside ? (
          <div className={cn("-mt-0.5 flex min-w-0 items-start justify-between gap-3 text-[13px] leading-4", size === "xs" ? "w-32 max-w-full" : size === "sm" ? "w-56 max-w-full" : "")}>
            {line ?? <span />}
            {aside}
          </div>
        ) : null}
      </div>
    );
  }

  // A fixed height keeps fields in a row lined up whether or not they have a help tip. The label sits about 6px
  // above the field. Buttons lined up beside a field are moved down by this height (mt-6).
  const labelRow =
    hideLabel && !tip && !asTip ? (
      labelText
    ) : (
      <div className="flex min-h-6 min-w-0 items-center gap-1.5 whitespace-nowrap">
        {labelText}
        {tips}
      </div>
    );
  const control = <div className={cn("w-full min-w-0", fieldWidth[size])}>{children}</div>;
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start pb-1">
      {labelRow}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
        {control}
        {/* Space for the message is always reserved. Otherwise a message appearing as someone clicks a button
            moves the button out from under the pointer and the click is lost. */}
        <div className={cn("flex min-h-4 min-w-0 items-start justify-between gap-3 pt-1 text-[13px] leading-4", fieldWidth[size === "xs" || size === "sm" ? "md" : size])}>
          {errorText ?? (hint && !asTip ? hintText : <span>{asTip ? hintText : null}</span>)}
          {aside}
        </div>
      </div>
    </div>
  );
}

// Label, optional help tip, the control, then either a hint or the validation message. The spacing is shared by
// every form: about 6px from label to field, then a line kept for the hint or message, so fields in a section sit
// about 20px apart with no other gap between them.
function FieldFrame({
  label,
  hideLabel,
  unit,
  ...rest
}: {
  id: string;
  label: string;
  tip?: TipKey;
  hint?: string;
  error?: string;
  aside?: ReactNode;
  hideLabel?: boolean;
  size?: FieldSize;
  /** The unit shown inside the field. A unit in brackets at the end of the label is then read to screen readers only. */
  unit?: { before?: string; after?: string };
  children: ReactNode;
}) {
  const section = useContext(FieldSectionContext);
  const { visible, hidden } = splitLabelUnit(label, unit ?? {});
  const quiet = hideLabel || (section.title !== undefined && sameLabel(label, section.title));
  return <FieldShell {...rest} label={quiet ? label : visible} labelHidden={quiet ? undefined : hidden} hideLabel={quiet} />;
}

/** The unit a label names in brackets at its end, as the field would show it: (AUD) as $, (%) as %, (mm) as mm. */
function unitFromLabel(label: string): { before?: string; after?: string } {
  const unit = label.match(/\(([^()]+)\)$/)?.[1]?.trim().toLowerCase();
  if (unit === "aud") return { before: "$" };
  if (unit === "%" || unit === "mm" || unit === "cm" || unit === "m" || unit === "days" || unit === "kg") return { after: unit };
  return {};
}

/** How a single line field is tidied when it does not say: by its unit or type. */
function defaultFormat(props: { type?: string; inputMode?: string }, unit: { before?: string; after?: string }): FieldFormat | undefined {
  if (props.type === "email") return "email";
  if (props.type === "url" || props.inputMode === "url") return "url";
  if (unit.before === "$") return "money";
  if (unit.after === "%") return "percent";
  if (unit.after && /^(days?|weeks?|months?|rounds?)$/i.test(unit.after)) return "whole";
  if (unit.after && /^(mm|cm|m|kg|hours?)$/i.test(unit.after)) return "number";
  return undefined;
}

/** The width a single line field gets when it does not say: by the kind of thing typed in it. */
function defaultSize(props: { type?: string; inputMode?: string; name?: string; autoComplete?: string }, unit: { before?: string; after?: string }): FieldSize {
  // Addresses and links are long, codes and numbers short, whatever the form.
  const name = props.name ?? "";
  if (/address|url|link|website/i.test(name) || /street-address|url/.test(props.autoComplete ?? "")) return "lg";
  if (props.type === "url" || props.inputMode === "url") return "lg";
  if (props.type === "email" || props.inputMode === "email") return "md";
  if (props.type === "tel" || props.inputMode === "tel" || props.type === "date") return "sm";
  if (unit.before) return "sm";
  if (props.inputMode === "numeric" || props.inputMode === "decimal" || props.type === "number" || unit.after) return "xs";
  if (/(code|sku|reference|number|abn|postcode|prefix)$/i.test(name)) return "sm";
  return "md";
}

function useField<T extends FieldValues>(name: Path<T>, hint?: string) {
  const { register, formState } = useFormContext<T>();
  const error = (get(formState.errors, name) as { message?: string } | undefined)?.message;
  // Generated ids stay unique even when Next.js keeps a previous page mounted in the background.
  const id = useId();
  const aria = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
  return { register, error, id, aria };
}

/**
 * A single line of text. `before` and `after` show a unit inside the field, such as $ in front of an amount or %,
 * days or mm after a number. The field's width follows what is typed in it, see FieldSize, unless `size` is given.
 */
export function TextField<T extends FieldValues>({
  name,
  label,
  tip,
  hint,
  hideLabel,
  size,
  format: formatAsked,
  className,
  before,
  after,
  ...props
}: BaseProps<T> & {
  before?: string;
  after?: string;
  /** How the value is tidied when the field is left, such as money to 2,500.00. Most fields work it out from their unit or type. */
  format?: FieldFormat | "none";
} & Omit<React.ComponentProps<"input">, "name" | "size">) {
  const { register, error, id, aria } = useField<T>(name, hint);
  const { setValue } = useFormContext<T>();
  // A unit named in the label, such as (AUD) or (mm), is shown inside the field when the field does not show one,
  // so every field with a unit looks and is sized the same way.
  const unit = before || after ? { before, after } : unitFromLabel(label);
  ({ before, after } = unit);
  const format = formatAsked === "none" ? undefined : (formatAsked ?? defaultFormat(props, { before, after }));
  const registered = register(name);
  const field = format
    ? {
        ...registered,
        onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
          const tidied = tidy[format](e.target.value);
          if (tidied !== e.target.value) setValue(name, tidied as PathValue<T, Path<T>>, { shouldDirty: true });
          return registered.onBlur(e);
        },
      }
    : registered;
  if (format && !props.inputMode) props.inputMode = formatInputMode[format];
  // A number field selects what it holds when it is clicked or tabbed into, so typing replaces a 0 or a default
  // rather than adding to it (0 then 140 used to read 0140).
  const numeric = props.inputMode === "decimal" || props.inputMode === "numeric";
  const selectOnFocus = numeric
    ? {
        onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
          e.currentTarget.select();
          e.currentTarget.dataset.justFocused = "1";
          props.onFocus?.(e);
        },
        // The mouse button coming up after a click would put the caret back and undo the selection, once.
        onMouseUp: (e: React.MouseEvent<HTMLInputElement>) => {
          if (e.currentTarget.dataset.justFocused) e.preventDefault();
          delete e.currentTarget.dataset.justFocused;
          props.onMouseUp?.(e);
        },
        onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
          delete e.currentTarget.dataset.justFocused;
          props.onKeyDown?.(e);
        },
      }
    : {};
  // Studio records are never filled from the browser's saved details unless a field asks for it. Numbers and links
  // get a length limit when the field gives none. Longer text is limited by its own rule, which says how long it may be.
  const mode = props.inputMode;
  const limit = mode === "decimal" || mode === "numeric" ? 20 : mode === "url" || props.type === "url" ? 2000 : undefined;
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error} hideLabel={hideLabel} unit={{ before, after }} size={size ?? defaultSize({ ...props, name }, { before, after })}>
      {before || after ? (
        <div className="relative">
          {before ? (
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted-foreground">
              {before}
            </span>
          ) : null}
          <Input autoComplete="off" maxLength={limit} {...props} {...aria} className={cn(controlClass, before && "pl-8", after && (after.length > 2 ? "pr-14" : "pr-9"), className)} {...selectOnFocus} {...field} />
          {after ? (
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-muted-foreground">
              {after}
            </span>
          ) : null}
        </div>
      ) : (
        <Input autoComplete="off" maxLength={limit} {...props} {...aria} className={cn(controlClass, className)} {...selectOnFocus} {...field} />
      )}
    </FieldFrame>
  );
}

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const shortcut = "rounded-md px-1.5 text-[13px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline pointer-coarse:-my-3 pointer-coarse:min-h-11 pointer-coarse:px-2.5";

/**
 * A date, with Today and Clear under the field. The shortcuts are named by their words alone, so finding the field
 * by its label never finds them as well.
 */
export function DateField<T extends FieldValues>({ name, label, tip, hint, hideLabel, size = "sm", className, ...props }: BaseProps<T> & Omit<React.ComponentProps<"input">, "name" | "type" | "size">) {
  const { register, error, id, aria } = useField<T>(name, hint);
  const { setValue } = useFormContext<T>();
  const value = useWatch<T>({ name }) as string | undefined;
  const set = (next: string) => setValue(name, next as PathValue<T, Path<T>>, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
  return (
    <FieldFrame
      id={id}
      label={label}
      tip={tip}
      hint={hint}
      error={error}
      hideLabel={hideLabel}
      size={size}
      aside={
        <span className="flex shrink-0 items-center gap-1">
          <button type="button" className={shortcut} onClick={() => set(today())}>
            Today
          </button>
          {value ? (
            <button type="button" className={shortcut} onClick={() => set("")}>
              Clear
            </button>
          ) : null}
        </span>
      }
    >
      <Input type="date" {...props} {...aria} className={cn(controlClass, className)} {...register(name)} />
    </FieldFrame>
  );
}

/**
 * An email address. Other people's details are never offered from the browser's saved details, so autoComplete is
 * off unless the field is for the person's own address, as on the sign in page.
 */
export function EmailField<T extends FieldValues>(props: BaseProps<T> & Omit<React.ComponentProps<"input">, "name" | "type" | "size">) {
  return <TextField<T> type="email" inputMode="email" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={254} {...props} />;
}

/**
 * An Australian phone number. `kind="mobile"` is for numbers that are sent text messages. On leaving the field a
 * valid number is tidied to the way people read it, such as 0412 345 678. It is stored as +61412345678.
 */
export function PhoneField<T extends FieldValues>({ name, label, tip, hint, hideLabel, size = "sm", className, kind = "phone", ...props }: BaseProps<T> & { kind?: "phone" | "mobile" } & Omit<React.ComponentProps<"input">, "name" | "type" | "size">) {
  const { register, error, id, aria } = useField<T>(name, hint);
  const { setValue } = useFormContext<T>();
  const field = register(name);
  const tidy = kind === "mobile" ? formatAuMobile : formatAuPhone;
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error} hideLabel={hideLabel} size={size}>
      <Input
        type="tel"
        inputMode="tel"
        autoComplete="off"
        maxLength={20}
        {...props}
        {...aria}
        className={cn(controlClass, className)}
        {...field}
        onBlur={(e) => {
          const tidied = tidy(e.target.value);
          if (tidied !== e.target.value) setValue(name, tidied as PathValue<T, Path<T>>, { shouldDirty: true });
          return field.onBlur(e);
        }}
      />
    </FieldFrame>
  );
}

/** Longer text. `count` shows how much of the limit is used, and turns red past it. */
export function TextAreaField<T extends FieldValues>({ name, label, tip, hint, hideLabel, size = "full", className, count, ...props }: BaseProps<T> & { count?: number } & Omit<React.ComponentProps<"textarea">, "name">) {
  const { register, error, id, aria } = useField<T>(name, hint);
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error} hideLabel={hideLabel} size={size} aside={count ? <CharacterCount<T> name={name} max={count} /> : undefined}>
      <Textarea {...props} {...aria} className={cn("bg-card text-[15px] md:text-[15px]", className)} {...register(name)} />
    </FieldFrame>
  );
}

export function SelectField<T extends FieldValues>({
  name,
  label,
  tip,
  hint,
  hideLabel,
  size = "md",
  placeholder,
  options,
  allowEmpty,
  disabled,
}: BaseProps<T> & { placeholder: string; options: readonly { value: string; label: string }[]; allowEmpty?: boolean; disabled?: boolean }) {
  const { register, error, id, aria } = useField<T>(name, hint);
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error} hideLabel={hideLabel} size={size}>
      <select
        {...aria}
        // A locked choice stays readable and is still submitted, so it uses pointer and focus blocking, not the disabled attribute.
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        className={cn("h-10 w-full rounded-md border border-input bg-card px-3.5 text-[15px] aria-invalid:border-destructive pointer-coarse:h-11", disabled && "pointer-events-none text-muted-foreground")}
        {...register(name)}
      >
        <option value="" disabled={!allowEmpty}>
          {placeholder}
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldFrame>
  );
}

function CharacterCount<T extends FieldValues>({ name, max }: { name: Path<T>; max: number }) {
  const length = ((useWatch<T>({ name }) as string | undefined) ?? "").length;
  const n = (v: number) => v.toLocaleString("en-AU");
  return (
    <span aria-hidden className={cn("shrink-0 text-muted-foreground", length > max && "font-medium text-destructive")}>
      {n(length)} of {n(max)}
    </span>
  );
}

// Copies field errors returned by a server action onto the form, so server and browser checks read the same.
export function applyServerErrors<T extends FieldValues>(
  setError: (name: Path<T>, error: { message: string }) => void,
  fieldErrors: Record<string, string[] | undefined> | undefined,
) {
  for (const [name, messages] of Object.entries(fieldErrors ?? {})) {
    if (messages?.[0]) setError(name as Path<T>, { message: messages[0] });
  }
}

export function CheckboxField<T extends FieldValues>({ name, label, tip }: { name: Path<T>; label: string; tip?: TipKey }) {
  const { register } = useFormContext<T>();
  const id = useId();
  return (
    <div className="flex min-h-6 items-center gap-2">
      <input id={id} type="checkbox" className="size-4 accent-[var(--foreground)]" {...register(name)} />
      <Label htmlFor={id}>{label}</Label>
      {tip ? <HelpTip tip={tip} /> : null}
    </div>
  );
}

/**
 * An on or off setting: the switch, its name and help tip, and a one line explanation under the name. It is a
 * checkbox with the switch role, so it is ticked and read like a CheckboxField.
 */
export function SwitchField<T extends FieldValues>({ name, label, description, tip }: { name: Path<T>; label: string; description?: string; tip?: TipKey }) {
  const { register } = useFormContext<T>();
  const { rows, flow } = useContext(FieldLayoutContext);
  const id = useId();
  return (
    <div className={cn("flex min-w-0 items-start gap-3", !(rows || flow) && "pb-4")}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-describedby={description ? `${id}-description` : undefined}
        className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-foreground/15 transition-colors before:absolute before:left-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-[var(--success)] checked:before:translate-x-5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        {...register(name)}
      />
      <div className="grid min-w-0 gap-0.5">
        <div className="flex min-h-6 items-center gap-1.5">
          <Label htmlFor={id} className="cursor-pointer">
            {label}
          </Label>
          {tip ? <HelpTip tip={tip} /> : null}
        </div>
        {description ? (
          <p id={`${id}-description`} className="text-[13px] leading-snug text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm font-medium text-destructive">
      {message}
    </p>
  );
}

export const genericFailure = "That did not save. Check your connection and try again.";

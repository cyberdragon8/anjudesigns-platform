"use client";

import { useId, type ReactNode } from "react";
import { get, useFormContext, type FieldValues, type Path, type PathValue } from "react-hook-form";
import { HelpTip } from "@/components/help-tip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TipKey } from "@/lib/help/tips";
import { formatAuMobile, formatAuPhone } from "@/lib/validation/common";
import { cn } from "@/lib/utils";

type BaseProps<T extends FieldValues> = {
  name: Path<T>;
  label: string;
  tip?: TipKey;
  hint?: string;
};

// Label, optional help tip, the control, then either a hint or the validation message.
function FieldFrame({ id, label, tip, hint, error, children }: { id: string; label: string; tip?: TipKey; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      {/* A fixed height keeps fields in a row lined up whether or not they have a help tip. */}
      <div className="flex min-h-6 items-center gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        {tip ? <HelpTip tip={tip} /> : null}
      </div>
      {children}
      {/* Space for the message is always reserved. Otherwise a message appearing as someone clicks a button
          moves the button out from under the pointer and the click is lost. */}
      <div className="min-h-[1.125rem] text-[13px]">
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

export function TextField<T extends FieldValues>({ name, label, tip, hint, className, ...props }: BaseProps<T> & Omit<React.ComponentProps<"input">, "name">) {
  const { register, error, id, aria } = useField<T>(name, hint);
  // Studio records are never filled from the browser's saved details unless a field asks for it. Numbers and links
  // get a length limit when the field gives none. Longer text is limited by its own rule, which says how long it may be.
  const mode = props.inputMode;
  const limit = mode === "decimal" || mode === "numeric" ? 20 : mode === "url" || props.type === "url" ? 2000 : undefined;
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error}>
      <Input autoComplete="off" maxLength={limit} {...props} {...aria} className={cn("bg-card", className)} {...register(name)} />
    </FieldFrame>
  );
}

/**
 * An email address. Other people's details are never offered from the browser's saved details, so autoComplete is
 * off unless the field is for the person's own address, as on the sign in page.
 */
export function EmailField<T extends FieldValues>(props: BaseProps<T> & Omit<React.ComponentProps<"input">, "name" | "type">) {
  return <TextField<T> type="email" inputMode="email" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={254} {...props} />;
}

/**
 * An Australian phone number. `kind="mobile"` is for numbers that are sent text messages. On leaving the field a
 * valid number is tidied to the way people read it, such as 0412 345 678. It is stored as +61412345678.
 */
export function PhoneField<T extends FieldValues>({ name, label, tip, hint, className, kind = "phone", ...props }: BaseProps<T> & { kind?: "phone" | "mobile" } & Omit<React.ComponentProps<"input">, "name" | "type">) {
  const { register, error, id, aria } = useField<T>(name, hint);
  const { setValue } = useFormContext<T>();
  const field = register(name);
  const tidy = kind === "mobile" ? formatAuMobile : formatAuPhone;
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error}>
      <Input
        type="tel"
        inputMode="tel"
        autoComplete="off"
        maxLength={20}
        {...props}
        {...aria}
        className={cn("bg-card", className)}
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

export function TextAreaField<T extends FieldValues>({ name, label, tip, hint, className, ...props }: BaseProps<T> & Omit<React.ComponentProps<"textarea">, "name">) {
  const { register, error, id, aria } = useField<T>(name, hint);
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error}>
      <Textarea {...props} {...aria} className={cn("bg-card", className)} {...register(name)} />
    </FieldFrame>
  );
}

export function SelectField<T extends FieldValues>({
  name,
  label,
  tip,
  hint,
  placeholder,
  options,
  allowEmpty,
  disabled,
}: BaseProps<T> & { placeholder: string; options: readonly { value: string; label: string }[]; allowEmpty?: boolean; disabled?: boolean }) {
  const { register, error, id, aria } = useField<T>(name, hint);
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error}>
      <select
        {...aria}
        // A locked choice stays readable and is still submitted, so it uses pointer and focus blocking, not the disabled attribute.
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        className={cn("h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm aria-invalid:border-destructive", disabled && "pointer-events-none text-muted-foreground")}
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
    <div className="flex items-center gap-2">
      <input id={id} type="checkbox" className="size-4 accent-[var(--foreground)]" {...register(name)} />
      <Label htmlFor={id}>{label}</Label>
      {tip ? <HelpTip tip={tip} /> : null}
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

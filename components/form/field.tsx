"use client";

import type { ReactNode } from "react";
import { get, useFormContext, type FieldValues, type Path } from "react-hook-form";
import { HelpTip } from "@/components/help-tip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TipKey } from "@/lib/help/tips";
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
    <div className="grid gap-1.5">
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        {tip ? <HelpTip tip={tip} /> : null}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function useField<T extends FieldValues>(name: Path<T>, hint?: string) {
  const { register, formState } = useFormContext<T>();
  const error = (get(formState.errors, name) as { message?: string } | undefined)?.message;
  const id = `field-${name}`;
  const aria = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
  return { register, error, id, aria };
}

export function TextField<T extends FieldValues>({ name, label, tip, hint, className, ...props }: BaseProps<T> & Omit<React.ComponentProps<"input">, "name">) {
  const { register, error, id, aria } = useField<T>(name, hint);
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error}>
      <Input {...props} {...aria} className={cn("bg-card", className)} {...register(name)} />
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
}: BaseProps<T> & { placeholder: string; options: readonly { value: string; label: string }[] }) {
  const { register, error, id, aria } = useField<T>(name, hint);
  return (
    <FieldFrame id={id} label={label} tip={tip} hint={hint} error={error}>
      <select
        {...aria}
        defaultValue=""
        className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm aria-invalid:border-destructive"
        {...register(name)}
      >
        <option value="" disabled>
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

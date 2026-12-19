"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUpRight, Check, CircleAlert, Clock, KeyRound, Mail, MapPin, Pencil, Phone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { saveClient } from "@/app/(app)/clients/actions";
import { applyServerErrors, EmailField, FormError, genericFailure, PhoneField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import type { ClientRowData } from "@/lib/clients/overview";
import { formatMoney } from "@/lib/pricing/money";
import { relativeTime } from "@/lib/team/rules";
import { accentText, stageAccent } from "@/lib/ui/accents";
import { cn } from "@/lib/utils";
import { clientSchema, type ClientInput } from "@/lib/validation/projects";
import { formatAuPhone, telHref } from "@/lib/validation/common";

// What opens under a client's row: their contact details (editable in place), their projects, money, portal
// access and latest activity, with a link to the full client page. Cards in the Finance style.

const ago = (iso: string | null) => (iso ? relativeTime(new Date(iso)).replace(/^./, (c) => c.toUpperCase()) : "Never");

function Card({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn("min-w-0 rounded-xl bg-card p-4 ring-1 ring-foreground/[0.06] sm:p-5", className)}>
      <header className="mb-2.5 flex items-center justify-between gap-3">
        <h3 className="font-sans text-[13px] font-semibold text-muted-foreground">{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

/** The client's email and phone as links, each with its icon. */
export function ContactLines({ c }: { c: Pick<ClientRowData, "email" | "phone" | "name"> }) {
  return (
    <span className="grid min-w-0 gap-0.5">
      {c.email ? (
        <a href={`mailto:${c.email}`} title={`Email ${c.name}`} className="flex min-w-0 items-center gap-1.5 underline-offset-4 hover:underline">
          <Mail aria-hidden className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.7} />
          <span className="truncate">{c.email}</span>
        </a>
      ) : null}
      {c.phone ? (
        <a href={telHref(c.phone)} title={`Call ${c.name}`} className="flex min-w-0 items-center gap-1.5 underline-offset-4 hover:underline">
          <Phone aria-hidden className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.7} />
          <span className="truncate">{formatAuPhone(c.phone)}</span>
        </a>
      ) : null}
    </span>
  );
}

function ContactCard({ c, editing, onEditing }: { c: ClientRowData; editing: boolean; onEditing: (on: boolean) => void }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ClientInput>({
    resolver: zodResolver(clientSchema),
    mode: "onTouched",
    defaultValues: { name: c.name, email: c.email ?? "", phone: formatAuPhone(c.phone), address: c.address ?? "", notes: c.notes ?? "" },
  });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveClient(c.id, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if ("fieldErrors" in result) applyServerErrors<ClientInput>(form.setError, result.fieldErrors);
      else setFormError(result.formError);
      return;
    }
    toast.success("Contact details saved");
    onEditing(false);
    router.refresh();
  });

  return (
    <Card
      title="Contact"
      action={
        editing ? null : (
          <button type="button" onClick={() => onEditing(true)} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium underline-offset-4 hover:underline pointer-fine:min-h-0">
            <Pencil aria-hidden className="size-3.5" strokeWidth={1.8} />
            Edit
          </button>
        )
      }
    >
      {editing ? (
        <FormProvider {...form}>
          <form onSubmit={submit} noValidate aria-label={`Contact details for ${c.name}`} className="grid gap-x-3 sm:grid-cols-2">
            <EmailField<ClientInput> name="email" label="Email Address" />
            <PhoneField<ClientInput> name="phone" label="Phone" />
            <div className="sm:col-span-2">
              <TextField<ClientInput> name="address" label="Address" maxLength={300} autoComplete="off" placeholder="Street, suburb, state and postcode" />
            </div>
            <div className="sm:col-span-2">
              <FormError message={formError} />
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving" : "Save Contact"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => onEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </FormProvider>
      ) : c.email || c.phone || c.address ? (
        <div className="grid gap-1.5 text-sm">
          <ContactLines c={c} />
          {c.address ? (
            <p className="flex items-start gap-1.5 text-muted-foreground">
              <MapPin aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.7} />
              {c.address}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No contact details yet.</p>
      )}
    </Card>
  );
}

export function ClientPanel({ c, editing, onEditing }: { c: ClientRowData; editing: boolean; onEditing: (on: boolean) => void }) {
  return (
    <div className="grid gap-3 px-4 pt-1 pb-4 sm:px-5 lg:grid-cols-2 xl:grid-cols-3">
      <ContactCard c={c} editing={editing} onEditing={onEditing} />

      <Card title="Projects">
        {c.projects.length ? (
          <ul className="grid gap-2 text-sm">
            {c.projects.map((p) => (
              <li key={p.id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  <Link href={`/projects/${p.id}`} className="block truncate font-medium underline-offset-4 hover:underline">
                    {p.name}
                  </Link>
                  <span className={cn("text-xs font-medium", accentText[stageAccent[p.stage] ?? "slate"])}>{p.stageLabel}</span>
                </span>
                <span className="shrink-0 tabular-nums lining-nums text-muted-foreground">{p.valueCents ? formatMoney(Math.round(p.valueCents / 100) * 100) : "No Budget"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            No projects yet.{" "}
            <Link href="/projects/new?start=scratch" className="font-medium text-foreground underline underline-offset-4">
              Start a Project
            </Link>
          </p>
        )}
      </Card>

      {c.money ? (
        <Card title="Money">
          <dl className="grid grid-cols-3 gap-3 text-sm">
            {[
              { label: "Invoiced", value: c.money.invoicedCents },
              { label: "Paid", value: c.money.paidCents },
              { label: "Owed", value: c.money.owedCents, warn: c.money.overdueCents > 0 },
            ].map((f) => (
              <div key={f.label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{f.label}</dt>
                <dd className={cn("text-[15px] font-semibold tabular-nums lining-nums", f.warn && "text-clay")}>{formatMoney(Math.round(f.value / 100) * 100)}</dd>
              </div>
            ))}
          </dl>
          {c.money.overdueCents > 0 ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-clay">
              <CircleAlert aria-hidden className="size-3.5" strokeWidth={1.8} />
              {formatMoney(Math.round(c.money.overdueCents / 100) * 100)} overdue
            </p>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Sent invoices only, including GST.</p>
          )}
        </Card>
      ) : null}

      <Card title="Portal Access">
        {c.portal.length ? (
          <ul className="grid gap-1.5 text-sm">
            {c.portal.map((p) => (
              <li key={p.email} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{p.name}</span>
                {p.lastSeen ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs text-[var(--success)]">
                    <Check aria-hidden className="size-3.5" strokeWidth={2} />
                    Seen {relativeTime(new Date(p.lastSeen))}
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1 text-xs text-clay">
                    <Clock aria-hidden className="size-3.5" strokeWidth={1.8} />
                    Not Signed In Yet
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <KeyRound aria-hidden className="size-3.5" strokeWidth={1.7} />
            Nobody has portal access yet.
          </p>
        )}
      </Card>

      <Card title="Recent Activity" className={cn(!c.money && "xl:col-span-2")}>
        {c.activity.length ? (
          <ul className="grid gap-1.5 text-sm">
            {c.activity.map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{a.text}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{ago(a.at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
        )}
      </Card>

      <div className="flex items-center justify-end lg:col-span-2 xl:col-span-3">
        <Link href={`/clients/${c.id}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 pointer-fine:min-h-10">
          Open Full Page
          <ArrowUpRight aria-hidden className="size-4" strokeWidth={1.7} />
        </Link>
      </div>
    </div>
  );
}

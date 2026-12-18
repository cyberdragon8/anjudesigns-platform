"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm, useWatch, type FieldValues, type UseFormSetError } from "react-hook-form";
import { toast } from "sonner";
import { codeAllProjects, deleteTemplate, resetTemplate, savePreferences, saveSignature, saveStudioMail, saveTemplate, sendTestEmail } from "@/app/(app)/settings/email/actions";
import { applyServerErrors, CheckboxField, EmailField, FormError, genericFailure, PhoneField, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { Pill } from "@/components/ui/panel";
import { formatProjectCode } from "@/lib/mail/codes";
import { mergeFields } from "@/lib/mail/merge";
import { categoryLabels, type TemplateCategory } from "@/lib/mail/templates";
import { signatureSchema, studioMailSchema, templateSchema, type SignatureFormInput, type StudioMailInput, type TemplateInput } from "@/lib/validation/mail";
import { formatAuPhone } from "@/lib/validation/common";

type Result = { ok: true } | { ok: false; fieldErrors?: Record<string, string[] | undefined>; formError?: string } | null;

/** Turns a server action's answer into field errors, a form error, or success. */
function useSave<T extends FieldValues>(setError: UseFormSetError<T>, onOk: () => void) {
  const [formError, setFormError] = useState<string | null>(null);
  const handle = (result: Result) => {
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if (result.fieldErrors) applyServerErrors<T>((name, error) => setError(name, error), result.fieldErrors);
      else setFormError(result.formError ?? genericFailure);
      return;
    }
    setFormError(null);
    onOk();
  };
  return { formError, handle };
}

export function StudioMailForm({ initial, nextNumber }: { initial: StudioMailInput; nextNumber: number }) {
  const router = useRouter();
  const form = useForm<StudioMailInput>({ resolver: zodResolver(studioMailSchema), mode: "onTouched", defaultValues: initial });
  const prefix = useWatch({ control: form.control, name: "codePrefix" });
  const { formError, handle } = useSave<StudioMailInput>(form.setError, () => {
    toast.success("Email settings saved");
    router.refresh();
  });
  const submit = form.handleSubmit(async (values) => handle(await saveStudioMail(values).catch(() => null)));
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Studio email settings" className="grid gap-x-6 gap-y-1 md:grid-cols-2">
        <TextField<StudioMailInput> name="codePrefix" label="Project Code Letters" hint={/^[A-Za-z]{1,5}$/.test(prefix) ? `The next project gets ${formatProjectCode(prefix.toUpperCase(), nextNumber)}` : "One to five letters"} maxLength={5} autoComplete="off" spellCheck={false} />
        <SelectField<StudioMailInput>
          name="fromNameStyle"
          label="From Name"
          placeholder="Choose How Emails Are Signed Off"
          options={[
            { value: "designer", label: "The designer at the studio, such as Dana at Your Studio" },
            { value: "studio", label: "The studio's name" },
          ]}
        />
        <EmailField<StudioMailInput> name="fromAddress" label="Send From" hint="An address on your own domain, verified with Resend, such as projects@yourstudio.com.au" />
        <TextField<StudioMailInput> name="replyDomain" label="Reply Domain" hint="A subdomain for replies, such as reply.yourstudio.com.au" autoComplete="off" maxLength={200} spellCheck={false} />
        <div className="md:col-span-2">
          <CheckboxField<StudioMailInput> name="aiDrafts" label="Draft a Reply With AI for Each New Client or Supplier Email" />
        </div>
        <div className="md:col-span-2">
          <TextAreaField<StudioMailInput> name="voice" label="How the Studio Writes" hint="A few words AI follows when drafting, such as warm, relaxed and brief, first names, no exclamation marks" rows={2} maxLength={500} />
        </div>
        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <FormError message={formError} />
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : "Save Email Settings"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

export function CodeAllButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const result = await codeAllProjects().catch(() => null);
        setBusy(false);
        if (!result?.ok) return void toast.error(genericFailure);
        toast.success(result.count ? `${result.count} ${result.count === 1 ? "project has" : "projects have"} a code now` : "Every project already has a code");
      }}
    >
      {busy ? "Giving Projects Codes" : "Give Every Project a Code Now"}
    </Button>
  );
}

export function SignatureForm({ scope, initial }: { scope: "mine" | "studio"; initial: SignatureFormInput }) {
  const router = useRouter();
  const form = useForm<SignatureFormInput>({ resolver: zodResolver(signatureSchema), mode: "onTouched", defaultValues: { ...initial, phone: formatAuPhone(initial.phone) } });
  const { formError, handle } = useSave<SignatureFormInput>(form.setError, () => {
    toast.success("Signature saved");
    router.refresh();
  });
  const submit = form.handleSubmit(async (values) => handle(await saveSignature(scope, values).catch(() => null)));
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label={scope === "mine" ? "Your signature" : "Studio signature"} className="grid gap-x-6 gap-y-1 md:grid-cols-3">
        <TextField<SignatureFormInput> name="name" label={scope === "mine" ? "Your Name" : "Name"} hint={scope === "studio" ? "Replaced with each person's own name when used" : undefined} maxLength={120} autoComplete="off" />
        <TextField<SignatureFormInput> name="title" label="Title" maxLength={120} autoComplete="off" />
        <PhoneField<SignatureFormInput> name="phone" label="Phone" autoComplete="tel" />
        <div className="md:col-span-3">
          <TextAreaField<SignatureFormInput> name="extra" label="Anything Else" hint="Studio hours, an address or a short note. Shown under the name." rows={2} maxLength={600} />
        </div>
        <div className="md:col-span-3">
          <CheckboxField<SignatureFormInput> name="showLogo" label="Show the Studio Logo" />
        </div>
        <div className="flex flex-wrap items-center gap-3 md:col-span-3">
          <FormError message={formError} />
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : scope === "mine" ? "Save Your Signature" : "Save Studio Signature"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

export function DigestToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <label className="flex items-start gap-3 text-sm pointer-coarse:min-h-11">
      <input
        type="checkbox"
        className="mt-0.5 size-4 accent-[var(--foreground)]"
        checked={on}
        disabled={busy}
        onChange={async (e) => {
          const next = e.target.checked;
          setOn(next);
          setBusy(true);
          const result = await savePreferences({ dailyDigest: next }).catch(() => null);
          setBusy(false);
          if (!result?.ok) {
            setOn(!next);
            return void toast.error(genericFailure);
          }
          toast.success(next ? "Daily digest on" : "Daily digest off");
        }}
      />
      <span>
        <span className="font-medium">Send Me a Daily Digest</span>
        <span className="block text-muted-foreground">A short email each morning with how many new emails each project has. It never includes what they say.</span>
      </span>
    </label>
  );
}

export function TestEmailButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const result = await sendTestEmail().catch(() => null);
        setBusy(false);
        if (!result) return void toast.error(genericFailure);
        if (!result.ok) return void toast.error(result.formError);
        toast.success(`Test email sent to ${result.to}`);
      }}
    >
      {busy ? "Sending" : "Send a Test Email"}
    </Button>
  );
}

const categories = Object.entries(categoryLabels).map(([value, label]) => ({ value, label }));

export function TemplateForm({ templateId, initial, onDone }: { templateId: string | null; initial?: TemplateInput; onDone?: () => void }) {
  const router = useRouter();
  const form = useForm<TemplateInput>({ resolver: zodResolver(templateSchema), mode: "onTouched", defaultValues: initial ?? { name: "", category: "client", subject: "", body: "" } });
  const { formError, handle } = useSave<TemplateInput>(form.setError, () => {
    toast.success("Template saved");
    if (!templateId) form.reset({ name: "", category: "client", subject: "", body: "" });
    onDone?.();
    router.refresh();
  });
  const submit = form.handleSubmit(async (values) => handle(await saveTemplate(templateId, values).catch(() => null)));
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label={templateId ? "Edit template" : "New template"} className="grid gap-x-6 gap-y-1 md:grid-cols-2">
        <TextField<TemplateInput> name="name" label="Template Name" maxLength={120} autoComplete="off" />
        <SelectField<TemplateInput> name="category" label="For" placeholder="Choose Who It Is For" options={categories} />
        <div className="md:col-span-2">
          <TextField<TemplateInput> name="subject" label="Subject" maxLength={250} autoComplete="off" />
        </div>
        <div className="md:col-span-2">
          <TextAreaField<TemplateInput> name="body" label="Message" rows={9} hint="End with a sign off such as Kind regards. The signature is added when it is sent." />
        </div>
        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <FormError message={formError} />
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : templateId ? "Save Template" : "Add Template"}
          </Button>
          {onDone ? (
            <button type="button" className="text-sm underline underline-offset-4 pointer-coarse:min-h-11" onClick={onDone}>
              Cancel
            </button>
          ) : null}
        </div>
      </form>
    </FormProvider>
  );
}

export function TemplateRow({ template }: { template: { id: string; key: string | null; name: string; category: TemplateCategory; subject: string; body: string } }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  return (
    <div className="grid w-full gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{template.name}</span>
            <Pill>{categoryLabels[template.category]}</Pill>
            {template.key ? <Pill tone="slate">Built In</Pill> : null}
          </p>
          <p className="truncate text-sm text-muted-foreground">{template.subject}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className="text-sm underline underline-offset-4 pointer-coarse:min-h-11" aria-expanded={editing} onClick={() => setEditing((e) => !e)}>
            {editing ? "Close" : "Edit"}
          </button>
          {template.key ? (
            <button
              type="button"
              className="text-sm underline underline-offset-4 pointer-coarse:min-h-11"
              onClick={async () => {
                const result = await resetTemplate(template.id).catch(() => null);
                if (!result?.ok) return void toast.error(genericFailure);
                toast.success("Template reset to the original wording");
                router.refresh();
              }}
            >
              Reset
            </button>
          ) : null}
          <ConfirmInline
            label="Delete"
            ariaLabel={`Delete ${template.name}`}
            confirmLabel="Confirm Delete"
            onConfirm={async () => {
              const result = await deleteTemplate(template.id).catch(() => null);
              if (!result?.ok) return void toast.error(genericFailure);
              toast.success("Template deleted");
              router.refresh();
            }}
          />
        </div>
      </div>
      {editing ? <TemplateForm key={template.body} templateId={template.id} initial={{ name: template.name, category: template.category, subject: template.subject, body: template.body }} onDone={() => setEditing(false)} /> : null}
    </div>
  );
}

/** The merge fields a template can use, with what each one fills in. */
export function MergeFieldList() {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {Object.entries(mergeFields).map(([name, detail]) => (
        <div key={name} className="flex flex-wrap items-baseline gap-x-2">
          <dt className="font-medium">{`{${name}}`}</dt>
          <dd className="text-muted-foreground">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

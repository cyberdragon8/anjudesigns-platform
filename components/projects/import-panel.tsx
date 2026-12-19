"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { upload } from "@vercel/blob/client";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { createProjectForImport, getUploadPrefix, importPastedText, registerUpload } from "@/app/(app)/projects/actions";
import { applyServerErrors, FormError, SelectField, TextAreaField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { checkUpload, documentKinds, importTextSchema, type ImportTextInput } from "@/lib/validation/projects";
import { cn } from "@/lib/utils";

const failure = "That could not be imported. Check your connection and try again.";
const cleanName = (name: string) => name.replace(/[^\w.\- ]+/g, "").trim().replace(/\s+/g, "-").slice(-120) || "document";

// Upload or paste a client document. A project is created first when there is not one yet.
export function ImportPanel({ projectId }: { projectId: string | null }) {
  const router = useRouter();
  const fileId = useId();
  const [mode, setMode] = useState<"upload" | "paste">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const form = useForm<ImportTextInput>({ resolver: zodResolver(importTextSchema), mode: "onTouched", defaultValues: { kind: "proposal", text: "" } });
  const busy = progress !== null || form.formState.isSubmitting;

  const review = (project: string, document: string) => {
    router.push(`/projects/${project}/documents/${document}`);
    router.refresh();
  };

  async function submitUpload() {
    setFormError(null);
    if (!(await form.trigger("kind"))) return;
    if (!file) return setFileError("Choose a file to upload");
    const problem = checkUpload(file);
    if (problem) return setFileError(problem);

    try {
      setProgress("Preparing");
      const target = projectId ? await getUploadPrefix(projectId) : await createProjectForImport();
      if (!target.ok) return setFormError(target.formError);
      setProgress("Uploading");
      const blob = await upload(`${target.uploadPrefix}${cleanName(file.name)}`, file, {
        access: "private",
        handleUploadUrl: "/api/uploads",
        clientPayload: target.projectId,
        contentType: file.type,
        onUploadProgress: ({ percentage }) => setProgress(`Uploading ${Math.round(percentage)}%`),
      });
      setProgress("Saving");
      const result = await registerUpload({ projectId: target.projectId, kind: form.getValues("kind"), pathname: blob.pathname, filename: file.name, contentType: file.type, sizeBytes: file.size });
      if (!result.ok) return setFormError(result.formError);
      review(result.projectId, result.documentId);
    } catch {
      setFormError(failure);
    } finally {
      setProgress(null);
    }
  }

  const submitPaste = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await importPastedText(projectId, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<ImportTextInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      review(result.projectId, result.documentId);
    } catch {
      setFormError(failure);
    }
  });

  return (
    <FormProvider {...form}>
      <form
        noValidate
        aria-label="Import a document"
        className="grid max-w-2xl gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === "upload") void submitUpload();
          else void submitPaste();
        }}
      >
        <div className="sm:max-w-xs">
          <SelectField<ImportTextInput> name="kind" label="Document Type" tip="import.kind" placeholder="Choose a type" options={documentKinds} />
        </div>

        <div role="tablist" aria-label="How to add the document" className="inline-flex gap-1 justify-self-start rounded-full bg-muted p-1">
          {(["upload", "paste"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              className={cn("h-11 rounded-full px-4 text-sm transition-colors pointer-fine:h-9", mode === m ? "bg-card font-semibold text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
              onClick={() => {
                setMode(m);
                setFormError(null);
              }}
            >
              {m === "upload" ? "Upload a File" : "Paste Text"}
            </button>
          ))}
        </div>

        {mode === "upload" ? (
          <div className="grid gap-1.5">
            <Label htmlFor={fileId}>File</Label>
            <input
              ref={fileInput}
              id={fileId}
              type="file"
              accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
              aria-invalid={fileError ? true : undefined}
              aria-describedby={fileError ? `${fileId}-error` : `${fileId}-hint`}
              className="block w-full rounded-xl border border-dashed border-foreground/20 bg-background/60 p-3 text-sm file:mr-4 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-medium file:text-primary-foreground aria-invalid:border-destructive"
              onChange={(e) => {
                const chosen = e.target.files?.[0] ?? null;
                setFile(chosen);
                setFileError(chosen ? checkUpload(chosen) : null);
              }}
            />
            {fileError ? (
              <p id={`${fileId}-error`} role="alert" className="text-sm font-medium text-destructive">
                {fileError}
              </p>
            ) : (
              <p id={`${fileId}-hint`} className="text-sm text-muted-foreground">
                PDF, Word (.docx) or text, up to 25 MB
              </p>
            )}
          </div>
        ) : (
          <TextAreaField<ImportTextInput> name="text" label="Document Text" rows={8} className="min-h-44" hint="Paste the proposal, specification or email from your client" />
        )}

        <FormError message={formError} />
        <div className="flex items-center gap-4">
          <Button type="submit" disabled={busy}>
            {busy ? (progress ?? "Sending") : "Read This Document"}
          </Button>
          {busy ? (
            <p role="status" className="text-sm text-muted-foreground">
              Keep this page open until the upload finishes.
            </p>
          ) : null}
        </div>
      </form>
    </FormProvider>
  );
}

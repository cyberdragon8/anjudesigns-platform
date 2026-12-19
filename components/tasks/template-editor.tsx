"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { deleteTemplate } from "@/app/(app)/settings/project-templates/actions";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { failureText, fieldError } from "./task-bits";

/** Removes a template from the list, after asking once more. */
export function RemoveTemplate({ templateId, name }: { templateId: string; name: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <ConfirmInline
        label="Remove"
        ariaLabel={`Remove the template ${name}`}
        confirmLabel="Remove the Template"
        keepLabel="Keep the Template"
        message="Projects already started from it keep their tasks."
        onConfirm={async () => {
          const result = await deleteTemplate(templateId).catch(() => null);
          if (!result || !result.ok) return setError(failureText(result));
          toast.success("Template removed");
          router.refresh();
        }}
      />
      {error ? (
        <p role="alert" className={fieldError}>
          {error}
        </p>
      ) : null}
    </>
  );
}

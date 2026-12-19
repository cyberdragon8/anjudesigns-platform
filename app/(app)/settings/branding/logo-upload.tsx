"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { HelpTip } from "@/components/help-tip";

const types = ["image/png", "image/jpeg", "image/webp"];

// Uploads a replacement logo as soon as a valid file is chosen.
export function LogoUpload({ which, label }: { which: "light" | "dark"; label: string }) {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid gap-1.5">
      <div className="flex min-h-6 items-center gap-1.5">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <HelpTip tip="branding.upload" />
      </div>
      <input
        id={id}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        disabled={busy}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-msg`}
        className="block w-full rounded-lg border border-dashed border-foreground/20 bg-background/60 p-1.5 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-4 file:py-1.5 file:text-sm file:font-medium file:text-primary-foreground aria-invalid:border-destructive"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (!types.includes(file.type)) return setError("Upload a PNG, JPG or WebP");
          if (file.size > 2 * 1024 * 1024) return setError("The logo must be under 2 MB");
          if (file.size === 0) return setError("That file is empty");
          setError(null);
          setBusy(true);
          const body = new FormData();
          body.set("file", file);
          body.set("which", which);
          const response = await fetch("/api/branding/logo", { method: "POST", body }).catch(() => null);
          setBusy(false);
          if (!response?.ok) return setError((await response?.json().catch(() => null))?.error ?? "The logo could not be uploaded. Try again.");
          toast.success("Logo replaced");
          router.refresh();
        }}
      />
      <div className="min-h-5">
        <p id={`${id}-msg`} role={error ? "alert" : "status"} className={error ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
          {error ?? (busy ? "Uploading" : "")}
        </p>
      </div>
    </div>
  );
}

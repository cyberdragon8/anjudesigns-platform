"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setProjectDesigner } from "@/app/(app)/projects/designer-actions";

/** The designer in charge of the project, changed in place from the project header. */
export function DesignerPicker({ projectId, value, designers }: { projectId: string; value: string | null; designers: { id: string; name: string }[] }) {
  const router = useRouter();
  const [current, setCurrent] = useState(value ?? "");
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Assigned Designer"
      className="-ml-1 h-6 max-w-48 cursor-pointer rounded-md border-0 bg-transparent py-0 pl-1 pr-6 text-sm font-medium hover:bg-muted disabled:opacity-60 pointer-coarse:h-11"
      value={current}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value;
        const before = current;
        setCurrent(next);
        start(async () => {
          const result = await setProjectDesigner(projectId, next || null).catch(() => null);
          if (!result?.ok) {
            setCurrent(before);
            return void toast.error(result?.formError ?? "That did not save. Check your connection and try again.");
          }
          toast.success(result.name ? `${result.name} is now the designer` : "No designer assigned");
          router.refresh();
        });
      }}
    >
      <option value="">Unassigned</option>
      {designers.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </select>
  );
}

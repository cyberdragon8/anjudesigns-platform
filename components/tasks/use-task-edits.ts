"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import type { TaskView } from "@/lib/tasks/model";
import { failureText } from "./task-bits";

type Patches = Record<string, Partial<TaskView>>;
type Result = { ok: boolean; formError?: string; fieldErrors?: Record<string, string[] | undefined> };

/**
 * Shows a change to a task straight away, saves it, then reloads the page's data. The change is kept on top of
 * the tasks the server sent and is dropped as soon as the server sends new ones. If saving fails the change is
 * taken back and the reason is given.
 */
export function useTaskEdits(tasks: TaskView[]) {
  const router = useRouter();
  const [local, setLocal] = useState<{ base: TaskView[]; map: Patches }>({ base: tasks, map: {} });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(0);
  const map = local.base === tasks ? local.map : null;
  const view = useMemo(() => (map ? tasks.map((t) => (map[t.id] ? { ...t, ...map[t.id] } : t)) : tasks), [tasks, map]);

  /** Shows changes without saving them, for a drag still under way. */
  // Two quick changes to the same task are both kept: a later change is laid over the earlier one, field by field.
  const preview = useCallback(
    (patches: Patches) =>
      setLocal((prev) => {
        const map: Patches = { ...(prev.base === tasks ? prev.map : {}) };
        for (const [id, change] of Object.entries(patches)) map[id] = { ...map[id], ...change };
        return { base: tasks, map };
      }),
    [tasks],
  );
  const drop = useCallback((ids: string[]) => setLocal((prev) => ({ base: prev.base, map: Object.fromEntries(Object.entries(prev.map).filter(([id]) => !ids.includes(id))) })), []);

  const save = useCallback(
    async (patches: Patches, action: () => Promise<Result>): Promise<boolean> => {
      setError(null);
      preview(patches);
      setBusy((n) => n + 1);
      const result = await action().catch(() => null);
      setBusy((n) => n - 1);
      if (!result || !result.ok) {
        drop(Object.keys(patches));
        setError(failureText(result));
        return false;
      }
      router.refresh();
      return true;
    },
    [preview, drop, router],
  );

  return { view, save, preview, drop, error, setError, busy: busy > 0 };
}

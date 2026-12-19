"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { chooseRoomScheme, proposeRoomSchemes, renderSchemeAgain, repickScheme, schemeProgress, setPieceLock, swapPiece } from "@/app/(app)/projects/scheme-actions";
import { FormError } from "@/components/form/field";
import { HelpTip } from "@/components/help-tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pollDelay, RENDERING, STARTING, stateSignature, stillWorking, type SchemeState } from "@/lib/schemes/compare";
import { cn } from "@/lib/utils";
import { steerSchema } from "@/lib/validation/schemes";

const failure = "That did not work. Check your connection and try again.";

// ----- Live progress -----

const LiveSchemes = createContext<Record<string, SchemeState>>({});
// Polling gives up after this long. A job that has not finished by then has stopped, and the page says so on reload.
const GIVE_UP_MS = 20 * 60 * 1000;

/**
 * While any of the given schemes is being proposed, re-picked or rendered, asks the server where each is up to:
 * every 2 seconds for the first minute, then every 6, and stops once they have all settled. The progress lines
 * update in place. The page itself is only refreshed when a scheme's status changes, for example when it is ready.
 */
export function SchemeProgressProvider({ projectId, schemes, children }: { projectId: string; schemes: SchemeState[]; children: ReactNode }) {
  const router = useRouter();
  const serverSig = stateSignature(schemes);
  const ids = schemes.map((s) => s.id).join(",");
  const watch = schemes.some(stillWorking);
  const [polled, setPolled] = useState<{ sig: string; states: SchemeState[] } | null>(null);

  useEffect(() => {
    if (!watch || !ids) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let refreshedFor: string | null = null;
    const started = Date.now();
    const next = () => {
      const elapsed = Date.now() - started;
      if (!stopped && elapsed < GIVE_UP_MS) timer = setTimeout(tick, pollDelay(elapsed));
    };
    const tick = async () => {
      if (stopped) return;
      if (document.hidden) return next();
      const result = await schemeProgress(projectId, ids.split(",")).catch(() => null);
      if (stopped) return;
      if (result?.ok) {
        setPolled({ sig: serverSig, states: result.schemes });
        const sig = stateSignature(result.schemes);
        if (sig !== serverSig && sig !== refreshedFor) {
          refreshedFor = sig;
          router.refresh();
        }
        // Settled, and the page already shows it.
        if (!result.schemes.some(stillWorking) && sig === serverSig) return;
      }
      next();
    };
    next();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [projectId, ids, serverSig, watch, router]);

  // What the server rendered, updated by the latest poll made since.
  const live: Record<string, SchemeState> = {};
  for (const s of schemes) live[s.id] = s;
  if (polled?.sig === serverSig) for (const s of polled.states) live[s.id] = s;
  return <LiveSchemes.Provider value={live}>{children}</LiveSchemes.Provider>;
}

/** The progress line for one scheme and a thin moving bar, shown while it is being worked on. */
export function SchemeProgress({ schemeId, initial, className }: { schemeId: string; initial: Omit<SchemeState, "id">; className?: string }) {
  const state = useContext(LiveSchemes)[schemeId] ?? { id: schemeId, ...initial };
  if (!stillWorking(state)) return null;
  const text = state.progress ?? (state.rendering ? RENDERING : STARTING);
  return (
    <div className={cn("w-full max-w-xs rounded-xl bg-card/95 p-4 text-left shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] backdrop-blur", className)}>
      <p className="eyebrow">{state.status === "proposing" ? "Working on It" : "Rendering"}</p>
      <p role="status" aria-live="polite" className="mt-1.5 text-[15px] leading-snug text-foreground">
        {text}
      </p>
      <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
        <div className="progress-slide h-full w-2/5 rounded-full bg-brand" />
      </div>
    </div>
  );
}

type Result = { ok: true } | { ok: false; formError?: string; fieldErrors?: Record<string, string[] | undefined> } | null;
const errorOf = (r: Result) => (!r ? failure : r.ok ? null : (r.formError ?? r.fieldErrors?.steer?.[0] ?? "Check the field above and try again."));

function SteerForm({ label, hint, button, busyText, onSubmit }: { label: string; hint: string; button: string; busyText: string; onSubmit: (steer: string) => Promise<Result> }) {
  const field = useId();
  const [steer, setSteer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checked = steerSchema.safeParse({ steer });
  const tooLong = checked.success ? null : (checked.error.issues[0]?.message ?? "Keep this under 300 characters");
  return (
    <form
      noValidate
      aria-label={button}
      className="grid max-w-2xl gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (tooLong) return;
        setBusy(true);
        setError(null);
        const result = await onSubmit(steer).catch(() => null);
        setBusy(false);
        const message = errorOf(result);
        if (message) return setError(message);
        setSteer("");
      }}
    >
      <div className="grid gap-1.5">
        <div className="flex min-h-6 items-center gap-1.5">
          <Label htmlFor={field}>{label}</Label>
          <HelpTip tip="schemes.steer" />
        </div>
        <Input id={field} value={steer} maxLength={300} onChange={(e) => setSteer(e.target.value)} aria-invalid={tooLong ? true : undefined} aria-describedby={`${field}-msg`} className="bg-card" />
        <p id={`${field}-msg`} role={tooLong ? "alert" : undefined} className={tooLong ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
          {tooLong ?? hint}
        </p>
      </div>
      <FormError message={error} />
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? busyText : button}
        </Button>
      </div>
    </form>
  );
}

export function ProposeSchemes({ projectId, roomId, again }: { projectId: string; roomId: string; again: boolean }) {
  const router = useRouter();
  return (
    <SteerForm
      label="Anything to Steer the Schemes"
      hint="Optional. For example, keep it light and coastal, or use the client's existing oak dining table"
      button={again ? "Propose New Schemes" : "Propose Schemes"}
      busyText="Starting"
      onSubmit={async (steer) => {
        const result = await proposeRoomSchemes(projectId, roomId, { steer });
        if (result.ok) {
          toast.success("Proposing three schemes. This takes a few minutes.");
          router.refresh();
        }
        return result;
      }}
    />
  );
}

export function RepickScheme({ projectId, schemeId }: { projectId: string; schemeId: string }) {
  const router = useRouter();
  return (
    <SteerForm
      label="What Should Change"
      hint="Optional. For example, warmer timbers, or bring the total down. Locked pieces stay as they are"
      button="Re-pick Unlocked Pieces"
      busyText="Starting"
      onSubmit={async (steer) => {
        const result = await repickScheme(projectId, schemeId, { steer });
        if (result.ok) {
          toast.success("Re-picking. This takes a minute or two.");
          router.refresh();
        }
        return result;
      }}
    />
  );
}

function ActionButton({ label, busyLabel, run, variant = "default", done, className }: { label: string; busyLabel: string; run: () => Promise<Result>; variant?: "default" | "outline"; done: string; className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      disabled={busy}
      className={className}
      onClick={async () => {
        setBusy(true);
        const result = await run().catch(() => null);
        setBusy(false);
        const message = errorOf(result);
        if (message) return void toast.error(message);
        toast.success(done);
        router.refresh();
      }}
    >
      {busy ? busyLabel : label}
    </Button>
  );
}

export function ChooseScheme({ projectId, schemeId, chosen, className }: { projectId: string; schemeId: string; chosen: boolean; className?: string }) {
  return <ActionButton className={className} label={chosen ? "Update the Schedule" : "Choose This Scheme"} busyLabel="Saving" done="Scheme copied to the room's selections" run={() => chooseRoomScheme(projectId, schemeId)} />;
}

export function RenderAgain({ projectId, schemeId, variant = "outline" }: { projectId: string; schemeId: string; variant?: "default" | "outline" }) {
  return <ActionButton label="Render Again" busyLabel="Starting" variant={variant} done="Render started" run={() => renderSchemeAgain(projectId, schemeId)} />;
}

export function LockPiece({ projectId, schemeId, pieceId, locked, name }: { projectId: string; schemeId: string; pieceId: string; locked: boolean; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={locked}
      aria-label={`${locked ? "Unlock" : "Lock"} ${name}`}
      className="text-sm underline underline-offset-4 disabled:opacity-50"
      onClick={async () => {
        setBusy(true);
        const result = await setPieceLock(projectId, schemeId, pieceId, !locked).catch(() => null);
        setBusy(false);
        const message = errorOf(result);
        if (message) return void toast.error(message);
        router.refresh();
      }}
    >
      {locked ? "Unlock" : "Lock"}
    </button>
  );
}

export function SwapPiece({ projectId, schemeId, pieceId, variantId, productName }: { projectId: string; schemeId: string; pieceId: string; variantId: string; productName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      aria-label={`Use ${productName}`}
      onClick={async () => {
        setBusy(true);
        const result = await swapPiece(projectId, schemeId, pieceId, variantId).catch(() => null);
        setBusy(false);
        const message = errorOf(result);
        if (message) return void toast.error(message);
        toast.success(result && result.ok && "wasChosen" in result && result.wasChosen ? "Swapped. Choose the scheme again to update the selections." : "Swapped");
        router.refresh();
      }}
    >
      {busy ? "Swapping" : "Use This"}
    </Button>
  );
}

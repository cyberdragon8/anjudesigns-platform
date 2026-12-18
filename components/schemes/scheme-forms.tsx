"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { chooseRoomScheme, proposeRoomSchemes, renderSchemeAgain, repickScheme, setPieceLock, swapPiece } from "@/app/(app)/projects/scheme-actions";
import { FormError } from "@/components/form/field";
import { HelpTip } from "@/components/help-tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const failure = "That did not work. Check your connection and try again.";

// Refreshes the page every few seconds while schemes or their renders are being made.
export function SchemeWatcher() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

type Result = { ok: true } | { ok: false; formError?: string; fieldErrors?: Record<string, string[] | undefined> } | null;
const errorOf = (r: Result) => (!r ? failure : r.ok ? null : (r.formError ?? r.fieldErrors?.steer?.[0] ?? "Check the field above and try again."));

function SteerForm({ label, hint, button, busyText, onSubmit }: { label: string; hint: string; button: string; busyText: string; onSubmit: (steer: string) => Promise<Result> }) {
  const field = useId();
  const [steer, setSteer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tooLong = steer.length > 300 ? "Keep this under 300 characters" : null;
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

function ActionButton({ label, busyLabel, run, variant = "default", done }: { label: string; busyLabel: string; run: () => Promise<Result>; variant?: "default" | "outline"; done: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      disabled={busy}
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

export function ChooseScheme({ projectId, schemeId, chosen }: { projectId: string; schemeId: string; chosen: boolean }) {
  return <ActionButton label={chosen ? "Update the Schedule" : "Choose This Scheme"} busyLabel="Saving" done="Scheme copied to the room's selections" run={() => chooseRoomScheme(projectId, schemeId)} />;
}

export function RenderAgain({ projectId, schemeId }: { projectId: string; schemeId: string }) {
  return <ActionButton label="Render Again" busyLabel="Starting" variant="outline" done="Render started" run={() => renderSchemeAgain(projectId, schemeId)} />;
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

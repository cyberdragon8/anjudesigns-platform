"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { joinLiveSession, type JoinProblem } from "@/app/present/live/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normaliseCode } from "@/lib/presentations/live";

const messages: Record<JoinProblem, string> = {
  invalid: "Enter the 6 digit code shown on your designer's screen.",
  "not-found": "No live presentation has that code. Check the code on your designer's screen, or it may have ended.",
  "no-access": "You do not have access to this presentation yet. Sign in with the email your designer invited, or open the private link they sent you, then scan the code again.",
  busy: "Too many tries. Wait a few minutes and try again.",
};

export function JoinForm({ initialCode }: { initialCode: string }) {
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<JoinProblem | null>(null);
  const [failed, setFailed] = useState(false);

  async function join(value: string) {
    setFailed(false);
    if (!normaliseCode(value)) return setProblem("invalid");
    setProblem(null);
    setBusy(true);
    const result = await joinLiveSession(value).catch(() => null);
    if (!result) {
      setBusy(false);
      return setFailed(true);
    }
    if (!result.ok) {
      setBusy(false);
      return setProblem(result.reason);
    }
    router.replace(`/present/live/${result.sessionId}`);
  }

  // Scanning the QR code opens this page with the code filled in, so it joins straight away.
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || !normaliseCode(initialCode)) return;
    tried.current = true;
    void join(initialCode);
    // Runs once, for the code in the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const message = failed ? "Something went wrong joining. Check your connection and try again." : problem ? messages[problem] : null;
  return (
    <>
      <h1 className="text-[2.75rem] leading-[1.02] sm:text-6xl">Follow a Live Presentation</h1>
      <p className="mt-5 text-lg leading-relaxed text-muted-foreground">Enter the code on your designer&apos;s screen. Your phone will follow along as they present, and you can approve or ask for changes as you go.</p>
      <form
        noValidate
        aria-label="Join a live presentation"
        className="mt-10 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void join(code);
        }}
      >
        <label htmlFor={id} className="text-sm font-medium">
          Join Code
        </label>
        <Input
          id={id}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={12}
          placeholder="000 000"
          aria-invalid={message ? true : undefined}
          aria-describedby={`${id}-msg`}
          className="h-14 bg-card text-center text-3xl font-semibold tracking-[0.3em] placeholder:tracking-[0.3em]"
        />
        <div className="min-h-6">
          {message ? (
            <p id={`${id}-msg`} role="alert" className="text-sm font-medium text-destructive">
              {message}
            </p>
          ) : null}
        </div>
        <div>
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? "Joining" : "Join"}
          </Button>
        </div>
      </form>
      {problem === "no-access" ? (
        <a href="/sign-in" className="mt-6 inline-flex min-h-11 items-center text-sm underline underline-offset-4">
          Sign In
        </a>
      ) : null}
    </>
  );
}

import { asc, eq } from "drizzle-orm";
import { AlertTriangle, Check } from "lucide-react";
import type { Metadata } from "next";
import { PasskeyManager } from "@/components/security/passkey-manager";
import { PageHeader } from "@/components/shell/page-header";
import { SessionList } from "@/components/team/session-list";
import { SignInHistory } from "@/components/team/sign-in-history";
import { Panel, Pill } from "@/components/ui/panel";
import { roleLabels } from "@/lib/auth/permissions";
import { getCurrentSessionId, requireContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { passkeys, users } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";
import { loadActiveSessions, loadSignInHistory } from "@/lib/team/queries";
import { sessionRow, signInRow } from "@/lib/team/view";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Security" };

// Each person manages their own passkeys here. Nothing on this screen belongs to the studio.
export default async function SecurityPage() {
  const ctx = await requireContext();
  const [rows, history, devices, currentSessionId, [me]] = await Promise.all([
    db.select({ id: passkeys.id, name: passkeys.name, createdAt: passkeys.createdAt, backedUp: passkeys.backedUp }).from(passkeys).where(eq(passkeys.userId, ctx.user.id)).orderBy(asc(passkeys.createdAt)),
    loadSignInHistory(ctx.user.id, 50),
    loadActiveSessions(ctx.user.id),
    getCurrentSessionId(),
    db.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, ctx.user.id)).limit(1),
  ]);
  const now = new Date();
  const monthAgo = daysBefore(now, 30);
  const recent = history.filter((e) => e.at >= monthAgo);
  const signIns = recent.filter((e) => e.success).length;
  const failed = recent.filter((e) => !e.success).length;
  const last = history.find((e) => e.success);
  const lastRow = last ? signInRow(last, now) : null;
  const initials = ctx.user.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const checks = [
    { ok: true, title: "Email codes are on", text: "You can always sign in with a code to your email." },
    { ok: rows.length > 0, title: rows.length ? "Passkey added" : "Add a passkey", text: rows.length ? "Sign in with your face, fingerprint or device PIN." : "Faster and safer than waiting for a code.", href: "#passkeys" },
    { ok: devices.length <= 3, title: `${devices.length} ${devices.length === 1 ? "device" : "devices"} signed in`, text: devices.length <= 3 ? "Sign out any you do not recognise." : "Check the list and sign out old devices.", href: "#devices" },
    { ok: failed === 0, title: failed ? `${failed} failed ${failed === 1 ? "attempt" : "attempts"} this month` : "No failed attempts this month", text: failed ? "Someone typed a wrong code for your email." : "Nobody has tried a wrong code.", href: "#history" },
  ];
  const score = checks.filter((c) => c.ok).length;

  const facts = [
    { label: "Last Sign In", value: lastRow ? lastRow.ago : "Not recorded" },
    { label: "Device", value: lastRow ? lastRow.device : "Not recorded" },
    { label: "Location", value: lastRow ? lastRow.location : "Not recorded" },
    { label: "Signed-In Devices", value: String(devices.length) },
    { label: "Sign Ins, 30 Days", value: String(signIns) },
    { label: "Failed, 30 Days", value: String(failed), warn: failed > 0 },
  ];

  return (
    <>
      <PageHeader title="Security" intro="Your account, how you sign in, and everywhere you are signed in." route="/settings/security" />

      <div className="rise grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <header className="rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
          <div className="flex items-center gap-4">
            <span aria-hidden className="avatar flex size-14 shrink-0 items-center justify-center rounded-full font-heading text-xl text-white">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate font-heading text-3xl leading-tight">{ctx.user.name}</p>
              <p className="truncate text-sm text-muted-foreground">
                {ctx.user.email}, {roleLabels[ctx.role]} at {ctx.studio.name}
                {me?.createdAt ? `, member since ${formatTimestamp(me.createdAt)}` : ""}
              </p>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/70 ring-1 ring-border/70 sm:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label} className="bg-background/60 px-4 py-3">
                <dt className="text-xs text-muted-foreground">{f.label}</dt>
                <dd className={cn("mt-0.5 truncate text-[15px] font-medium", f.warn && "text-destructive")}>{f.value}</dd>
              </div>
            ))}
          </dl>
        </header>

        <section aria-label="Security checklist" className="rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-heading text-[1.4rem] leading-none">Security Checklist</h2>
            <span className={cn("text-sm font-medium", score === checks.length ? "text-sage" : "text-ochre")}>
              {score} of {checks.length}
            </span>
          </div>
          <ul className="mt-4 grid gap-2">
            {checks.map((c) => (
              <li key={c.title}>
                <a href={c.href ?? "#"} className={cn("flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors", c.href ? "hover:bg-muted" : "pointer-events-none")}>
                  <span aria-hidden className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full", c.ok ? "bg-sage/15 text-sage" : "bg-ochre/15 text-ochre")}>
                    {c.ok ? <Check className="size-3.5" strokeWidth={2.4} /> : <AlertTriangle className="size-3.5" strokeWidth={2} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{c.title}</span>
                    <span className="block text-xs text-muted-foreground">{c.text}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-6">
          <section className="rise scroll-mt-6" aria-label="Your sign-in history" id="history">
            <Panel
              as="div"
              flush
              className="overflow-hidden"
              title="Your Sign-In History"
              description="Every sign in and failed attempt, with the device, browser and approximate place. If you do not recognise one, sign that device out and add a passkey."
            >
              <SignInHistory rows={history.map((e) => signInRow(e, now))} label="Your sign-in history" />
            </Panel>
          </section>

          <section className="rise scroll-mt-6" aria-label="Your signed-in devices" id="devices">
            <Panel as="div" flush className="overflow-hidden" title="Signed-In Devices" description="Everywhere you are signed in now. To sign out of the device you are using, use Sign Out in the account menu.">
              <SessionList rows={devices.map((s) => sessionRow(s, currentSessionId, now))} label="Your signed-in devices" />
            </Panel>
          </section>
        </div>

        <div className="grid min-w-0 gap-6 xl:sticky xl:top-6">
          <section className="rise" aria-label="Email codes">
            <Panel as="div" title="Email Codes" action={<Pill tone="sage">Always On</Pill>}>
              <p className="text-sm text-muted-foreground">
                A one time code is sent to <span className="font-medium text-foreground">{ctx.user.email}</span>. This cannot be turned off, so you are never locked out if you lose a device.
              </p>
            </Panel>
          </section>

          <section className="rise scroll-mt-6" aria-label="Passkeys" id="passkeys">
            <Panel
              as="div"
              title="Passkeys"
              action={<Pill tone={rows.length ? "sage" : "ochre"}>{rows.length ? `${rows.length} Added` : "None Yet"}</Pill>}
              description="Sign in with your fingerprint, face or device PIN. Passkeys are kept by your device or password manager and cannot be guessed or phished."
            >
              <PasskeyManager passkeys={rows.map((p, i) => ({ id: p.id, name: p.name?.trim() || `Passkey ${i + 1}`, added: p.createdAt ? formatTimestamp(p.createdAt) : null, synced: p.backedUp }))} />
            </Panel>
          </section>
        </div>
      </div>
    </>
  );
}

function daysBefore(now: Date, days: number) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

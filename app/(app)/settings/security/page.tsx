import { asc, eq } from "drizzle-orm";
import { CircleAlert, History, KeyRound, MonitorSmartphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FigureGrid, FigureTile } from "@/components/finance/ui";
import { SectionTabs } from "@/components/section/section-tabs";
import { PasskeyManager } from "@/components/security/passkey-manager";
import { SettingsCard } from "@/components/settings/kit";
import { SettingsHeader, SettingsPage } from "@/components/settings/page-parts";
import { StatusLabel } from "@/components/settings/status-label";
import { SessionList } from "@/components/team/session-list";
import { SignInHistory } from "@/components/team/sign-in-history";
import { roleLabels } from "@/lib/auth/permissions";
import { getCurrentSessionId, requireContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { passkeys, users } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";
import { loadActiveSessions, loadSignInHistory } from "@/lib/team/queries";
import { sessionRow, signInRow } from "@/lib/team/view";
import { SignOutOthers } from "./sign-out-others";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "My Security" };

const tabs = ["methods", "devices", "history"] as const;
type Tab = (typeof tabs)[number];
const tabHref = (tab: Tab, page?: number) => (tab === "methods" ? "/settings/security" : `/settings/security?tab=${tab}${page && page > 1 ? `&page=${page}` : ""}`);
// Sign ins shown on each page of the history.
const PER = 10;

const primaryLink = "inline-flex h-10 shrink-0 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85 pointer-coarse:h-11";
const pageLink = "inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 pointer-fine:min-h-0";

// Each person manages how they sign in here. Nothing on this screen belongs to the studio.
export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const [ctx, params] = await Promise.all([requireContext(), searchParams]);
  const tab: Tab = tabs.includes(params.tab as Tab) ? (params.tab as Tab) : "methods";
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
  const lastPasskey = history.find((e) => e.success && e.method === "passkey");
  const initials = ctx.user.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // The same four checks as before: email codes are always on, a passkey, few devices, no failed attempts. Together
  // they make the score, and the first one missing becomes the one recommendation.
  const checks: { ok: boolean; title?: string; text?: string; action?: string; href?: string }[] = [
    { ok: true },
    { ok: rows.length > 0, title: "Add a Passkey", text: "faster and safer than waiting for a code.", action: "Add Passkey", href: `${tabHref("methods")}#add-passkey` },
    { ok: devices.length <= 3, title: "Check Your Devices", text: `you are signed in on ${devices.length} devices. Sign out any you do not use.`, action: "Review Devices", href: tabHref("devices") },
    { ok: failed === 0, title: failed === 1 ? "1 Failed Attempt This Month" : `${failed} Failed Attempts This Month`, text: "someone typed a wrong code for your email.", action: "See Sign-In History", href: tabHref("history") },
  ];
  const score = checks.filter((c) => c.ok).length;
  const missing = checks.find((c) => !c.ok);

  const pages = Math.max(1, Math.ceil(history.length / PER));
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1));
  const shown = history.slice((page - 1) * PER, page * PER);
  const others = devices.filter((d) => d.id !== currentSessionId).map((d) => d.id);

  return (
    <SettingsPage>
      <SettingsHeader title="My Security" intro="How you sign in, and everywhere you are signed in." route="/settings/security" />

      <p className="rise -mt-2 mb-6 flex min-w-0 items-center gap-3 text-sm">
        <span aria-hidden className="avatar flex size-9 shrink-0 items-center justify-center rounded-full text-[13px] font-medium text-white">
          {initials}
        </span>
        <span className="min-w-0">
          <span className="font-medium">{ctx.user.name}</span>
          <span className="text-muted-foreground">
            , {ctx.user.email}, {roleLabels[ctx.role]} at {ctx.studio.name}
            {me?.createdAt ? `, since ${formatTimestamp(me.createdAt)}` : ""}
          </span>
        </span>
      </p>

      <section className="rise" aria-label="Security summary">
        <FigureGrid className="lg:grid-cols-4">
          <FigureTile
            compact
            label="Security Score"
            value={`${score} of ${checks.length}`}
            sub={
              score === checks.length ? (
                <StatusLabel tone="good" className="text-xs">All Done</StatusLabel>
              ) : (
                <StatusLabel tone="attention" className="text-xs">
                  {checks.length - score === 1 ? "1 Thing to Do" : `${checks.length - score} Things to Do`}
                </StatusLabel>
              )
            }
          />
          <FigureTile compact label="Signed-In Devices" value={String(devices.length)} sub={devices.length === 1 ? "Only this device" : "Including this one"} />
          <FigureTile compact label="Sign Ins, Last 30 Days" value={String(signIns)} sub="With a code or a passkey" />
          <FigureTile compact label="Failed Attempts, Last 30 Days" value={failed ? <span className="text-clay">{failed}</span> : "0"} sub={failed ? "Wrong codes typed for your email" : "Nobody has tried a wrong code"} />
        </FigureGrid>
      </section>

      {missing?.href ? (
        <section aria-label="Recommendation" className="rise mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl bg-card px-5 py-4 ring-1 ring-foreground/[0.06] sm:px-6">
          <p className="flex min-w-0 items-start gap-3 text-sm">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-clay" strokeWidth={2} />
            <span>
              <span className="font-medium">{missing.title}:</span> <span className="text-muted-foreground">{missing.text}</span>
            </span>
          </p>
          <Link href={missing.href} className={primaryLink}>
            {missing.action}
          </Link>
        </section>
      ) : null}

      <SectionTabs
        label="My security"
        current={tab}
        sticky={false}
        className="mt-8"
        items={[
          { key: "methods", label: "Sign In Methods", href: tabHref("methods"), icon: <KeyRound /> },
          { key: "devices", label: "Devices", href: tabHref("devices"), icon: <MonitorSmartphone />, count: devices.length },
          { key: "history", label: "Sign-In History", href: tabHref("history"), icon: <History /> },
        ]}
      />

      <div className="mt-6 grid max-w-3xl gap-6">
        {tab === "methods" ? (
          <>
            <SettingsCard title="Email Codes" line={`A one time code to ${ctx.user.email}.`} status={{ tone: "good", text: "Always On" }} explain={<p>Email codes cannot be turned off, so you can always sign in, even if you lose every device with a passkey.</p>} />

            <SettingsCard
              id="passkeys"
              guide="security.passkeys"
              title="Passkeys"
              line="Sign in with your fingerprint, face or device PIN."
              status={rows.length ? { tone: "good", text: rows.length === 1 ? "1 Passkey" : `${rows.length} Passkeys` } : { tone: "attention", text: "Not Set Up" }}
              explain={<p>A passkey lives on your device and cannot be guessed or phished. Add one on each computer or phone you use, or use one that syncs, such as iCloud Keychain or Google Password Manager.</p>}
            >
              <PasskeyManager
                lastUsed={lastPasskey ? formatTimestamp(lastPasskey.at) : null}
                passkeys={rows.map((p, i) => ({ id: p.id, name: p.name?.trim() || `Passkey ${i + 1}`, added: p.createdAt ? formatTimestamp(p.createdAt) : null, synced: p.backedUp }))}
              />
            </SettingsCard>
          </>
        ) : null}

        {tab === "devices" ? (
          <SettingsCard title="Signed-In Devices" line="Everywhere you are signed in now." action={<SignOutOthers ids={others} />} explain={<p>To sign out the device you are using, use Sign Out in the account menu. Sign out any device you do not know, then check your sign-in history.</p>} className="overflow-hidden">
            <div className="-mx-5 -mb-5 border-t border-border/70 sm:-mx-6">
              <SessionList rows={devices.map((s) => sessionRow(s, currentSessionId, now))} label="Your signed-in devices" inset="card" />
            </div>
          </SettingsCard>
        ) : null}

        {tab === "history" ? (
          <SettingsCard title="Sign-In History" line="Your latest sign ins and failed attempts." status={failed ? { tone: "attention", text: failed === 1 ? "1 Failed This Month" : `${failed} Failed This Month` } : { tone: "good", text: "No Failed Attempts" }} className="overflow-hidden">
            <div className="-mx-5 -mb-5 border-t border-border/70 sm:-mx-6">
              <SignInHistory rows={shown.map((e) => signInRow(e, now))} label="Your sign-in history" inset="card" />
              {pages > 1 ? (
                <nav aria-label="Sign-in history pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-5 py-3 text-sm text-muted-foreground sm:px-6">
                  <span className="tabular-nums lining-nums">
                    Showing {(page - 1) * PER + 1} to {Math.min(page * PER, history.length)} of {history.length}
                  </span>
                  <span className="flex items-center gap-4">
                    {page > 1 ? (
                      <Link href={tabHref("history", page - 1)} scroll={false} className={pageLink}>
                        Newer
                      </Link>
                    ) : null}
                    {page < pages ? (
                      <Link href={tabHref("history", page + 1)} scroll={false} className={pageLink}>
                        Older
                      </Link>
                    ) : null}
                  </span>
                </nav>
              ) : null}
            </div>
          </SettingsCard>
        ) : null}
      </div>
    </SettingsPage>
  );
}

function daysBefore(now: Date, days: number) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

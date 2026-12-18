import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { PasskeyManager } from "@/components/security/passkey-manager";
import { PageHeader } from "@/components/shell/page-header";
import { SessionList } from "@/components/team/session-list";
import { SignInHistory } from "@/components/team/sign-in-history";
import { Panel } from "@/components/ui/panel";
import { getCurrentSessionId, requireContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { passkeys } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";
import { loadActiveSessions, loadSignInHistory } from "@/lib/team/queries";
import { sessionRow, signInRow } from "@/lib/team/view";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Security" };

// Each person manages their own passkeys here. Nothing on this screen belongs to the studio.
export default async function SecurityPage() {
  const ctx = await requireContext();
  const [rows, history, devices, currentSessionId] = await Promise.all([
    db.select({ id: passkeys.id, name: passkeys.name, createdAt: passkeys.createdAt, backedUp: passkeys.backedUp }).from(passkeys).where(eq(passkeys.userId, ctx.user.id)).orderBy(asc(passkeys.createdAt)),
    loadSignInHistory(ctx.user.id, 10),
    loadActiveSessions(ctx.user.id),
    getCurrentSessionId(),
  ]);
  const now = new Date();

  return (
    <>
      <PageHeader title="Security" intro="How you sign in to Studio Anju." route="/settings/security" />

      <div className="grid max-w-4xl gap-6 sm:gap-8">
        <section className="rise" aria-label="Email codes">
          <Panel as="div" title="Email Codes">
            <p className="max-w-2xl text-muted-foreground">
              You can always sign in with a one time code sent to <span className="font-medium text-foreground">{ctx.user.email}</span>. This cannot be turned off, so you are never locked out if you lose a device.
            </p>
          </Panel>
        </section>

        <section className="rise" aria-label="Passkeys">
          <Panel
            as="div"
            title="Passkeys"
            description="A passkey lets you sign in with your fingerprint, face or device PIN instead of waiting for a code. It is kept by your device or password manager and cannot be guessed or phished."
          >
            <PasskeyManager passkeys={rows.map((p, i) => ({ id: p.id, name: p.name?.trim() || `Passkey ${i + 1}`, added: p.createdAt ? formatTimestamp(p.createdAt) : null, synced: p.backedUp }))} />
          </Panel>
        </section>

        <section className="rise" aria-label="Your sign-in history">
          <Panel
            as="div"
            flush
            className="overflow-hidden"
            title="Your Sign-In History"
            description="Your last 10 sign ins, with the device, browser and approximate place. If you do not recognise one, sign that device out below and add a passkey."
          >
            <SignInHistory rows={history.map((e) => signInRow(e, now))} label="Your sign-in history" />
          </Panel>
        </section>

        <section className="rise" aria-label="Your signed-in devices">
          <Panel as="div" flush className="overflow-hidden" title="Signed-In Devices" description="Everywhere you are signed in now. To sign out of the device you are using, use Sign Out in the menu.">
            <SessionList rows={devices.map((s) => sessionRow(s, currentSessionId, now))} label="Your signed-in devices" />
          </Panel>
        </section>
      </div>
    </>
  );
}

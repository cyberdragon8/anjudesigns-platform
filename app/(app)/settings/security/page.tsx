import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { PasskeyManager } from "@/components/security/passkey-manager";
import { PageHeader } from "@/components/shell/page-header";
import { requireContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { passkeys } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Security" };

// Each person manages their own passkeys here. Nothing on this screen belongs to the studio.
export default async function SecurityPage() {
  const ctx = await requireContext();
  const rows = await db.select({ id: passkeys.id, name: passkeys.name, createdAt: passkeys.createdAt, backedUp: passkeys.backedUp }).from(passkeys).where(eq(passkeys.userId, ctx.user.id)).orderBy(asc(passkeys.createdAt));

  return (
    <>
      <PageHeader title="Security" intro="How you sign in to Studio Anju." route="/settings/security" />

      <section className="rise" aria-label="Email codes">
        <h2 className="text-2xl">Email Codes</h2>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          You can always sign in with a one time code sent to <span className="text-foreground">{ctx.user.email}</span>. This cannot be turned off, so you are never locked out if you lose a device.
        </p>
      </section>

      <section className="rise mt-14" aria-label="Passkeys">
        <h2 className="text-2xl">Passkeys</h2>
        <p className="mb-6 mt-3 max-w-2xl text-muted-foreground">A passkey lets you sign in with your fingerprint, face or device PIN instead of waiting for a code. It is kept by your device or password manager and cannot be guessed or phished.</p>
        <PasskeyManager passkeys={rows.map((p, i) => ({ id: p.id, name: p.name?.trim() || `Passkey ${i + 1}`, added: p.createdAt ? formatTimestamp(p.createdAt) : null, synced: p.backedUp }))} />
      </section>
    </>
  );
}

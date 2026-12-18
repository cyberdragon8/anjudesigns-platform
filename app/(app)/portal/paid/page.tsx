import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { requireContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cardPayments, invoices, projectMembers } from "@/lib/db/schema";
import { formatMoney } from "@/lib/pricing/money";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Thank You" };

// Where the client lands after paying by card. The payment is confirmed by the provider separately, usually
// within seconds, so this page says it is on its way rather than promising it has arrived.
export default async function PaidPage({ searchParams }: { searchParams: Promise<{ invoice?: string; session?: string }> }) {
  const ctx = await requireContext();
  const { invoice: invoiceId, session } = await searchParams;
  const [row] = z.uuid().safeParse(invoiceId).success
    ? await db
        .select({ title: invoices.title, number: invoices.xeroNumber, status: invoices.status })
        .from(invoices)
        .innerJoin(projectMembers, and(eq(projectMembers.projectId, invoices.projectId), eq(projectMembers.userId, ctx.user.id), eq(projectMembers.studioId, ctx.studio.id)))
        .where(and(eq(invoices.studioId, ctx.studio.id), eq(invoices.id, invoiceId!)))
        .limit(1)
    : [];
  const [payment] =
    row && session && /^cs_[A-Za-z0-9_]{6,200}$/.test(session)
      ? await db
          .select({ status: cardPayments.status, amountCents: cardPayments.amountCents })
          .from(cardPayments)
          .where(and(eq(cardPayments.studioId, ctx.studio.id), eq(cardPayments.invoiceId, invoiceId!), eq(cardPayments.stripeSessionId, session)))
          .limit(1)
      : [];
  const confirmed = payment?.status === "paid";

  return (
    <div className="rise mx-auto max-w-2xl py-6">
      <p className="eyebrow mb-3">{ctx.studio.name}</p>
      <h1 className="text-[2.75rem] leading-[1.02] sm:text-6xl">Thank You</h1>
      <p className="mt-6 text-lg leading-relaxed text-foreground/85">
        {confirmed && payment
          ? `Your payment of ${formatMoney(payment.amountCents)}${row ? ` for ${row.title}${row.number ? `, ${row.number}` : ""}` : ""} has been received.`
          : "Your payment is being confirmed. It usually shows as paid within a minute."}
      </p>
      <p className="mt-4 leading-relaxed text-muted-foreground">Your card details went straight to our payment provider. We never see or keep them.</p>
      <Link href="/portal" className="mt-10 inline-flex h-12 items-center rounded-full bg-foreground px-7 text-[15px] font-medium text-background transition-opacity hover:opacity-90">
        Back to Your Invoices
      </Link>
    </div>
  );
}

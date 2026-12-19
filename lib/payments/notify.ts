import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { cardPayments, invoices, projects, users } from "@/lib/db/schema";
import { escapeHtml, layout, para, sendEmail } from "@/lib/email";
import { formatMoney } from "@/lib/pricing/money";

// Tells whoever raised the invoice that the client has paid by card. Never throws.
export async function notifyCardPayment(studioId: string, cardPaymentId: string) {
  try {
    const [row] = await db
      .select({ amountCents: cardPayments.amountCents, title: invoices.title, number: invoices.xeroNumber, projectName: projects.name, email: users.email, xeroStatus: cardPayments.xeroStatus })
      .from(cardPayments)
      .innerJoin(invoices, eq(cardPayments.invoiceId, invoices.id))
      .innerJoin(projects, eq(invoices.projectId, projects.id))
      .innerJoin(users, eq(invoices.createdBy, users.id))
      .where(and(eq(cardPayments.studioId, studioId), eq(cardPayments.id, cardPaymentId)))
      .limit(1);
    if (!row) return;
    const what = `${row.title}${row.number ? `, ${row.number}` : ""}`;
    const xeroLine = row.xeroStatus === "recorded" ? "It has been recorded in Xero." : "It will be recorded in Xero at the next sync. Check Accounting settings if it does not appear.";
    await sendEmail({
      kind: "card_payment_notice",
      studioId,
      related: { type: "card_payment", id: cardPaymentId },
      to: row.email,
      subject: `Card Payment Received: ${formatMoney(row.amountCents)} for ${row.projectName}`,
      text: `The client paid ${formatMoney(row.amountCents)} by card for ${what} on ${row.projectName}.\n\n${xeroLine}`,
      html: layout("Card Payment Received", `${para(`The client paid ${escapeHtml(formatMoney(row.amountCents))} by card for ${escapeHtml(what)} on ${escapeHtml(row.projectName)}.`)}${para(escapeHtml(xeroLine), true)}`, { eyebrow: "Payments" }),
    });
  } catch (error) {
    console.error("Card payment notice failed", error);
  }
}

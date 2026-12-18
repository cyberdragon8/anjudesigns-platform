import type { Metadata } from "next";
import { AccountingForms, CardAccountForm, MappingForm } from "@/components/accounting/settings-forms";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill } from "@/components/ui/panel";
import { cardPaymentsEnabled, stripeTestMode, webhookConfigured } from "@/lib/payments/stripe";
import { requirePermission } from "@/lib/auth/session";
import { formatTimestamp } from "@/lib/format";
import { getConnection } from "@/lib/xero/client";
import { xeroConfigured } from "@/lib/xero/config";
import { loadXeroChoices, recentSyncLog, xeroProblem, type XeroChoices } from "@/lib/xero/sync";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Accounting" };

const notices: Record<string, { text: string; good: boolean }> = {
  connected: { text: "Xero is connected. Choose your accounts below to finish.", good: true },
  declined: { text: "The connection was not approved in Xero, so nothing was changed.", good: false },
  expired: { text: "That took too long or was started somewhere else. Start the connection again.", good: false },
  failed: { text: "Xero could not be connected just now. Try again shortly.", good: false },
  "no-organisation": { text: "No Xero organisation was chosen. Start again and pick the organisation to connect.", good: false },
  "not-set-up": { text: "Xero has not been set up for Studio Anju yet. Contact support.", good: false },
};

export default async function AccountingPage({ searchParams }: { searchParams: Promise<{ xero?: string }> }) {
  const ctx = await requirePermission("studio.manage_accounting");
  const [{ xero: outcome }, connection, log] = await Promise.all([searchParams, getConnection(ctx.studio.id), recentSyncLog(ctx.studio.id)]);
  const notice = outcome ? notices[outcome] : undefined;
  const live = connection?.status === "connected";

  let choices: XeroChoices | null = null;
  let choicesProblem: string | null = null;
  if (live) {
    try {
      choices = await loadXeroChoices(ctx.studio.id);
    } catch (error) {
      choicesProblem = xeroProblem(error);
    }
  }
  const mapped = Boolean(connection?.salesAccountCode && connection.salesTaxType && connection.purchasesAccountCode && connection.purchasesTaxType);

  return (
    <>
      <PageHeader title="Accounting" intro="Connect your Xero organisation so client invoices and supplier bills are sent there, and payments show here." route="/settings/accounting" />

      {notice ? (
        <p role="status" className={`rise mb-8 max-w-4xl rounded-2xl px-6 py-4 ${notice.good ? "bg-card ring-1 ring-foreground/[0.06]" : "bg-destructive/10 font-medium text-destructive"}`}>
          {notice.text}
        </p>
      ) : null}

      <div className="grid max-w-4xl gap-6 sm:gap-8">
        <section className="rise" aria-label="Xero connection">
          <Panel as="div" title="Xero">
            {!xeroConfigured() ? (
              <p className="max-w-2xl text-muted-foreground">Xero has not been set up for Studio Anju yet. Once it has, a studio admin can connect the studio&apos;s Xero organisation here.</p>
            ) : connection ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-background/60 p-5 ring-1 ring-foreground/[0.06] sm:p-6">
                  <p className="text-sm text-muted-foreground">Organisation</p>
                  <p className="mt-1.5 font-heading text-3xl leading-tight">{connection.tenantName}</p>
                </div>
                <div className="rounded-xl bg-background/60 p-5 ring-1 ring-foreground/[0.06] sm:p-6">
                  <p className="text-sm text-muted-foreground">Status</p>
                  <p className={`mt-1.5 font-heading text-3xl leading-tight ${live ? "" : "text-destructive"}`}>{live ? (mapped ? "Connected" : "Connected, Accounts Not Chosen") : "Needs Reconnecting"}</p>
                  <p className="mt-1.5 text-sm text-muted-foreground">{live ? `Connected ${formatTimestamp(connection.connectedAt)}` : "Xero stopped accepting the saved connection. Connect again to carry on. Nothing is lost."}</p>
                </div>
              </div>
            ) : (
              <p className="max-w-2xl text-muted-foreground">Not connected. You will be taken to Xero to sign in and choose the organisation, then brought back here.</p>
            )}
            {xeroConfigured() ? <AccountingForms connected={Boolean(connection)} live={live} /> : null}
          </Panel>
        </section>

        {live ? (
          <section className="rise" aria-label="Accounts and tax">
            <Panel
              as="div"
              title="Accounts and Tax"
              description="Which of your Xero accounts and tax rates to use. Ask your bookkeeper if you are not sure. Nothing can be sent to Xero until the first four are chosen."
            >
              {choices ? (
                <MappingForm
                  choices={choices}
                  initial={{
                    salesAccountCode: connection.salesAccountCode ?? "",
                    salesTaxType: connection.salesTaxType ?? "",
                    purchasesAccountCode: connection.purchasesAccountCode ?? "",
                    purchasesTaxType: connection.purchasesTaxType ?? "",
                    bankAccountId: connection.bankAccountId ?? "",
                    trackingCategoryName: connection.trackingCategoryName ?? "",
                    brandingThemeId: connection.brandingThemeId ?? "",
                    approveInvoices: connection.approveInvoices,
                  }}
                />
              ) : (
                <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 font-medium text-destructive">
                  {choicesProblem}
                </p>
              )}
            </Panel>
          </section>
        ) : null}

        <section className="rise" aria-label="Card payments">
          <Panel
            as="div"
            title="Card Payments"
            description="Clients can pay their invoices by card from their portal. Card details are entered on the payment provider's secure page and never reach Studio Anju. Each payment is marked paid here and recorded in Xero."
            action={cardPaymentsEnabled() ? <Pill tone="good">Connected</Pill> : <Pill>Not Set Up</Pill>}
          >
            {cardPaymentsEnabled() ? (
              <div className="grid gap-5">
                {stripeTestMode() ? (
                  <p role="status" className="rounded-xl bg-brand/[0.06] px-4 py-3 leading-relaxed ring-1 ring-brand/20">
                    <span className="font-semibold">Test mode.</span> No real money is taken. Use a test card to try it out.
                  </p>
                ) : null}
                {webhookConfigured() ? null : (
                  <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 font-medium text-destructive">
                    Payments cannot be confirmed yet because the webhook signing secret is missing. Contact support before clients pay by card.
                  </p>
                )}
                {live && choices ? (
                  <CardAccountForm options={choices.paymentAccounts} initial={{ cardAccountId: connection.cardAccountId ?? "" }} />
                ) : (
                  <p className="max-w-2xl text-muted-foreground">Connect Xero to choose the account card payments are recorded against. Until then, payments are kept and sent to Xero once it is connected.</p>
                )}
                {live && !connection.cardAccountId ? <p className="max-w-2xl text-sm text-muted-foreground">Until an account is chosen, card payments are marked paid here and wait to be recorded in Xero.</p> : null}
              </div>
            ) : (
              <p className="max-w-2xl text-muted-foreground">Card payments have not been set up for Studio Anju yet, so clients see only the Xero link on their invoices. Contact support to turn them on.</p>
            )}
          </Panel>
        </section>

        {log.length ? (
          <section className="rise" aria-label="Xero activity">
            <Panel as="div" title="Recent Activity" flush className="overflow-hidden">
              <ul className="divide-y divide-border/70">
                {log.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-6 py-4 sm:px-8">
                    <span className={entry.ok ? "" : "font-medium text-destructive"}>
                      {entry.ok ? "" : "Problem: "}
                      {entry.message}
                    </span>
                    <span className="shrink-0 text-sm text-muted-foreground">{formatTimestamp(entry.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </section>
        ) : null}
      </div>
    </>
  );
}

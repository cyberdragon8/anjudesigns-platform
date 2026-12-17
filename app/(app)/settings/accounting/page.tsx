import type { Metadata } from "next";
import { AccountingForms, MappingForm } from "@/components/accounting/settings-forms";
import { PageHeader } from "@/components/shell/page-header";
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
        <p role="status" className={`mb-8 border-l-2 py-1 pl-4 ${notice.good ? "border-foreground" : "border-destructive font-medium text-destructive"}`}>
          {notice.text}
        </p>
      ) : null}

      <section className="rise" aria-label="Xero connection">
        <h2 className="text-2xl">Xero</h2>
        {!xeroConfigured() ? (
          <p className="mt-3 max-w-2xl text-muted-foreground">Xero has not been set up for Studio Anju yet. Once it has, a studio admin can connect the studio&apos;s Xero organisation here.</p>
        ) : connection ? (
          <div className="mt-4 grid gap-px border border-border bg-border sm:grid-cols-2">
            <div className="bg-card p-6">
              <p className="text-sm text-muted-foreground">Organisation</p>
              <p className="mt-1 font-heading text-3xl">{connection.tenantName}</p>
            </div>
            <div className="bg-card p-6">
              <p className="text-sm text-muted-foreground">Status</p>
              <p className="mt-1 font-heading text-3xl">{live ? (mapped ? "Connected" : "Connected, Accounts Not Chosen") : "Needs Reconnecting"}</p>
              <p className="mt-1 text-sm text-muted-foreground">{live ? `Connected ${formatTimestamp(connection.connectedAt)}` : "Xero stopped accepting the saved connection. Connect again to carry on. Nothing is lost."}</p>
            </div>
          </div>
        ) : (
          <p className="mt-3 max-w-2xl text-muted-foreground">Not connected. You will be taken to Xero to sign in and choose the organisation, then brought back here.</p>
        )}
        {xeroConfigured() ? <AccountingForms connected={Boolean(connection)} live={live} /> : null}
      </section>

      {live ? (
        <section className="rise mt-14" aria-label="Accounts and tax">
          <h2 className="text-2xl">Accounts and Tax</h2>
          <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">Which of your Xero accounts and tax rates to use. Ask your bookkeeper if you are not sure. Nothing can be sent to Xero until the first four are chosen.</p>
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
            <p role="alert" className="font-medium text-destructive">
              {choicesProblem}
            </p>
          )}
        </section>
      ) : null}

      {log.length ? (
        <section className="rise mt-14" aria-label="Xero activity">
          <h2 className="mb-4 text-2xl">Recent Activity</h2>
          <ul className="divide-y divide-border border-y border-border">
            {log.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
                <span className={entry.ok ? "" : "font-medium text-destructive"}>
                  {entry.ok ? "" : "Problem: "}
                  {entry.message}
                </span>
                <span className="shrink-0 text-sm text-muted-foreground">{formatTimestamp(entry.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

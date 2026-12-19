import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { AccountingForms, CardAccountForm, CopyValue, FinanceSettingsForm, MappingForm } from "@/components/accounting/settings-forms";
import { MarginSettingsForm } from "@/components/finance/reminder-controls";
import { PageHeader } from "@/components/shell/page-header";
import { StudioTimeSettingsForm } from "@/components/time/time-forms";
import { Panel, Pill } from "@/components/ui/panel";
import { cardPaymentsEnabled, stripeTestMode, webhookConfigured } from "@/lib/payments/stripe";
import { requirePermission } from "@/lib/auth/session";
import { getMarginSettings } from "@/lib/finance/margin-guard";
import { getFinanceSettings } from "@/lib/finance/queries";
import { monthOptions, percentText } from "@/lib/finance/settings";
import { formatTimestamp } from "@/lib/format";
import { moneyInputValue } from "@/lib/pricing/money";
import { getStudioTimeSettings } from "@/lib/time/queries";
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
  "not-set-up": { text: "Xero has not been set up for Studio Anju yet. What Is Needed, below, lists the steps.", good: false },
};

// The events the card payment webhook must send. Matches docs/ENVIRONMENT.md and app/api/webhooks/stripe.
const stripeEvents = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.expired"];

// The address of the app as this visitor reached it, so the addresses to paste into Xero and Stripe are exact.
async function currentOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const protocol = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

type Tone = "neutral" | "good" | "warn" | "brand";
type ChecklistItem = { name: string; status: string; tone: Tone; detail: string; href: string };

export default async function AccountingPage({ searchParams }: { searchParams: Promise<{ xero?: string }> }) {
  const ctx = await requirePermission("studio.manage_accounting");
  const [{ xero: outcome }, connection, log, finance, origin, timeSettings, marginSettings] = await Promise.all([searchParams, getConnection(ctx.studio.id), recentSyncLog(ctx.studio.id), getFinanceSettings(ctx.studio.id), currentOrigin(), getStudioTimeSettings(ctx.studio.id), getMarginSettings(ctx.studio.id)]);
  const notice = outcome ? notices[outcome] : undefined;
  const live = connection?.status === "connected";
  const xeroReady = xeroConfigured();
  const cardsOn = cardPaymentsEnabled();
  const cardsTest = stripeTestMode();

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
  const fyMonth = monthOptions[finance.financialYearStartMonth - 1]?.label ?? "July";

  const checklist: ChecklistItem[] = [
    !xeroReady
      ? { name: "Xero", status: "Not Set Up", tone: "warn", detail: "The platform needs a Xero app before you can link your organisation.", href: "#what-is-needed" }
      : !connection
        ? { name: "Xero", status: "Ready to Connect", tone: "brand", detail: "Sign in to Xero and pick your organisation.", href: "#xero" }
        : live
          ? { name: "Xero", status: `Connected to ${connection.tenantName}`, tone: "good", detail: `Since ${formatTimestamp(connection.connectedAt)}.`, href: "#xero" }
          : { name: "Xero", status: "Needs Reconnecting", tone: "warn", detail: "Xero stopped accepting the saved connection.", href: "#xero" },
    !live
      ? { name: "Accounts and Tax Rates", status: "Waiting on Xero", tone: "neutral", detail: "Chosen once Xero is connected.", href: "#xero" }
      : mapped
        ? { name: "Accounts and Tax Rates", status: "Chosen", tone: "good", detail: connection.bankAccountId ? "Invoices, bills and supplier payments can be sent." : "Invoices and bills can be sent. Add a bank account to pay bills in a batch.", href: "#accounts" }
        : { name: "Accounts and Tax Rates", status: "Not Chosen", tone: "warn", detail: "Nothing can be sent to Xero until these are chosen.", href: "#accounts" },
    !cardsOn
      ? { name: "Card Payments", status: "Not Set Up", tone: "neutral", detail: "Clients pay through the Xero link on their invoices.", href: "#what-is-needed-cards" }
      : { name: "Card Payments", status: cardsTest ? "Test Mode" : "Live", tone: cardsTest ? "brand" : "good", detail: !webhookConfigured() ? "The webhook signing secret is missing, so payments cannot be confirmed." : cardsTest ? "No real money is taken." : "Clients can pay approved invoices by card.", href: "#cards" },
    {
      name: "GST and Invoice Defaults",
      status: finance.saved ? "Saved" : "Using Defaults",
      tone: finance.saved ? "good" : "neutral",
      detail: `${finance.gstRegistered ? `Registered for GST, BAS ${finance.basPeriod}` : "Not registered for GST"}. Year starts ${fyMonth}. ${finance.paymentTermsDays} day terms, ${percentText(finance.depositPercentBps)}% deposit.`,
      href: "#finance-settings",
    },
  ];
  const done = checklist.filter((c) => c.tone === "good").length;

  return (
    <>
      <PageHeader title="Accounting" intro="Connect your Xero organisation so client invoices and supplier bills are sent there, and payments show here." route="/settings/accounting">
        <Link href="/finance" className="inline-flex h-11 items-center rounded-full px-4 ring-1 ring-foreground/10 transition-colors hover:bg-card pointer-fine:h-10">
          Open Finance
        </Link>
      </PageHeader>

      {notice ? (
        <p role="status" className={`rise mb-8 max-w-4xl rounded-2xl px-6 py-4 ${notice.good ? "bg-card ring-1 ring-foreground/[0.06]" : "bg-destructive/10 font-medium text-destructive"}`}>
          {notice.text}
        </p>
      ) : null}

      <div className="grid max-w-4xl gap-6 sm:gap-8">
        <section className="rise" aria-label="Setup checklist">
          <Panel as="div" title="Setup Checklist" description="What is in place for invoicing, payments and GST." action={<Pill tone={done === checklist.length ? "good" : "neutral"}>{`${done} of ${checklist.length} Done`}</Pill>} flush>
            <ol className="divide-y divide-border/70">
              {checklist.map((item, i) => (
                <li key={item.name}>
                  <a href={item.href} className="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1 px-6 py-4 transition-colors hover:bg-background/40 sm:grid-cols-[2rem_minmax(0,1fr)_auto] sm:items-center sm:px-8">
                    <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-muted text-sm font-medium text-foreground/70">
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium">{item.name}</span>
                      <span className="block text-sm text-muted-foreground">{item.detail}</span>
                    </span>
                    <span className="col-start-2 sm:col-start-3">
                      <Pill tone={item.tone}>{item.status}</Pill>
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </Panel>
        </section>

        {!xeroReady ? (
          <section className="rise scroll-mt-6" aria-label="What is needed for Xero" id="what-is-needed">
            <Panel as="div" title="What Is Needed for Xero" description="Xero lets each platform connect through an app registered with Xero. It is free and takes about five minutes.">
              <Needed>
                <NeededStep title="Create a Xero App">
                  Sign in at{" "}
                  <a href="https://developer.xero.com/app/manage" target="_blank" rel="noreferrer" className="underline underline-offset-4">
                    developer.xero.com
                  </a>{" "}
                  with the Xero login you use for your books, choose New App, and pick Web App. Any name works, such as {ctx.studio.name}.
                </NeededStep>
                <NeededStep title="Add the Redirect Address">
                  <span className="mb-3 block">Xero sends you back to this address after you approve the connection. Paste it exactly.</span>
                  <CopyValue label="Redirect URI" value={`${origin}/api/xero/callback`} />
                </NeededStep>
                <NeededStep title="Send the Client ID and Secret">
                  Under Configuration, generate a client secret. Send the Client ID and the secret to the Studio Anju team through{" "}
                  <Link href="/help/support" className="underline underline-offset-4">
                    Contact Support
                  </Link>
                  . We add them to the platform, then the Connect button appears here.
                </NeededStep>
              </Needed>
            </Panel>
          </section>
        ) : null}

        <section className="rise scroll-mt-6" aria-label="Xero connection" id="xero">
          <Panel as="div" title="Xero">
            {!xeroReady ? (
              <p className="max-w-2xl text-muted-foreground">Xero has not been set up for Studio Anju yet. Once the steps under What Is Needed are done, a studio admin can connect the studio&apos;s Xero organisation here.</p>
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
            {xeroReady ? <AccountingForms connected={Boolean(connection)} live={live} /> : null}
          </Panel>
        </section>

        {live ? (
          <section className="rise scroll-mt-6" aria-label="Accounts and tax" id="accounts">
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

        <section className="rise scroll-mt-6" aria-label="Margin guardrails" id="margin-guardrails">
          <Panel
            as="div"
            title="Margin Guardrails"
            description="When a designer commits prices to a client, such as publishing a presentation or creating an invoice, the project's margin is checked. Below Warn Below they are warned and can continue with a reason. Below Block Below only a studio admin can continue."
            action={marginSettings.saved ? null : <Pill>Using Defaults</Pill>}
          >
            <MarginSettingsForm initial={{ warnBelow: marginSettings.warnBelowBps == null ? "" : percentText(marginSettings.warnBelowBps), blockBelow: marginSettings.blockBelowBps == null ? "" : percentText(marginSettings.blockBelowBps) }} />
          </Panel>
        </section>

        <section className="rise scroll-mt-6" aria-label="Finance settings" id="finance-settings">
          <Panel
            as="div"
            title="GST and Invoice Defaults"
            description="How your studio reports GST, when its financial year starts, and the terms suggested on new client invoices. Used on the Finance page and when you create an invoice."
            action={finance.saved ? null : <Pill>Using Defaults</Pill>}
          >
            <FinanceSettingsForm
              initial={{
                gstRegistered: finance.gstRegistered,
                basPeriod: finance.basPeriod,
                paymentTermsDays: String(finance.paymentTermsDays),
                depositPercent: percentText(finance.depositPercentBps),
                financialYearStartMonth: String(finance.financialYearStartMonth),
              }}
            />
          </Panel>
        </section>

        <section className="rise scroll-mt-6" aria-label="Hourly rate settings" id="hourly-rate">
          <Panel as="div" title="Hourly Rate and Revisions" description="The defaults for new projects: what an hour of work outside the design fee costs, and how many revision rounds the fee includes. Each project can change them on its Time tab." action={timeSettings.saved ? null : <Pill>Using Defaults</Pill>}>
            <StudioTimeSettingsForm initial={{ hourlyRate: moneyInputValue(timeSettings.hourlyRateCents), revisionRounds: String(timeSettings.revisionRoundsIncluded) }} />
          </Panel>
        </section>

        <section className="rise scroll-mt-6" aria-label="Card payments" id="cards">
          <Panel
            as="div"
            title="Card Payments"
            description="Clients can pay their invoices by card from their portal. Card details are entered on the payment provider's secure page and never reach Studio Anju. Each payment is marked paid here and recorded in Xero."
            action={cardsOn ? <Pill tone="good">Connected</Pill> : <Pill>Not Set Up</Pill>}
          >
            {cardsOn ? (
              <div className="grid gap-5">
                {cardsTest ? (
                  <p role="status" className="rounded-xl bg-brand/[0.06] px-4 py-3 leading-relaxed ring-1 ring-brand/20">
                    <span className="font-semibold">Test mode.</span> No real money is taken. Use a test card to try it out.
                  </p>
                ) : null}
                {webhookConfigured() ? null : (
                  <div className="grid gap-3 rounded-xl bg-destructive/10 px-4 py-3">
                    <p role="alert" className="font-medium text-destructive">
                      Payments cannot be confirmed yet because the webhook signing secret is missing. Contact support before clients pay by card.
                    </p>
                    <CopyValue label="Webhook Endpoint" value={`${origin}/api/webhooks/stripe`} />
                  </div>
                )}
                {live && choices ? (
                  <CardAccountForm options={choices.paymentAccounts} initial={{ cardAccountId: connection.cardAccountId ?? "" }} />
                ) : (
                  <p className="max-w-2xl text-muted-foreground">Connect Xero to choose the account card payments are recorded against. Until then, payments are kept and sent to Xero once it is connected.</p>
                )}
                {live && !connection.cardAccountId ? <p className="max-w-2xl text-sm text-muted-foreground">Until an account is chosen, card payments are marked paid here and wait to be recorded in Xero.</p> : null}
              </div>
            ) : (
              <div className="grid gap-5" id="what-is-needed-cards">
                <p className="max-w-2xl text-muted-foreground">Card payments have not been set up for Studio Anju yet, so clients see only the Xero link on their invoices. This is what is needed to turn them on.</p>
                <Needed>
                  <NeededStep title="A Stripe Account">
                    Open or sign in to a{" "}
                    <a href="https://dashboard.stripe.com/register" target="_blank" rel="noreferrer" className="underline underline-offset-4">
                      Stripe account
                    </a>{" "}
                    in the studio&apos;s name, with the bank account payouts go to. Stripe takes a fee on each payment.
                  </NeededStep>
                  <NeededStep title="Add a Webhook">
                    <span className="mb-3 block">In Stripe, under Developers then Webhooks, add an endpoint at this address, sending these events:</span>
                    <CopyValue label="Webhook Endpoint" value={`${origin}/api/webhooks/stripe`} />
                    <ul className="mt-3 grid gap-1 text-sm">
                      {stripeEvents.map((e) => (
                        <li key={e}>
                          <code className="rounded bg-background px-1.5 py-0.5 ring-1 ring-foreground/10">{e}</code>
                        </li>
                      ))}
                    </ul>
                  </NeededStep>
                  <NeededStep title="Send the Keys Securely">
                    Send the secret key and the webhook signing secret to the Studio Anju team through{" "}
                    <Link href="/help/support" className="underline underline-offset-4">
                      Contact Support
                    </Link>
                    . Start with test keys to try it out, then switch to live keys.
                  </NeededStep>
                </Needed>
              </div>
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

function Needed({ children }: { children: ReactNode }) {
  return <ol className="grid gap-5 [counter-reset:needed]">{children}</ol>;
}

function NeededStep({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 [counter-increment:needed]">
      <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-foreground text-sm font-medium text-background before:content-[counter(needed)]" />
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        <div className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}

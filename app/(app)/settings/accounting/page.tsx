import type { Metadata } from "next";
import { CircleCheck, CircleDashed, Clock, CreditCard, Landmark, Percent, Plug } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { AccountingForms, CardAccountForm, CopyValue, FinanceSettingsForm, MappingForm } from "@/components/accounting/settings-forms";
import { DeliverySettingsForm } from "@/components/deliveries/deposit-forms";
import { MarginSettingsForm } from "@/components/finance/reminder-controls";
import { Explain } from "@/components/section/explain";
import { SettingsCard } from "@/components/settings/kit";
import { settingsHeaderLink, SettingsGrid, SettingsHeader, SettingsPage } from "@/components/settings/page-parts";
import type { StatusTone } from "@/components/settings/status-label";
import { StudioTimeSettingsForm } from "@/components/time/time-forms";
import { cardPaymentsEnabled, stripeTestMode, webhookConfigured } from "@/lib/payments/stripe";
import { requirePermission } from "@/lib/auth/session";
import { getMarginSettings } from "@/lib/finance/margin-guard";
import { getFinanceSettings } from "@/lib/finance/queries";
import { percentText } from "@/lib/finance/settings";
import { formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";
import { moneyInputValue } from "@/lib/pricing/money";
import { getDeliverySettings } from "@/lib/orders/supplier-payments";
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

// How a setup step stands: ready (green with a tick), needs setting up (clay), or waiting on something else (muted).
type State = "ready" | "todo" | "waiting";
type Step = { name: string; status: string; state: State; href: string; icon: typeof Plug };

const stateText: Record<State, string> = { ready: "text-[var(--success)]", todo: "text-clay", waiting: "text-muted-foreground" };
const toneOf: Record<State, StatusTone> = { ready: "good", todo: "attention", waiting: "waiting" };
const StateIcon = ({ state }: { state: State }) => {
  const Icon = state === "ready" ? CircleCheck : state === "todo" ? CircleDashed : Clock;
  return <Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />;
};

export default async function AccountingPage({ searchParams }: { searchParams: Promise<{ xero?: string }> }) {
  const ctx = await requirePermission("studio.manage_accounting");
  const [{ xero: outcome }, connection, log, finance, origin, timeSettings, marginSettings, deposits] = await Promise.all([searchParams, getConnection(ctx.studio.id), recentSyncLog(ctx.studio.id), getFinanceSettings(ctx.studio.id), currentOrigin(), getStudioTimeSettings(ctx.studio.id), getMarginSettings(ctx.studio.id), getDeliverySettings(ctx.studio.id)]);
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

  // The same four checks as before, now a slim strip of steps. Each links to its card.
  const steps: Step[] = [
    !xeroReady
      ? { name: "Xero", status: "Not Set Up", state: "todo", href: "#xero", icon: Plug }
      : !connection
        ? { name: "Xero", status: "Ready to Connect", state: "todo", href: "#xero", icon: Plug }
        : live
          ? { name: "Xero", status: "Connected", state: "ready", href: "#xero", icon: Plug }
          : { name: "Xero", status: "Needs Reconnecting", state: "todo", href: "#xero", icon: Plug },
    !live
      ? { name: "Accounts and Tax", status: "Waiting on Xero", state: "waiting", href: "#accounts", icon: Landmark }
      : mapped
        ? { name: "Accounts and Tax", status: "Ready", state: "ready", href: "#accounts", icon: Landmark }
        : { name: "Accounts and Tax", status: "Needs Setting Up", state: "todo", href: "#accounts", icon: Landmark },
    !cardsOn
      ? { name: "Card Payments", status: "Not Set Up", state: "waiting", href: "#cards", icon: CreditCard }
      : { name: "Card Payments", status: cardsTest ? "Test Mode" : "Ready", state: cardsTest || !webhookConfigured() ? "todo" : "ready", href: "#cards", icon: CreditCard },
    { name: "GST and Invoice Defaults", status: finance.saved ? "Ready" : "Using Defaults", state: finance.saved ? "ready" : "waiting", href: "#finance-settings", icon: Percent },
  ];
  const ready = steps.filter((s) => s.state === "ready").length;
  const xeroStatus = !connection ? null : live ? (mapped ? "Connected" : "Connected, Accounts Not Chosen") : "Needs Reconnecting";

  return (
    <SettingsPage>
      <SettingsHeader
        title="Accounting"
        intro="Xero, card payments, GST and the defaults for invoices and orders."
        route="/settings/accounting"
        actions={
          <Link href="/finance" className={settingsHeaderLink}>
            Open Finance
          </Link>
        }
      />

      {notice ? (
        <p role="status" className={cn("rise mb-5 rounded-xl px-5 py-3 text-sm", notice.good ? "bg-card ring-1 ring-foreground/[0.06]" : "bg-destructive/10 font-medium text-destructive")}>
          {notice.text}
        </p>
      ) : null}

      <nav aria-label="Accounting setup" className="rise mb-6 rounded-2xl bg-card px-5 py-3.5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-6">
        <p className="text-sm font-medium">
          Accounting Setup, <span className="tabular-nums lining-nums">{ready}</span> of {steps.length} Ready
        </p>
        <ol className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-3 lg:flex lg:items-center lg:gap-0">
          {steps.map((step, i) => (
            <li key={step.name} className="flex min-w-0 items-center lg:flex-1">
              {i > 0 ? <span aria-hidden className="mx-3 hidden h-px min-w-4 flex-1 bg-border lg:block" /> : null}
              <a href={step.href} className="group flex min-w-0 items-center gap-2.5 rounded-md py-1 pointer-coarse:min-h-11">
                <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-foreground/70 transition-colors group-hover:bg-foreground group-hover:text-background">
                  <step.icon className="size-4" strokeWidth={1.7} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium group-hover:underline group-hover:underline-offset-4">{step.name}</span>
                  <span className={cn("flex items-center gap-1 text-xs font-medium", stateText[step.state])}>
                    <StateIcon state={step.state} />
                    {step.status}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <SettingsGrid
        aside={
          <>
          <SettingsCard id="xero" title="Xero Connection" line="Invoices and bills go to Xero, and payments come back." status={{ tone: toneOf[steps[0].state], text: steps[0].status }}>
            {!xeroReady ? (
              <p className="text-sm text-muted-foreground">Not set up for Studio Anju yet. See How to Connect Xero.</p>
            ) : connection ? (
              <div className="text-sm">
                <p className="font-medium">{connection.tenantName}</p>
                <p className={cn("mt-0.5", live ? "text-muted-foreground" : "text-destructive")}>{live ? `${xeroStatus}, ${formatTimestamp(connection.connectedAt)}` : "Xero stopped accepting the saved connection. Connect again. Nothing is lost."}</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Not connected. You sign in to Xero, choose the organisation, and come back here.</p>
            )}
            {xeroReady ? <AccountingForms connected={Boolean(connection)} live={live} /> : null}
            {!xeroReady ? (
              <Explain summary="How to Connect Xero" className="mt-3">
                <div id="what-is-needed" className="grid gap-3">
                  <p>Xero lets a platform connect through an app registered with Xero. It is free and takes about five minutes.</p>
                  <Needed>
                    <NeededStep title="Create a Xero App">
                      Sign in at{" "}
                      <a href="https://developer.xero.com/app/manage" target="_blank" rel="noreferrer" className="underline underline-offset-4">
                        developer.xero.com
                      </a>{" "}
                      with the Xero login you use for your books. Choose New App, then Web App. Any name works, such as {ctx.studio.name}.
                    </NeededStep>
                    <NeededStep title="Add the Redirect Address">
                      <span className="mb-2 block">Paste this address into the app exactly.</span>
                      <CopyValue label="Redirect URI" value={`${origin}/api/xero/callback`} />
                    </NeededStep>
                    <NeededStep title="Send the Client ID and Secret">
                      Under Configuration, make a client secret. Send the Client ID and the secret to the Studio Anju team through{" "}
                      <Link href="/help/support" className="underline underline-offset-4">
                        Contact Support
                      </Link>
                      . Then Connect Xero appears here.
                    </NeededStep>
                  </Needed>
                </div>
              </Explain>
            ) : null}
          </SettingsCard>

          <SettingsCard id="cards" title="Card Payments" line="Clients pay invoices by card from their portal." status={cardsOn ? { tone: toneOf[steps[2].state], text: "Connected" } : { tone: "waiting", text: "Not Set Up" }}>
            {cardsOn ? (
              <div className="grid gap-4 text-sm">
                {cardsTest ? (
                  <p role="status" className="rounded-lg bg-brand/[0.06] px-4 py-2.5 leading-relaxed ring-1 ring-brand/20">
                    <span className="font-semibold">Test mode.</span> No real money is taken. Use a test card to try it out.
                  </p>
                ) : null}
                {webhookConfigured() ? null : (
                  <div className="grid gap-3 rounded-lg bg-destructive/10 px-4 py-3">
                    <p role="alert" className="font-medium text-destructive">
                      Payments cannot be confirmed yet because the webhook signing secret is missing. Contact support before clients pay by card.
                    </p>
                    <CopyValue label="Webhook Endpoint" value={`${origin}/api/webhooks/stripe`} />
                  </div>
                )}
                {live && choices ? (
                  <CardAccountForm options={choices.paymentAccounts} initial={{ cardAccountId: connection.cardAccountId ?? "" }} />
                ) : (
                  <p className="text-muted-foreground">Connect Xero to choose the account card payments are recorded against. Until then, payments are kept and sent to Xero once it is connected.</p>
                )}
                {live && !connection.cardAccountId ? <p className="text-muted-foreground">Until an account is chosen, card payments are marked paid here and wait to be recorded in Xero.</p> : null}
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">Not set up yet, so clients pay through the Xero link on their invoices.</p>
                <Explain summary="How to Turn On Card Payments" className="mt-2">
                  <div id="what-is-needed-cards">
                    <Needed>
                      <NeededStep title="A Stripe Account">
                        Open or sign in to a{" "}
                        <a href="https://dashboard.stripe.com/register" target="_blank" rel="noreferrer" className="underline underline-offset-4">
                          Stripe account
                        </a>{" "}
                        in the studio&apos;s name, with the bank account payouts go to. Stripe takes a fee on each payment.
                      </NeededStep>
                      <NeededStep title="Add a Webhook">
                        <span className="mb-2 block">In Stripe, under Developers then Webhooks, add an endpoint at this address, sending these events:</span>
                        <CopyValue label="Webhook Endpoint" value={`${origin}/api/webhooks/stripe`} />
                        <ul className="mt-2 grid gap-1">
                          {stripeEvents.map((e) => (
                            <li key={e}>
                              <code className="rounded bg-background px-1.5 py-0.5 text-[13px] ring-1 ring-foreground/10">{e}</code>
                            </li>
                          ))}
                        </ul>
                      </NeededStep>
                      <NeededStep title="Send the Keys Securely">
                        Send the secret key and the webhook signing secret to the Studio Anju team through{" "}
                        <Link href="/help/support" className="underline underline-offset-4">
                          Contact Support
                        </Link>
                        . Start with test keys, then switch to live keys.
                      </NeededStep>
                    </Needed>
                  </div>
                </Explain>
              </>
            )}
          </SettingsCard>

          {log.length ? (
            <SettingsCard title="Xero Activity" line="The latest sends to and from Xero.">
              <ul className="-mx-5 divide-y divide-border/70 border-t border-border/70 text-sm sm:-mx-6">
                {log.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-2.5 sm:px-6">
                    <span className={entry.ok ? "" : "font-medium text-destructive"}>
                      {entry.ok ? "" : "Problem: "}
                      {entry.message}
                    </span>
                    <span className="shrink-0 text-muted-foreground">{formatTimestamp(entry.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </SettingsCard>
          ) : null}
          </>
        }
      >
          <SettingsCard
            id="accounts"
            title="Accounts and Tax Rates"
            line="The Xero accounts and tax rates to use. The first four are needed before anything is sent."
            status={{ tone: toneOf[steps[1].state], text: steps[1].status }}
            explain={<p>Ask your bookkeeper if you are not sure which accounts to choose. They are the same ones you would pick when entering an invoice or bill in Xero by hand.</p>}
          >
            {!live ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
                Connect Xero first. Its accounts and tax rates then show here to choose from.
              </p>
            ) : choices ? (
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
              <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                {choicesProblem}
              </p>
            )}
          </SettingsCard>

          <SettingsCard id="finance-settings" title="GST and Invoice Defaults" line="How the studio reports GST, and the terms on new client invoices." status={finance.saved ? { tone: "good", text: "Saved" } : { tone: "waiting", text: "Using Defaults" }}>
            <FinanceSettingsForm
              initial={{
                gstRegistered: finance.gstRegistered,
                basPeriod: finance.basPeriod,
                paymentTermsDays: String(finance.paymentTermsDays),
                depositPercent: percentText(finance.depositPercentBps),
                financialYearStartMonth: String(finance.financialYearStartMonth),
              }}
            />
          </SettingsCard>

          <SettingsCard
            id="deposit-defaults"
            title="Deposit Defaults"
            line="What suppliers want up front, and what clients pay before ordering."
            status={deposits.saved ? { tone: "good", text: "Saved" } : { tone: "waiting", text: "Using Defaults" }}
            explain={<p>Used on a new order until you enter that order&apos;s own terms. Supplier Payments in Finance shows what falls due.</p>}
          >
              <DeliverySettingsForm key={`${deposits.customDepositBps}-${deposits.standardDepositBps}-${deposits.clientShareBps}`} initial={{ customDepositPercent: percentText(deposits.customDepositBps), standardDepositPercent: percentText(deposits.standardDepositBps), clientSharePercent: percentText(deposits.clientShareBps) }} />
          </SettingsCard>

          <SettingsCard
            id="margin-guardrails"
            title="Margin Guardrails"
            line="Checked when prices go to a client."
            status={marginSettings.saved ? { tone: "good", text: "Saved" } : { tone: "waiting", text: "Using Defaults" }}
            explain={<p>Below Warn Below, a designer is warned and can carry on with a reason. Below Block Below, only a studio admin can carry on.</p>}
          >
            <MarginSettingsForm initial={{ warnBelow: marginSettings.warnBelowBps == null ? "" : percentText(marginSettings.warnBelowBps), blockBelow: marginSettings.blockBelowBps == null ? "" : percentText(marginSettings.blockBelowBps) }} />
          </SettingsCard>

          <SettingsCard
            id="hourly-rate"
            title="Hourly Rate and Revisions"
            line="Defaults for new projects. Each project can change them."
            status={timeSettings.saved ? { tone: "good", text: "Saved" } : { tone: "waiting", text: "Using Defaults" }}
            explain={<p>The hourly rate is for work outside the design fee. Revision rounds are how many the fee includes.</p>}
          >
            <StudioTimeSettingsForm initial={{ hourlyRate: moneyInputValue(timeSettings.hourlyRateCents), revisionRounds: String(timeSettings.revisionRoundsIncluded) }} />
          </SettingsCard>
      </SettingsGrid>
    </SettingsPage>
  );
}

function Needed({ children }: { children: ReactNode }) {
  return <ol className="grid gap-3 [counter-reset:needed]">{children}</ol>;
}

function NeededStep({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2.5 [counter-increment:needed]">
      <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-muted text-xs font-medium text-foreground/70 before:content-[counter(needed)]" />
      <div className="min-w-0">
        <p className="font-medium text-foreground">{title}</p>
        <div className="mt-0.5 text-sm leading-relaxed">{children}</div>
      </div>
    </li>
  );
}

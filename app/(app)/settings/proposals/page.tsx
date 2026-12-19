import { eq } from "drizzle-orm";
import { ArrowLeft, Building2, Check, CircleAlert, CreditCard, Eye, FileText, Layers, Send, Wallet, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarkTermsReviewed } from "@/components/proposals/settings-shell";
import { FeesSection, PaymentSection, SendingSection, StudioSection, TermChoicesForm, TypesSection } from "@/components/proposals/settings-sections";
import { SectionTabs } from "@/components/section/section-tabs";
import { settingsHeaderLink, SettingsHeader, SettingsPage } from "@/components/settings/page-parts";
import { SettingsCard } from "@/components/settings/kit";
import { StatusLabel } from "@/components/settings/status-label";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { studioBranding } from "@/lib/db/schema";
import { getFinanceSettings } from "@/lib/finance/queries";
import { percentText } from "@/lib/finance/settings";
import { moneyInputValue } from "@/lib/pricing/money";
import { libraryChoices, termsSummary } from "@/lib/proposals/choices";
import { toList } from "@/lib/proposals/lists";
import { getProposalSettings } from "@/lib/proposals/queries";
import { guidedStep, proposalTabHref, proposalTabs, resolveProposalTab, setupBlocker } from "@/lib/proposals/settings-tabs";
import { setupSteps } from "@/lib/proposals/setup";
import { proposalTypes } from "@/lib/proposals/types";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Proposals" };

const tabIcons: Record<string, LucideIcon> = { studio: Building2, fees: Wallet, payment: CreditCard, types: Layers, terms: FileText, sending: Send };

// A short fingerprint of some settings, so a form starts afresh when what it shows changes on the server.
const keyOf = (value: unknown) => {
  const text = JSON.stringify(value);
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return String(h);
};

const asList = (text: string) => {
  const l = toList(text);
  return { lead: l.lead, items: l.items.map((t) => ({ text: t })), after: l.after };
};

export default async function ProposalSettingsPage({ searchParams }: { searchParams: Promise<{ section?: string; guide?: string }> }) {
  const [ctx, query] = await Promise.all([requirePermission("studio.manage_pricing_policy"), searchParams]);
  const [settings, finance, [branding]] = await Promise.all([
    getProposalSettings(ctx.studio.id),
    getFinanceSettings(ctx.studio.id),
    db.select({ logoUrl: studioBranding.logoUrl }).from(studioBranding).where(eq(studioBranding.studioId, ctx.studio.id)).limit(1),
  ]);
  const steps = setupSteps(settings);
  const done = steps.filter((s) => s.done).length;
  const section = resolveProposalTab(query.section, steps);
  const guide = guidedStep(section, steps, query.guide === "1");
  // In the guided first run, Save and Continue opens the next step. null means the last step, undefined not guided.
  const next = guide ? guide.next : undefined;
  const blocker = setupBlocker(steps);
  const doneBy = new Map(steps.map((step) => [step.key, step.done]));
  const setupDone = done === steps.length;
  const s = settings.studio;
  const choices = libraryChoices(settings.clauses);
  const pending = settings.clauseNotices.length + (settings.feeTextNeedsReview ? 1 : 0);

  const studio = { legalName: s.legalName, abn: s.abn, address: s.address, phone: s.phone, email: s.email, website: s.website, signatories: s.signatories.join(", ") };
  const fees = {
    feeMethod: settings.feeRules.method,
    perRoomFurniture: moneyInputValue(settings.feeRules.perRoomCents.furniture_styling),
    perRoomInteriors: moneyInputValue(settings.feeRules.perRoomCents.interiors_finishes),
    perRoomFull: moneyInputValue(settings.feeRules.perRoomCents.full_interior_design),
    percent: percentText(settings.feeRules.percentBps),
    fixed: moneyInputValue(settings.feeRules.fixedCents),
    minimum: moneyInputValue(settings.feeRules.minimumCents),
    depositPercent: percentText(settings.depositBps ?? finance.depositPercentBps),
    balanceDays: String(settings.balanceBusinessDays),
    hourlyRate: moneyInputValue(settings.hourlyRateCents),
    revisionRounds: String(settings.revisionRounds),
  };
  const payment = {
    paymentDays: String(settings.terms.paymentDays),
    chargeInterest: choices.interest,
    interestRate: percentText(settings.terms.interestRateBps),
    orderDeposit: percentText(settings.terms.orderDepositBps),
    damageReportDays: String(settings.terms.damageReportDays),
    storageDays: String(settings.terms.storageDays),
  };
  const types = Object.fromEntries(
    proposalTypes.map((t) => {
      const d = settings.types[t];
      return [t, { serviceName: d.serviceName, scope: d.scope.map((p) => ({ heading: p.heading, list: asList(p.body) })), deliverables: asList(d.deliverables) }];
    }),
  ) as Parameters<typeof TypesSection>[0]["initial"];
  const expiry = (["7", "14", "30", "60"] as const).find((d) => d === String(settings.expiryDays)) ?? "14";
  const reminderDays = (["1", "2", "3", "5", "7"] as const).find((d) => d === String(settings.sending.reminderDays)) ?? "3";
  const sending = { expiryDays: expiry, message: settings.sending.message, reminders: settings.sending.reminderDays > 0, reminderDays };

  return (
    <SettingsPage>
      <SettingsHeader
        title="Proposals"
        intro="Set these once and every proposal starts from them."
        route="/settings/proposals"
        actions={
          <Link href="/settings/proposals/preview" className={settingsHeaderLink}>
            <Eye aria-hidden className="size-4" strokeWidth={1.7} />
            Preview Proposal
          </Link>
        }
      />

      {/* While setup is unfinished, the tab row is the stepper: each setup step numbered, a tick once done, and how
          many are done at the end of the row. Once all are done it is a plain row of tabs. */}
      <div data-guide="settings.proposals" className="rise flex flex-wrap items-end gap-x-4 border-b border-border/80">
        <SectionTabs
          label="Proposal settings"
          current={section}
          sticky={false}
          className="min-w-0 flex-1 border-b-0"
          items={proposalTabs.map((t) => {
            const index = steps.findIndex((step) => step.key === t.key);
            const Icon = tabIcons[t.key];
            const icon = setupDone || index < 0 ? <Icon /> : doneBy.get(t.key) ? <Check className="text-sage" /> : <span className="flex size-[18px] items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground tabular-nums lining-nums">{index + 1}</span>;
            return { key: t.key, label: t.label, href: proposalTabHref(t.key, Boolean(guide)), icon };
          })}
        />
        {setupDone ? null : (
          <p className="flex shrink-0 items-center gap-3 pb-3 text-[13px] text-muted-foreground tabular-nums lining-nums">
            {guide?.back ? (
              <Link href={guide.back} className="inline-flex min-h-11 items-center gap-1 hover:text-foreground pointer-fine:min-h-0">
                <ArrowLeft aria-hidden className="size-3.5" strokeWidth={1.8} />
                Back
              </Link>
            ) : null}
            <span>
              {done} of {steps.length} done
            </span>
          </p>
        )}
      </div>

      <div className="rise mt-6 min-w-0 max-w-3xl data-[wide]:max-w-none" data-wide={section === "types" ? "" : undefined}>
        {section === "sending" && blocker ? (
          <p className="mb-5 flex items-center gap-1.5 text-sm text-clay">
            <CircleAlert aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            {blocker.text}
          </p>
        ) : null}

        {section === "studio" ? <StudioSection key={keyOf(studio)} initial={studio} logoUrl={branding?.logoUrl ?? null} next={next} /> : null}
        {section === "fees" ? <FeesSection key={keyOf(fees)} initial={fees} financeDeposit={`${percentText(finance.depositPercentBps)}%`} next={next} /> : null}
        {section === "payment" ? <PaymentSection key={keyOf(payment)} initial={payment} next={next} /> : null}
        {section === "types" ? <TypesSection key={keyOf(types)} initial={types} revisionRounds={String(settings.revisionRounds)} next={next} /> : null}
        {section === "sending" ? <SendingSection key={keyOf(sending)} initial={sending} studioName={s.legalName || ctx.studio.name} /> : null}

        {section === "terms" ? (
          <div className="grid gap-6">
            {pending ? (
              <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <StatusLabel tone="attention">New Wording to Look At</StatusLabel>
                <Link href="/settings/proposals/terms" className="font-medium underline underline-offset-4">
                  See What Changed
                </Link>
              </p>
            ) : null}
            <SettingsCard
              title="Studio Anju's Standard Terms"
              line="Plain English terms for an interior design studio in Queensland."
              status={settings.setup.terms ? { tone: "good", text: "Reviewed" } : { tone: "attention", text: "To Review" }}
            >
              <ul aria-label="Standard terms" className="grid gap-1.5 text-sm leading-relaxed">
                {termsSummary.map((line) => (
                  <li key={line} className="flex gap-2.5">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--success)]" strokeWidth={2.2} />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Link href="/settings/proposals/preview" className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground pointer-coarse:h-11">
                  <FileText aria-hidden className="size-4" strokeWidth={1.7} />
                  Preview the Full Terms
                </Link>
                {!settings.setup.terms ? <MarkTermsReviewed /> : null}
              </div>
            </SettingsCard>
            <TermChoicesForm key={keyOf(choices)} initial={choices} />
            <p className="text-sm leading-relaxed text-muted-foreground">
              The standard terms are a starting point, not legal advice. Have your own lawyer read them.{" "}
              <Link href="/settings/proposals/terms" className="font-medium text-foreground underline underline-offset-4">
                Edit Single Terms for Your Lawyer
              </Link>
            </p>
          </div>
        ) : null}
      </div>
    </SettingsPage>
  );
}

import { eq } from "drizzle-orm";
import { ArrowLeft, Check, CircleAlert, Eye, FileText, Send } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarkTermsReviewed } from "@/components/proposals/settings-shell";
import { FeesSection, PaymentSection, SendingSection, StudioSection, TermChoicesForm, TypesSection } from "@/components/proposals/settings-sections";
import { quietHeaderButton } from "@/components/section/header-actions";
import { SectionTabs } from "@/components/section/section-tabs";
import { PageHeader } from "@/components/shell/page-header";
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
    <>
      <PageHeader title="Proposals" intro="Set these once and every proposal starts from them." route="/settings/proposals">
        <Link href="/settings/proposals/preview" className={quietHeaderButton}>
          <Eye aria-hidden className="size-4" strokeWidth={1.7} />
          Preview Proposal
        </Link>
      </PageHeader>

      <section aria-label="Setup" data-guide="settings.proposals" className="rise -mt-6 mb-5 max-w-3xl">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <p className="text-sm font-medium tabular-nums lining-nums">{done === steps.length ? "Setup Done" : `Setup ${done} of ${steps.length} Done`}</p>
          <div aria-hidden className="h-1 min-w-24 flex-1 overflow-hidden rounded-full bg-muted sm:max-w-56">
            <div className="h-full rounded-full bg-[var(--success)] transition-all" style={{ width: `${(done / steps.length) * 100}%` }} />
          </div>
        </div>
        {blocker ? (
          <p className="mt-1.5 text-sm leading-snug text-clay">
            <CircleAlert aria-hidden className="mr-1 inline size-4 align-[-3px]" strokeWidth={1.8} />
            {blocker.text}{" "}
            <Link href={proposalTabHref(blocker.tab)} className="font-medium underline underline-offset-4">
              Fix Now
            </Link>
          </p>
        ) : null}
      </section>

      <SectionTabs
        label="Proposal settings"
        current={section}
        sticky={false}
        items={proposalTabs.map((t) => {
          const step = doneBy.get(t.key);
          return {
            key: t.key,
            label: t.label,
            marker: step === false ? { text: "To Do", tone: "clay" as const } : undefined,
            href: proposalTabHref(t.key, Boolean(guide)),
            icon: step === undefined ? <Send /> : step ? <Check className="text-[var(--success)]" /> : <CircleAlert className="text-clay" />,
          };
        })}
      />

      <div className="rise mt-6 min-w-0">
        {guide ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/[0.06]">
            <p className="text-sm">
              <span className="font-medium tabular-nums lining-nums">
                Step {guide.index} of {guide.total}:
              </span>{" "}
              {guide.label}
            </p>
            {guide.back ? (
              <Link href={guide.back} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground pointer-fine:min-h-0">
                <ArrowLeft aria-hidden className="size-3.5" strokeWidth={1.8} />
                Back
              </Link>
            ) : null}
          </div>
        ) : null}

        {section === "studio" ? <StudioSection key={keyOf(studio)} initial={studio} logoUrl={branding?.logoUrl ?? null} next={next} /> : null}
        {section === "fees" ? <FeesSection key={keyOf(fees)} initial={fees} financeDeposit={`${percentText(finance.depositPercentBps)}%`} next={next} /> : null}
        {section === "payment" ? <PaymentSection key={keyOf(payment)} initial={payment} next={next} /> : null}
        {section === "types" ? <TypesSection key={keyOf(types)} initial={types} revisionRounds={String(settings.revisionRounds)} next={next} /> : null}
        {section === "sending" ? <SendingSection key={keyOf(sending)} initial={sending} studioName={s.legalName || ctx.studio.name} /> : null}

        {section === "terms" ? (
          <div className="grid gap-6">
            {pending ? (
              <p role="status" className="rounded-xl bg-ochre/10 px-4 py-3 text-sm leading-relaxed ring-1 ring-ochre/25">
                The standard terms have new wording for you to look at.{" "}
                <Link href="/settings/proposals/terms" className="font-medium underline underline-offset-4">
                  See What Changed
                </Link>
              </p>
            ) : null}
            <section aria-label="Standard terms" className="rounded-2xl bg-card px-5 py-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-6">
              <div className="flex items-start gap-3">
                <FileText aria-hidden className="mt-0.5 size-5 shrink-0 text-sage" strokeWidth={1.6} />
                <div className="min-w-0">
                  <h2 className="font-sans text-base font-semibold leading-snug">Your Proposals Include Studio Anju&apos;s Standard Terms</h2>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">Plain English terms for an interior design studio in Queensland. In short, they cover:</p>
                </div>
              </div>
              <ul className="mt-3 grid gap-1.5 text-sm leading-relaxed sm:pl-8">
                {termsSummary.map((line) => (
                  <li key={line} className="flex gap-2.5">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--success)]" strokeWidth={2.2} />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-3 sm:pl-8">
                <Link href="/settings/proposals/preview" className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground pointer-coarse:h-11">
                  <Eye aria-hidden className="size-4" />
                  Preview the Full Terms
                </Link>
                {!settings.setup.terms ? <MarkTermsReviewed /> : null}
              </div>
            </section>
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
    </>
  );
}

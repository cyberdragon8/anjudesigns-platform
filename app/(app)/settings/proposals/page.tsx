import { eq } from "drizzle-orm";
import { Check, Eye, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarkTermsReviewed } from "@/components/proposals/settings-shell";
import { FeesSection, PaymentSection, SendingSection, StudioSection, TermChoicesForm, TypesSection } from "@/components/proposals/settings-sections";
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
import { isSettingsSection, settingsSections, setupSteps, type SettingsSection } from "@/lib/proposals/setup";
import { proposalTypes } from "@/lib/proposals/types";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Proposal Settings" };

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

export default async function ProposalSettingsPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const [ctx, query] = await Promise.all([requirePermission("studio.manage_pricing_policy"), searchParams]);
  const [settings, finance, [branding]] = await Promise.all([
    getProposalSettings(ctx.studio.id),
    getFinanceSettings(ctx.studio.id),
    db.select({ logoUrl: studioBranding.logoUrl }).from(studioBranding).where(eq(studioBranding.studioId, ctx.studio.id)).limit(1),
  ]);
  const steps = setupSteps(settings);
  const done = steps.filter((s) => s.done).length;
  const firstOpen = steps.find((s) => !s.done)?.key;
  const section: SettingsSection = isSettingsSection(query.section) ? query.section : (firstOpen ?? "studio");
  const current = settingsSections.find((x) => x.key === section)!;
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
      <PageHeader title="Proposal Settings" intro="Set these once and every proposal starts from them. Each proposal can still be changed before you send it." route="/settings/proposals" />

      <section aria-label="Setup" className="rise -mt-6 mb-8 rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-heading text-[1.35rem] leading-tight">{done === steps.length ? "All set up" : `${done} of ${steps.length} done`}</p>
          {!steps[0].done ? <p className="text-sm font-medium text-destructive">Proposals cannot be sent until your studio details are added.</p> : null}
        </div>
        <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-[var(--success)] transition-all" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <ol className="mt-4 grid gap-1 sm:grid-cols-5">
          {steps.map((step) => (
            <li key={step.key}>
              <Link href={`/settings/proposals?section=${step.key}`} className="flex min-h-11 items-start gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-muted">
                <span aria-hidden className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ring-1", step.done ? "bg-[var(--success)] text-white ring-[var(--success)]" : "ring-foreground/25")}>
                  {step.done ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">
                    {step.label}
                    <span className="sr-only">{step.done ? ", done" : ", to do"}</span>
                  </span>
                  {!step.done ? <span className="block text-xs leading-snug text-muted-foreground">{step.missing}</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="-mx-5 flex gap-1 overflow-x-auto px-5 pb-1 lg:sticky lg:top-6 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
          {settingsSections.map((item) => {
            const on = item.key === section;
            return (
              <Link
                key={item.key}
                href={`/settings/proposals?section=${item.key}`}
                aria-current={on ? "page" : undefined}
                className={cn("flex min-h-11 shrink-0 flex-col justify-center rounded-xl px-3.5 py-2 transition-colors", on ? "bg-foreground text-background" : "hover:bg-muted")}
              >
                <span className="text-[14.5px] font-medium">{item.label}</span>
                <span className={cn("hidden text-xs leading-snug lg:block", on ? "text-background/70" : "text-muted-foreground")}>{item.text}</span>
              </Link>
            );
          })}
        </nav>

        <div className="rise min-w-0">
          <h2 className="mb-1 text-[1.9rem] leading-tight">{current.label}</h2>
          <p className="mb-5 text-muted-foreground">{current.text}.</p>

          {section === "studio" ? <StudioSection key={keyOf(studio)} initial={studio} logoUrl={branding?.logoUrl ?? null} /> : null}
          {section === "fees" ? <FeesSection key={keyOf(fees)} initial={fees} financeDeposit={`${percentText(finance.depositPercentBps)}%`} /> : null}
          {section === "payment" ? <PaymentSection key={keyOf(payment)} initial={payment} /> : null}
          {section === "types" ? <TypesSection key={keyOf(types)} initial={types} revisionRounds={String(settings.revisionRounds)} /> : null}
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
              <section aria-label="Standard terms" className="rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
                <div className="flex items-start gap-3">
                  <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sage/12 text-sage">
                    <FileText className="size-5" strokeWidth={1.6} />
                  </span>
                  <div>
                    <h3 className="font-heading text-[1.4rem] leading-tight">Your Proposals Include Studio Anju&apos;s Standard Terms</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Written in plain English for an interior design studio in Queensland. In short, they cover:</p>
                  </div>
                </div>
                <ul className="mt-4 grid gap-2 text-[15px] leading-relaxed sm:pl-[3.25rem]">
                  {termsSummary.map((line) => (
                    <li key={line} className="flex gap-2.5">
                      <Check aria-hidden className="mt-1 size-4 shrink-0 text-[var(--success)]" strokeWidth={2.2} />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex flex-wrap items-center gap-3 sm:pl-[3.25rem]">
                  <Link href="/settings/proposals/preview" className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground pointer-coarse:h-11">
                    <Eye aria-hidden className="size-4" />
                    Preview the Full Terms
                  </Link>
                  {!settings.setup.terms ? <MarkTermsReviewed /> : null}
                </div>
              </section>
              <TermChoicesForm key={keyOf(choices)} initial={choices} />
              <p className="text-sm leading-relaxed text-muted-foreground">
                The standard terms are a starting point, not legal advice, and are worth having your own lawyer review.{" "}
                <Link href="/settings/proposals/terms" className="font-medium text-foreground underline underline-offset-4">
                  Edit Individual Terms, for Your Lawyer
                </Link>
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

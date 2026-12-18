import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { ClauseLibraryForm, FeeDefaultsForm, RestoreWording, StudioDetailsForm, WordingForm } from "@/components/proposals/settings-forms";
import { Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { getFinanceSettings } from "@/lib/finance/queries";
import { moneyInputValue } from "@/lib/pricing/money";
import { defaultClauses } from "@/lib/proposals/defaults";
import { termsToForm } from "@/lib/proposals/form";
import { getProposalSettings } from "@/lib/proposals/queries";
import { percentText } from "@/lib/finance/settings";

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

export default async function ProposalSettingsPage() {
  const ctx = await requirePermission("studio.manage_pricing_policy");
  const [settings, finance] = await Promise.all([getProposalSettings(ctx.studio.id), getFinanceSettings(ctx.studio.id)]);
  const s = settings.studio;
  const studio = { legalName: s.legalName, abn: s.abn, address: s.address, phone: s.phone, email: s.email, website: s.website, contactLines: s.contactLines.join("\n"), signatories: s.signatories.join("\n") };
  const fees = {
    hourlyRate: moneyInputValue(settings.hourlyRateCents),
    revisionRounds: String(settings.revisionRounds),
    expiryDays: String(settings.expiryDays),
    feeMethod: settings.feeRules.method,
    perRoomFurniture: moneyInputValue(settings.feeRules.perRoomCents.furniture_styling),
    perRoomInteriors: moneyInputValue(settings.feeRules.perRoomCents.interiors_finishes),
    perRoomFull: moneyInputValue(settings.feeRules.perRoomCents.full_interior_design),
    percent: percentText(settings.feeRules.percentBps),
    minimum: moneyInputValue(settings.feeRules.minimumCents),
    ...termsToForm(settings.terms),
  };
  const wording = { projectText: settings.projectText, feeText: settings.feeText, types: settings.types };
  const clauses = { clauses: settings.clauses };
  const changed = defaultClauses.filter((c) => c.version > 1);
  const added = defaultClauses.filter((c) => c.version === 1 && c.change);

  return (
    <>
      <PageHeader title="Proposal Settings" intro="Your studio's details, fees and the standard wording every interior design agreement starts from. Each proposal can still be changed before it is sent." route="/settings/proposals" />

      <p className="rise -mt-6 mb-6 max-w-3xl rounded-2xl bg-muted/70 px-5 py-4 text-[15px] leading-relaxed ring-1 ring-foreground/[0.07] sm:px-6">
        <span className="font-semibold">A starting point, not legal advice.</span> The standard terms were drafted for an interior design studio in Queensland and have not been reviewed by a lawyer. Have your own lawyer review them, and your own changes, before you rely on them. Only your studio sees this note.
      </p>

      {!s.legalName || !s.address ? (
        <p role="status" className="rise -mt-6 mb-8 max-w-3xl rounded-2xl bg-ochre/10 px-5 py-4 leading-relaxed ring-1 ring-ochre/25 sm:px-6">
          <span className="font-semibold">Add your legal name and address first.</span> Proposals cannot be sent until the Designer party of the agreement is filled in.
        </p>
      ) : null}

      <div className="grid gap-6 sm:gap-8">
        <Panel className="rise" id="studio" title="Studio Details" description="The Designer party on every agreement, and the contacts at the foot of each page.">
          <StudioDetailsForm key={keyOf(studio)} initial={studio} />
        </Panel>
        <Panel className="rise" id="fees" title="Fees and Defaults" description="The hourly rate, rounds of revisions, how long a client has to sign, and how a fee is suggested.">
          <FeeDefaultsForm
            key={keyOf(fees)}
            initial={fees}
            depositText={`${percentText(finance.depositPercentBps)}%`}
            gstText={finance.gstRegistered ? "GST is added at 10% because your studio is registered for GST." : "No GST is added because your studio is not registered for GST."}
          />
          <p className="mt-4 text-sm text-muted-foreground">
            GST registration and the deposit share are set in{" "}
            <Link href="/settings/accounting" className="underline underline-offset-4">
              Accounting
            </Link>
            .
          </p>
        </Panel>
        <Panel className="rise" id="wording" title="Standard Wording" description="The opening paragraph, payment terms and the scope for each type of proposal." action={<RestoreWording />}>
          <WordingForm key={keyOf(wording)} initial={wording} />
        </Panel>
        <Panel className="rise" id="what-changed" title="What Changed in the Standard Terms" description="The standard terms were reviewed in December 2026 against the Australian Consumer Law and good practice for a Queensland design studio.">
          {settings.clauseNotices.length || settings.feeTextNeedsReview ? (
            <p role="status" className="mb-4 rounded-xl bg-ochre/10 px-4 py-3 text-sm leading-relaxed ring-1 ring-ochre/25">
              {settings.clauseNotices.filter((n) => n.kind === "updated").length ? `${settings.clauseNotices.filter((n) => n.kind === "updated").length} of your clauses have new standard wording to look at. ` : ""}
              {settings.clauseNotices.filter((n) => n.kind === "new").length ? `${settings.clauseNotices.filter((n) => n.kind === "new").length} new clauses have been added to your library, marked New. Save the library to keep them. ` : ""}
              {settings.feeTextNeedsReview ? "Your payment terms say the design fee is non-refundable without saying the law still applies. Change them under Standard Wording." : ""}
            </p>
          ) : null}
          <details>
            <summary className="cursor-pointer font-medium underline-offset-4 hover:underline">
              {changed.length} clauses changed, {added.length} added
            </summary>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-medium">Changed</p>
                <ul className="grid gap-2 text-sm leading-relaxed">
                  {changed.map((c) => (
                    <li key={c.key}>
                      <span className="font-medium">{c.heading}.</span> <span className="text-muted-foreground">{c.change}</span>
                    </li>
                  ))}
                  <li>
                    <span className="font-medium">Payment Terms.</span> <span className="text-muted-foreground">The design fee is not refundable only to the extent the law allows.</span>
                  </li>
                </ul>
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">Added</p>
                <ul className="grid gap-1 text-sm leading-relaxed">
                  {added.map((c) => (
                    <li key={c.key}>
                      {c.heading}
                      {c.enabledByDefault ? "" : ", off by default"}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </details>
        </Panel>
        <Panel className="rise" id="clauses" title="Clause Library" description="The terms and conditions, by subject. Ticked clauses are included in new proposals of the types each is switched on for. Each proposal can switch clauses on or off and change their wording.">
          <ClauseLibraryForm key={keyOf(clauses)} initial={clauses} newKeys={settings.clauseNotices.filter((n) => n.kind === "new").map((n) => n.key)} />
        </Panel>
      </div>
    </>
  );
}

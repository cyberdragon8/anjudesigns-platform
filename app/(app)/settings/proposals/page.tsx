import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { ClauseLibraryForm, FeeDefaultsForm, RestoreWording, StudioDetailsForm, WordingForm } from "@/components/proposals/settings-forms";
import { Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { getFinanceSettings } from "@/lib/finance/queries";
import { moneyInputValue } from "@/lib/pricing/money";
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
  };
  const wording = { projectText: settings.projectText, feeText: settings.feeText, types: settings.types };
  const clauses = { clauses: settings.clauses };

  return (
    <>
      <PageHeader title="Proposal Settings" intro="Your studio's details, fees and the standard wording every interior design agreement starts from. Each proposal can still be changed before it is sent." route="/settings/proposals" />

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
        <Panel className="rise" id="clauses" title="Clause Library" description="The terms and conditions. Ticked clauses are included in new proposals. Each proposal can switch clauses on or off and change their wording.">
          <ClauseLibraryForm key={keyOf(clauses)} initial={clauses} />
        </Panel>
      </div>
    </>
  );
}

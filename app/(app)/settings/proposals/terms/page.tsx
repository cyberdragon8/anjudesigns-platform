import type { Metadata } from "next";
import { ClauseLibraryForm, OpeningWordingForm, RestoreWording } from "@/components/proposals/settings-forms";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { getProposalSettings } from "@/lib/proposals/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Edit the Terms" };

const keyOf = (value: unknown) => {
  const text = JSON.stringify(value);
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return String(h);
};

// Every term on its own, for a studio working through them with its lawyer.
export default async function EditTermsPage() {
  const ctx = await requirePermission("studio.manage_pricing_policy");
  const settings = await getProposalSettings(ctx.studio.id);
  const notices = settings.clauseNotices;
  const wording = { projectText: settings.projectText, feeText: settings.feeText };
  const terms = { clauses: settings.clauses };

  return (
    <>
      <Breadcrumbs items={[{ label: "Proposal Settings", href: "/settings/proposals?section=terms" }, { label: "Edit the Terms" }]} />
      <PageHeader title="Edit the Terms" intro="Every standard term, grouped by subject, for going through with your lawyer. Most studios never need this page." route="/settings/proposals/terms" />

      <p className="rise -mt-6 mb-6 max-w-3xl rounded-2xl bg-muted/70 px-5 py-4 text-[15px] leading-relaxed ring-1 ring-foreground/[0.07] sm:px-6">
        <span className="font-semibold">A starting point, not legal advice.</span> The standard terms were written for an interior design studio in Queensland and have not been reviewed by a lawyer. Have your own lawyer review them, and any changes you make, before you rely on them.
      </p>

      {notices.length || settings.feeTextNeedsReview ? (
        <div role="status" className="rise mb-6 rounded-2xl bg-ochre/10 px-5 py-4 text-sm leading-relaxed ring-1 ring-ochre/25 sm:px-6">
          <p className="font-medium">The standard terms have changed since you last saved yours.</p>
          <ul className="mt-2 grid gap-1">
            {notices.map((n) => (
              <li key={n.key}>
                <span className="font-medium">{n.heading}:</span> {n.kind === "new" ? "a new term, added to yours below and marked New. Save to keep it." : (n.change ?? "new wording is available.")}
              </li>
            ))}
            {settings.feeTextNeedsReview ? <li>Your payment wording says the design fee is non-refundable without saying the law still applies. Change it below.</li> : null}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-6 sm:gap-8">
        <Panel className="rise" title="Opening and Payment Wording" description="The paragraph that opens every proposal, and the wording under the design fee." action={<RestoreWording />}>
          <OpeningWordingForm key={keyOf(wording)} initial={wording} />
        </Panel>
        <Panel className="rise" title="Terms and Conditions" description="Ticked terms are in new proposals for the kinds of proposal each applies to. Open a term to change its wording, or put it back to the standard wording.">
          <ClauseLibraryForm key={keyOf(terms)} initial={terms} newKeys={notices.filter((n) => n.kind === "new").map((n) => n.key)} />
        </Panel>
      </div>
    </>
  );
}

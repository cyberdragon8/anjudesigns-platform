import type { Metadata } from "next";
import Link from "next/link";
import { AgreementView } from "@/components/proposals/agreement-view";
import { ArrowLeft } from "lucide-react";
import { SettingsHeader, SettingsPage } from "@/components/settings/page-parts";
import { requirePermission } from "@/lib/auth/session";
import { getFinanceSettings } from "@/lib/finance/queries";
import { suggestFee } from "@/lib/proposals/fees";
import { getProposalSettings } from "@/lib/proposals/queries";
import { newAgreementContent, renderAgreement } from "@/lib/proposals/render";
import { isProposalType, proposalTypeLabels, proposalTypes, type ProposalType } from "@/lib/proposals/types";
import { cn } from "@/lib/utils";
import { todayInBrisbane } from "@/lib/xero/drafts";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Preview the Terms" };

// A sample proposal from the studio's settings, exactly as a client would read it.
export default async function PreviewTermsPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const [ctx, query] = await Promise.all([requirePermission("studio.manage_pricing_policy"), searchParams]);
  const [settings, finance] = await Promise.all([getProposalSettings(ctx.studio.id), getFinanceSettings(ctx.studio.id)]);
  const type: ProposalType = isProposalType(query.type) ? query.type : "furniture_styling";
  const facts = { clientName: "Your Client", contactName: "", email: "client@example.com", phone: "", siteAddress: "12 Sample Street, Brisbane QLD 4000", rooms: ["Living Room", "Dining Room", "Main Bedroom"], budgetCents: 80_000_00 };
  const fee = suggestFee({ rules: settings.feeRules, type, roomCount: facts.rooms.length, budgetCents: facts.budgetCents });
  const content = newAgreementContent({ settings, type, facts, gstRegistered: finance.gstRegistered, depositBps: finance.depositPercentBps, feeCents: fee.cents });
  const doc = renderAgreement({ ...content, date: todayInBrisbane() }, type);

  return (
    <SettingsPage>
      <SettingsHeader
        title="Preview the Terms"
        intro="A sample proposal for a made up client, exactly as a client reads it."
        route="/settings/proposals/preview"
        back={
          <Link href="/settings/proposals?section=terms" className="inline-flex min-h-11 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground pointer-fine:min-h-0">
            <ArrowLeft aria-hidden className="size-3.5" strokeWidth={1.8} />
            Proposals
          </Link>
        }
      />
      <nav aria-label="Kind of proposal" className="rise mb-6 flex flex-wrap gap-2">
        {proposalTypes.map((t) => (
          <Link
            key={t}
            href={`/settings/proposals/preview?type=${t}`}
            aria-current={t === type ? "page" : undefined}
            className={cn("inline-flex h-10 items-center rounded-md px-4 text-sm font-medium ring-1 ring-inset pointer-coarse:h-11", t === type ? "bg-foreground text-background ring-foreground" : "bg-card ring-foreground/15 hover:ring-foreground/35")}
          >
            {proposalTypeLabels[t]}
          </Link>
        ))}
      </nav>
      <div className="rise mx-auto max-w-3xl rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-10">
        <AgreementView document={doc} />
      </div>
    </SettingsPage>
  );
}

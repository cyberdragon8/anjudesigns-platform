import type { Metadata } from "next";
import { HelpTip } from "@/components/help-tip";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { getBranding } from "./actions";
import { BrandingForm } from "./branding-form";
import { LogoUpload } from "./logo-upload";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Studio Branding" };

export default async function BrandingPage() {
  const ctx = await requirePermission("studio.manage_branding");
  const branding = await getBranding(ctx.studio.id);

  return (
    <>
      <PageHeader title="Studio Branding" intro="The logo and colours used on client presentations, proposals and emails." route="/settings/branding" />

      <div className="grid gap-6 sm:gap-8">
        <Panel
          className="rise"
          title={
            <span className="flex items-center gap-2">
              Logo <HelpTip tip="branding.logo" />
            </span>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex h-44 items-center justify-center rounded-xl bg-white p-6 ring-1 ring-foreground/[0.08]">
              {branding?.logoUrl ? // eslint-disable-next-line @next/next/no-img-element -- studio logo, may be an uploaded file
                <img src={branding.logoUrl} alt={`${ctx.studio.name} logo on a light background`} className="max-h-20 max-w-60 object-contain" /> : <p className="text-sm text-neutral-600">No logo yet</p>}
            </div>
            <div className="flex h-44 items-center justify-center rounded-xl bg-[#1a1714] p-6">
              {branding?.logoOnDarkUrl ? // eslint-disable-next-line @next/next/no-img-element -- studio logo, may be an uploaded file
                <img src={branding.logoOnDarkUrl} alt={`${ctx.studio.name} logo on a dark background`} className="max-h-20 max-w-60 object-contain" /> : <p className="text-sm text-neutral-300">No logo yet</p>}
            </div>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <LogoUpload which="light" label="Replace Logo for Light Backgrounds" />
            <LogoUpload which="dark" label="Replace Logo for Dark Backgrounds" />
          </div>
        </Panel>

        <Panel className="rise" title="Colours">
          <BrandingForm
            studioName={ctx.studio.name}
            initial={{ primaryColor: branding?.primaryColor ?? "#1a1714", accentColor: branding?.accentColor ?? "#c4453f" }}
          />
        </Panel>
      </div>
    </>
  );
}

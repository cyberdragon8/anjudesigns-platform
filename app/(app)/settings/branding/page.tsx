import type { Metadata } from "next";
import { SettingsCard, StatusItem, StatusStrip } from "@/components/email/settings-kit";
import { HelpTip } from "@/components/help-tip";
import { SectionHeader } from "@/components/shell/page-header";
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
  const hasLogo = Boolean(branding?.logoUrl);
  const hasColours = Boolean(branding?.primaryColor);

  return (
    <>
      <SectionHeader title="Studio Branding" intro="Your logo and colours on presentations, proposals and emails." route="/settings/branding" />

      <div className="grid gap-6">
        {!hasLogo || !hasColours ? (
          <StatusStrip label="Branding status">
            <StatusItem label="Logo" state={hasLogo ? "Ready" : "Not Added"} tone={hasLogo ? "good" : "attention"} action={hasLogo ? null : <a href="#logo">Upload Your Logo</a>} />
            <StatusItem label="Colours" state={hasColours ? "Ready" : "Using Defaults"} tone={hasColours ? "good" : "attention"} action={hasColours ? null : <a href="#colours">Choose Colours</a>} />
          </StatusStrip>
        ) : null}

        <SettingsCard
          id="logo"
          guide="branding.logo"
          title="Logo"
          line={
            <span className="inline-flex items-center gap-1">
              One for light backgrounds and one for dark. PNG, JPG or WebP, under 2 MB. <HelpTip tip="branding.logo" />
            </span>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-3">
              <div className="flex h-28 items-center justify-center rounded-lg bg-white p-4 ring-1 ring-foreground/[0.08]">
                {branding?.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- studio logo, may be an uploaded file
                  <img src={branding.logoUrl} alt={`${ctx.studio.name} logo on a light background`} className="max-h-16 max-w-52 object-contain" />
                ) : (
                  <p className="text-sm text-neutral-600">No logo yet</p>
                )}
              </div>
              <LogoUpload which="light" label="Replace Logo for Light Backgrounds" />
            </div>
            <div className="grid gap-3">
              <div className="flex h-28 items-center justify-center rounded-lg bg-[#1a1714] p-4">
                {branding?.logoOnDarkUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- studio logo, may be an uploaded file
                  <img src={branding.logoOnDarkUrl} alt={`${ctx.studio.name} logo on a dark background`} className="max-h-16 max-w-52 object-contain" />
                ) : (
                  <p className="text-sm text-neutral-300">No logo yet</p>
                )}
              </div>
              <LogoUpload which="dark" label="Replace Logo for Dark Backgrounds" />
            </div>
          </div>
        </SettingsCard>

        <SettingsCard id="colours" title="Colours" line="The preview changes as you type.">
          <BrandingForm studioName={ctx.studio.name} logoUrl={branding?.logoUrl ?? null} initial={{ primaryColor: branding?.primaryColor ?? "#1a1714", accentColor: branding?.accentColor ?? "#c4453f" }} />
        </SettingsCard>
      </div>
    </>
  );
}

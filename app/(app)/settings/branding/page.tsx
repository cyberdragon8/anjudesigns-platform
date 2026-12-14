import type { Metadata } from "next";
import { HelpTip } from "@/components/help-tip";
import { PageHeader } from "@/components/shell/page-header";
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

      <section className="rise" style={{ animationDelay: "80ms" }}>
        <h2 className="flex items-center gap-2 text-2xl">
          Logo <HelpTip tip="branding.logo" />
        </h2>
        <div className="mt-4 grid gap-px border border-border bg-border sm:grid-cols-2">
          <div className="flex h-36 items-center justify-center bg-white p-6">
            {branding?.logoUrl ? // eslint-disable-next-line @next/next/no-img-element -- studio logo, may be an uploaded file
              <img src={branding.logoUrl} alt={`${ctx.studio.name} logo on a light background`} className="max-h-20 max-w-60 object-contain" /> : <p className="text-sm text-neutral-600">No logo yet</p>}
          </div>
          <div className="flex h-36 items-center justify-center bg-[#1a1714] p-6">
            {branding?.logoOnDarkUrl ? // eslint-disable-next-line @next/next/no-img-element -- studio logo, may be an uploaded file
              <img src={branding.logoOnDarkUrl} alt={`${ctx.studio.name} logo on a dark background`} className="max-h-20 max-w-60 object-contain" /> : <p className="text-sm text-neutral-300">No logo yet</p>}
          </div>
        </div>
        <div className="mt-5 grid max-w-3xl gap-5 sm:grid-cols-2">
          <LogoUpload which="light" label="Replace Logo for Light Backgrounds" />
          <LogoUpload which="dark" label="Replace Logo for Dark Backgrounds" />
        </div>
      </section>

      <section className="rise mt-12" style={{ animationDelay: "160ms" }}>
        <h2 className="mb-6 text-2xl">Colours</h2>
        <BrandingForm
          studioName={ctx.studio.name}
          initial={{ primaryColor: branding?.primaryColor ?? "#1a1714", accentColor: branding?.accentColor ?? "#c4453f" }}
        />
      </section>
    </>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import { HelpTip } from "@/components/help-tip";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { getBranding } from "./actions";
import { BrandingForm } from "./branding-form";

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
            {branding?.logoUrl ? <Image src={branding.logoUrl} alt={`${ctx.studio.name} logo on a light background`} width={240} height={56} /> : <p className="text-sm text-neutral-600">No logo yet</p>}
          </div>
          <div className="flex h-36 items-center justify-center bg-[#1a1714] p-6">
            {branding?.logoOnDarkUrl ? <Image src={branding.logoOnDarkUrl} alt={`${ctx.studio.name} logo on a dark background`} width={240} height={56} /> : <p className="text-sm text-neutral-300">No logo yet</p>}
          </div>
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

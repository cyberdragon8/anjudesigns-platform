import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SigningView } from "@/components/signatures/signing-view";
import { requireContext } from "@/lib/auth/session";
import { signableHref } from "@/lib/signatures/document";
import { accessBySession } from "@/lib/signatures/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Sign a Document" };

// A client on the project signs here while signed in. Someone from the studio sees the same page without the form.
export default async function PortalSignaturePage({ params }: { params: Promise<{ requestId: string }> }) {
  const ctx = await requireContext();
  const { requestId } = await params;
  const access = await accessBySession(requestId);
  if (!access) notFound();
  const { kind, projectId, targetId } = access.request;
  const studioBack = kind === "agreement" ? `/proposals/${targetId}` : kind === "proposal" ? `/projects/${projectId}/proposal` : `/projects/${projectId}/presentations/${targetId}`;
  const back = ctx.role === "client" ? { href: "/portal", label: "Your Presentations" } : { href: studioBack, label: "Back" };
  const back = ctx.role === "client" ? { href: "/portal", label: "Your Presentations" } : { href: signableHref(access.request.kind, access.request.projectId, access.request.targetId), label: "Back" };
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Link href={back.href} className="mb-6 inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
        {back.label}
      </Link>
      <SigningView access={access} signRef={{ requestId }} />
    </div>
  );
}

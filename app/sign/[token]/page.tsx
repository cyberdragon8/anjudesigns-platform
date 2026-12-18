import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { SigningView, type AfterSigning } from "@/components/signatures/signing-view";
import { db } from "@/lib/db";
import { projectMembers, projects, users } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";
import { privateLinkPage } from "@/lib/metadata";
import { requestState } from "@/lib/signatures/document";
import { accessByToken, type SigningAccess } from "@/lib/signatures/queries";

export const instant = false;
// The same title and shared link for every document, so nothing about the document or its signer shows in a preview.
export const metadata: Metadata = privateLinkPage("A Document to Sign");

type PageProps = { params: Promise<{ token: string }> };

function Unavailable() {
  return (
    <div className="rise max-w-xl">
      <h1 className="text-[2.75rem] leading-[1.02] sm:text-5xl">This Link Is Not Available</h1>
      <p className="mt-5 text-lg leading-relaxed text-foreground/80">It may have been cancelled or replaced by a newer email. Check for a more recent email from your designer, or ask them to send it again.</p>
    </div>
  );
}

function Expired({ access }: { access: SigningAccess }) {
  return (
    <div className="rise max-w-xl">
      <p className="eyebrow mb-3">{access.studioName}</p>
      <h1 className="text-[2.75rem] leading-[1.02] sm:text-5xl">This Link Has Expired</h1>
      <p className="mt-5 text-lg leading-relaxed text-foreground/80">
        The link to &ldquo;{access.request.title}&rdquo; stopped working on {formatTimestamp(access.request.expiresAt)}. Ask your designer at {access.studioName} for a new one. It only takes them a moment, and the new link comes by email.
      </p>
    </div>
  );
}

// Once an agreement is signed, the signer is told about their new client portal, if they were given one.
async function afterSigning(access: SigningAccess, token: string): Promise<AfterSigning | undefined> {
  const { request } = access;
  if (request.kind !== "agreement" || request.status !== "signed") return undefined;
  let portal: AfterSigning["portal"] = null;
  if (request.projectId) {
    const [member] = await db
      .select({ projectName: projects.name, email: users.email })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .innerJoin(projects, eq(projectMembers.projectId, projects.id))
      .where(and(eq(projectMembers.studioId, request.studioId), eq(projectMembers.projectId, request.projectId), eq(users.email, request.recipientEmail.toLowerCase())))
      .limit(1);
    portal = member ?? null;
  }
  return { portal, pdfHref: `/sign/${token}/pdf` };
}

// Opening the page only shows the document. Nothing is signed until the person types their name, ticks the box
// and presses Sign, so a mail app previewing the link changes nothing.
async function Signing({ params }: PageProps) {
  const { token } = await params;
  const access = await accessByToken(token);
  if (!access) return <Unavailable />;
  if (requestState(access.request) === "expired") return <Expired access={access} />;
  return <SigningView access={access} signRef={{ token }} after={await afterSigning(access, token)} />;
}

export default function SignPage({ params }: PageProps) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <Logo className="mb-10 h-8" />
      <Suspense fallback={<p className="text-muted-foreground">Loading</p>}>
        <Signing params={params} />
      </Suspense>
    </main>
  );
}

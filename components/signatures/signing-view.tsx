import { Pill } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { requestState, requestStateLabels, requestStateTones } from "@/lib/signatures/document";
import type { SigningAccess } from "@/lib/signatures/queries";
import { Certificate, DocumentView } from "./document-view";
import { SignForm } from "./sign-form";

// The whole signing screen, used by the emailed link and by signed-in clients. The document is shown read only.
// Below it is the form to sign while it is waiting, or the certificate once it is signed.
export function SigningView({ access, signRef }: { access: SigningAccess; signRef: { token: string } | { requestId: string } }) {
  const { request, signature, viewer } = access;
  const state = requestState(request);
  const canSign = state === "sent" && viewer.kind !== "studio";

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-2">
            {access.studioName}
            {access.projectName ? `, ${access.projectName}` : ""}
          </p>
          <h1 className="text-[2.5rem] leading-[1.05] sm:text-5xl">{state === "signed" ? "Signed Document" : "Please Read and Sign"}</h1>
          <p className="mt-3 text-muted-foreground">
            Sent to {request.recipientName} on {formatTimestamp(request.sentAt)}
            {state === "sent" ? `. Open until ${formatTimestamp(request.expiresAt)}.` : "."}
          </p>
        </div>
        <Pill tone={requestStateTones[state]}>{requestStateLabels[state]}</Pill>
      </header>

      <div className="rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-10">
        <DocumentView document={request.snapshot} />
      </div>

      {state === "signed" && signature ? <Certificate signature={signature} documentHash={request.documentHash} /> : null}

      {canSign ? (
        <section aria-label="Sign" className="rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
          <h2 className="mb-1 text-[1.75rem] leading-tight">Sign This Document</h2>
          <p className="mb-6 max-w-2xl text-muted-foreground">Once you sign, the document is locked and {access.studioName} is told straight away. You can come back to this page to see your signed copy.</p>
          <SignForm signRef={signRef} suggestedName={viewer.name} />
        </section>
      ) : null}

      {state === "sent" && viewer.kind === "studio" ? <Notice>This is how the client sees it. Only the person it was sent to can sign.</Notice> : null}
      {state === "declined" ? <Notice>This was declined{request.respondedAt ? ` on ${formatTimestamp(request.respondedAt)}` : ""}. Your designer has been told and will be in touch.</Notice> : null}
      {state === "cancelled" ? <Notice>This request was cancelled by {access.studioName}. There is nothing to sign.</Notice> : null}
      {state === "expired" ? <Notice>The time to sign this has passed. Ask {access.studioName} to send it again.</Notice> : null}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="rounded-2xl bg-card px-6 py-5 leading-relaxed shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-8">
      {children}
    </p>
  );
}

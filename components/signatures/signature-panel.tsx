import { Panel } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { projectSignatureKinds, requestState, requestStateLabels, requestStateTones } from "@/lib/signatures/document";
import { requestsFor, signerChoices } from "@/lib/signatures/queries";
import { RequestList, SendForSignature, type RequestRow } from "./studio-controls";

// The studio's view of signatures for one proposal or presentation: send it, and see where each request is up to.
export async function SignaturePanel({
  studioId,
  projectId,
  kind,
  targetId,
  blocked,
}: {
  studioId: string;
  projectId: string;
  kind: (typeof projectSignatureKinds)[number];
  targetId: string;
  // Why it cannot be sent yet, such as an unpublished presentation.
  blocked?: string | null;
}) {
  const [rows, recipients] = await Promise.all([requestsFor(studioId, kind, targetId), signerChoices(studioId, projectId)]);
  const now = new Date();
  const list: RequestRow[] = rows.map(({ request, signature }) => {
    const state = requestState(request, now);
    const detail =
      state === "signed" && signature
        ? `Signed as ${signature.typedName} on ${formatTimestamp(signature.signedAt)}`
        : state === "declined"
          ? `Declined ${request.respondedAt ? formatTimestamp(request.respondedAt) : ""}`.trim()
          : state === "cancelled"
            ? `Cancelled ${request.respondedAt ? formatTimestamp(request.respondedAt) : ""}`.trim()
            : state === "expired"
              ? `Sent ${formatTimestamp(request.sentAt)}, expired ${formatTimestamp(request.expiresAt)}`
              : `Sent ${formatTimestamp(request.sentAt)}, open until ${formatTimestamp(request.expiresAt)}`;
    return { id: request.id, state, label: requestStateLabels[state], tone: requestStateTones[state], recipient: request.recipientName, detail, note: state === "declined" ? request.declineReason : null };
  });
  const waiting = list.some((r) => r.state === "sent");
  const signedProposal = kind === "proposal" && list.some((r) => r.state === "signed");
  const description =
    kind === "proposal"
      ? "The client reads the proposal and signs it with their name, on any device. While it is out for signature, and once it is signed, the proposal cannot be edited."
      : kind === "variation"
        ? "The client reads the variation and signs it with their name, on any device. Once they sign, the schedule is changed to match. While it is out for signature it cannot be edited."
        : "The client signs off the furniture and finishes in this presentation, at the prices shown, as their final selections.";

  return (
    <section aria-label="Signature" id="signature" className="rise">
      <Panel as="div" title="Signature" description={description} flush={list.length > 0}>
        {list.length ? <RequestList rows={list} /> : null}
        {signedProposal ? (
          <p className={list.length ? "border-t border-border/70 px-6 py-5 text-muted-foreground sm:px-8" : "text-muted-foreground"}>Signed. To change anything, write a new version and send that for signature.</p>
        ) : waiting ? null : blocked ? (
          <p className={list.length ? "border-t border-border/70 px-6 py-5 text-muted-foreground sm:px-8" : "text-muted-foreground"}>{blocked}</p>
        ) : (
          <div className={list.length ? "rounded-b-2xl border-t border-border/70 bg-background/40 px-6 py-6 sm:px-8" : ""}>
            <SendForSignature projectId={projectId} kind={kind} targetId={targetId} recipients={recipients} />
          </div>
        )}
      </Panel>
    </section>
  );
}

import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { button, escapeHtml, layout, note, para, quote, sendEmail } from "@/lib/email";
import { formatTimestamp } from "@/lib/format";
import { signableHref } from "./document";
import type { SignatureRequest } from "./queries";

// Emails for e-signatures. A failed email never undoes the action that sent it.

// project: keeps a copy on the project's mail timeline, with the private signing link taken out.
export async function emailSigningRequest(input: { studioId: string; requestId?: string; to: string; name: string; studioName: string; title: string; link: string; expiresAt: Date; again?: boolean; project?: { studioId: string; projectId: string } }): Promise<boolean> {
  const first = input.name.split(" ")[0] || input.name;
  const lead = `${input.studioName} has ${input.again ? "sent again" : "sent you"} "${input.title}" to read and sign.`;
  try {
    await sendEmail({
      kind: "signing_request",
      studioId: input.studioId,
      related: input.requestId ? { type: "signature_request", id: input.requestId } : undefined,
      to: input.to,
      subject: `Please Sign: ${input.title}`,
      fromName: input.studioName,
      project: input.project,
      text: `Hi ${first},\n\n${lead}\n\nOpen it here to read it and sign:\n${input.link}\n\nThe link works until ${formatTimestamp(input.expiresAt)}. It is meant only for you, so please do not forward it.`,
      html: layout(
        "A Document to Sign",
        `${para(`Hi ${escapeHtml(first)},`)}${para(escapeHtml(lead), true)}${button(input.link, "Read and Sign")}${note(`The link works until ${escapeHtml(formatTimestamp(input.expiresAt))}. It is meant only for you, so please do not forward it.`)}`,
        { eyebrow: input.studioName, preheader: lead },
      ),
    });
    return true;
  } catch (error) {
    console.error("Signing request email failed", error);
    return false;
  }
}

// Tells the person who sent the request that it has been signed or declined.
export async function notifyStudioOfResponse(input: { request: SignatureRequest; signerName: string; outcome: "signed" | "declined"; reason?: string | null; origin: string }) {
  try {
    if (!input.request.sentBy) return;
    const [sender] = await db.select({ email: users.email }).from(users).where(eq(users.id, input.request.sentBy)).limit(1);
    if (!sender) return;
    const link = `${input.origin}${signableHref(input.request.kind, input.request.projectId, input.request.targetId)}`;
    const what = input.outcome === "signed" ? "Signed" : "Declined";
    await sendEmail({
      kind: "signing_outcome_notice",
      studioId: input.request.studioId,
      related: { type: "signature_request", id: input.request.id },
      to: sender.email,
      subject: `${what} by ${input.signerName}: ${input.request.title}`,
      text: `${input.signerName} ${input.outcome} "${input.request.title}".${input.reason ? `\n\n"${input.reason}"` : ""}\n\nOpen it here:\n${link}`,
      html: layout(`${what} by ${input.signerName}`, `${para(`"${escapeHtml(input.request.title)}" has been ${input.outcome}.`, true)}${input.reason ? quote(input.reason) : ""}${button(link, "Open It")}`, { eyebrow: "Signatures" }),
    });
  } catch (error) {
    console.error("Signature notice failed", error);
  }
}

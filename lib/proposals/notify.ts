import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { button, escapeHtml, layout, note, para, quote, sendEmail } from "@/lib/email";
import { formatTimestamp } from "@/lib/format";
import type { Conversion } from "./conversion";

// Emails for interior design agreements. A failed email never undoes the action that sent it.

// message is the studio's own note from Proposal Settings, added under the opening line. A reminder says the
// proposal is still waiting instead of saying it is new. A reminder is an optional message: it goes to one person,
// carries an unsubscribe link, and is skipped when they have opted out, in which case this returns false.
export async function emailAgreementRequest(input: {
  studioId: string;
  agreementId?: string;
  to: string;
  name: string;
  studioName: string;
  title: string;
  siteAddress: string;
  link: string;
  expiresAt: Date;
  again?: boolean;
  reminder?: boolean;
  message?: string;
}): Promise<boolean> {
  const first = input.name.split(" ")[0] || input.name;
  const what = input.siteAddress ? `your ${input.title} for ${input.siteAddress}` : `your ${input.title}`;
  const lead = input.reminder
    ? `A reminder that ${what} from ${input.studioName} is waiting for you to read and sign. Here is a fresh link.`
    : `${input.studioName} has ${input.again ? "sent you a new link to" : "prepared"} ${what}.`;
  const message = input.reminder ? "" : (input.message ?? "").trim();
  const how = "Read it through on any device. When you are ready, tick to accept the terms, type your name and press Sign and Accept. You can also decline and tell us what needs to change.";
  const until = `The link works until ${formatTimestamp(input.expiresAt)}. It is meant only for you, so please do not forward it.`;
  try {
    const result = await sendEmail({
      kind: input.reminder ? "signing_reminder" : "agreement_request",
      studioId: input.studioId,
      related: input.agreementId ? { type: "agreement", id: input.agreementId } : undefined,
      to: input.to,
      subject: input.reminder ? `Reminder, Please Sign: ${input.title}` : `Please Sign: ${input.title}`,
      fromName: input.studioName,
      text: `Hi ${first},\n\n${lead}\n\n${message ? `${message}\n\n` : ""}${how}\n\nOpen it here:\n${input.link}\n\n${until}`,
      html: layout("Your Agreement Is Ready to Sign", `${para(`Hi ${escapeHtml(first)},`)}${para(escapeHtml(lead))}${message ? para(escapeHtml(message).replace(/\n/g, "<br>")) : ""}${para(escapeHtml(how), true)}${button(input.link, "Read and Sign")}${note(escapeHtml(until))}`, {
        eyebrow: input.studioName,
        preheader: lead,
      }),
    });
    return result.ok;
  } catch (error) {
    console.error("Agreement email failed", error);
    return false;
  }
}

// Tells the designer who sent it that the agreement was signed or declined. When signed, it says what was set up.
export async function notifyStudioOfAgreement(input: {
  studioId: string;
  sentBy: string | null;
  title: string;
  clientName: string;
  signerName: string;
  outcome: "signed" | "declined";
  reason?: string | null;
  agreementId: string;
  conversion?: Conversion | null;
  origin: string;
}) {
  try {
    if (!input.sentBy) return;
    const [sender] = await db.select({ email: users.email }).from(users).where(eq(users.id, input.sentBy)).limit(1);
    if (!sender) return;
    const c = input.conversion;
    const link = c ? `${input.origin}/projects/${c.projectId}` : `${input.origin}/proposals/${input.agreementId}`;
    const what = input.outcome === "signed" ? "Signed" : "Declined";
    const done = c
      ? [
          `${c.created ? "The project" : "The existing project"} "${c.projectName}" ${c.created ? "has been set up with its rooms, budget and brief" : "has been linked"}.`,
          c.invoiceId ? "A draft design fee deposit invoice is waiting for you to check and send." : "",
          c.portal === "invited" ? `${input.signerName} has been invited to the client portal.` : c.portal === "skipped" ? "Their email could not be given client portal access. Invite them from the client page." : "",
        ].filter(Boolean)
      : [];
    await sendEmail({
      kind: "signing_outcome_notice",
      studioId: input.studioId,
      related: { type: "agreement", id: input.agreementId },
      to: sender.email,
      subject: `${what} by ${input.signerName}: ${input.title}`,
      text: `${input.signerName} ${input.outcome} the ${input.title} for ${input.clientName}.${input.reason ? `\n\n"${input.reason}"` : ""}${done.length ? `\n\n${done.join("\n")}` : ""}\n\nOpen it here:\n${link}`,
      html: layout(
        `${what} by ${input.signerName}`,
        `${para(`The ${escapeHtml(input.title)} for ${escapeHtml(input.clientName)} has been ${input.outcome}.`, !input.reason && !done.length)}${input.reason ? quote(input.reason) : ""}${done.map((d, i) => para(escapeHtml(d), i === done.length - 1)).join("")}${button(link, c ? "Open the Project" : "Open the Proposal")}`,
        { eyebrow: "Proposals" },
      ),
    });
  } catch (error) {
    console.error("Agreement notice failed", error);
  }
}

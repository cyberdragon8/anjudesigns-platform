import "server-only";
import { budgetRangeLabel, projectTypeLabel, timingLabel, type Enquiry } from "@/lib/validation/enquiry";
import { button, escapeHtml, layout, note, para, quote, sendEmail } from "./index";

// Emails for an enquiry from the studio's website. A failed email never undoes the lead that was saved.
// sendEmail adds the footer that names the sender and says why the person is receiving it, from the kind.

const firstName = (name: string) => name.split(" ")[0] || "there";

/** Tells a studio admin about a new enquiry. Replying goes straight to the person who enquired. */
export async function sendEnquiryNotice(input: { studioId: string; leadId: string; to: string; adminName: string; studioName: string; enquiry: Enquiry; link: string }): Promise<boolean> {
  const e = input.enquiry;
  const facts = [
    `Email: ${e.email}`,
    e.mobile ? `Mobile: ${e.mobile}` : null,
    e.suburb ? `Suburb: ${e.suburb}` : null,
    `Project Type: ${projectTypeLabel(e.projectType)}`,
    e.budgetRange ? `Budget Range: ${budgetRangeLabel(e.budgetRange)}` : null,
    e.timing ? `Timing: ${timingLabel(e.timing)}` : null,
  ].filter((f): f is string => Boolean(f));
  const lead = `${e.fullName} sent an enquiry through the ${input.studioName} website. It has been added to your leads.`;
  try {
    await sendEmail({
      kind: "enquiry_notice",
      studioId: input.studioId,
      related: { type: "lead", id: input.leadId },
      to: input.to,
      replyTo: e.email,
      subject: `New Enquiry From ${e.fullName}`,
      text: `Hi ${firstName(input.adminName)},\n\n${lead}\n\n${facts.join("\n")}\n\nTheir message:\n${e.message}\n\nOpen the lead:\n${input.link}\n\nReply to this email to write straight back to ${firstName(e.fullName)}.`,
      html: layout(
        "A New Enquiry Has Arrived",
        `${para(`Hi ${escapeHtml(firstName(input.adminName))},`)}${para(escapeHtml(lead))}${para(facts.map(escapeHtml).join("<br>"), true)}${quote(e.message.slice(0, 2000))}${button(input.link, "Open the Lead")}${note(`Reply to this email to write straight back to ${escapeHtml(firstName(e.fullName))}.`)}`,
        { eyebrow: "Leads", preheader: `${e.fullName} sent an enquiry through the website.` },
      ),
    });
    return true;
  } catch (error) {
    console.error("Enquiry notice failed", error);
    return false;
  }
}

/** A short thank you to the person who enquired, in the studio's name. */
export async function sendEnquiryAcknowledgement(input: { studioId: string; leadId: string; to: string; name: string; studioName: string; replyTo?: string | null }): Promise<boolean> {
  const first = firstName(input.name);
  const thanks = `Thank you for getting in touch with ${input.studioName}. Your enquiry has arrived safely and we are looking forward to hearing more about your home.`;
  const next = "We will read it through and be in touch soon to talk about what you have in mind.";
  const reply = input.replyTo ? "If anything else comes to mind before then, just reply to this email." : null;
  try {
    await sendEmail({
      kind: "enquiry_acknowledgement",
      studioId: input.studioId,
      related: { type: "lead", id: input.leadId },
      to: input.to,
      fromName: input.studioName,
      replyTo: input.replyTo ?? undefined,
      subject: `Thank You for Your Enquiry, ${first}`,
      text: [`Hi ${first},`, thanks, next, reply, `Warm regards,\n${input.studioName}`].filter(Boolean).join("\n\n"),
      html: layout(
        "Thank You for Getting in Touch",
        `${para(`Hi ${escapeHtml(first)},`)}${para(escapeHtml(thanks))}${para(escapeHtml(next))}${reply ? para(escapeHtml(reply)) : ""}${para(`Warm regards,<br>${escapeHtml(input.studioName)}`, true)}`,
        { eyebrow: input.studioName, preheader: "Your enquiry has arrived safely." },
      ),
    });
    return true;
  } catch (error) {
    console.error("Enquiry acknowledgement failed", error);
    return false;
  }
}

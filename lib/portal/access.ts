import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appOrigin } from "@/lib/presentations/notify";
import { button, escapeHtml, layout, note, para, sendEmail } from "@/lib/email";
import { recordConsent } from "@/lib/email/preferences";
import { listText } from "@/lib/proposals/fees";
import { memberships, users } from "@/lib/db/schema";

// Client portal access: who a client sign in belongs to, and the email that tells someone their portal is ready.

export type ClientUserPlan =
  | { ok: true; userId: string; newUser: { id: string; email: string; name: string } | null; needsMembership: boolean }
  | { ok: false; reason: "other_studio" | "team_member" };

// Works out the sign in for a client, without changing anything: their existing account, or a new one to make.
// An email that belongs to another studio, or to someone on this studio's team, cannot be given client access.
export async function planClientUser(studioId: string, person: { name: string; email: string }, newId: string): Promise<ClientUserPlan> {
  const email = person.email.trim().toLowerCase();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (!user) return { ok: true, userId: newId, newUser: { id: newId, email, name: person.name.trim() || email }, needsMembership: true };
  const theirs = await db.select({ studioId: memberships.studioId, role: memberships.role }).from(memberships).where(eq(memberships.userId, user.id));
  if (theirs.some((m) => m.studioId !== studioId)) return { ok: false, reason: "other_studio" };
  if (theirs.some((m) => m.role !== "client")) return { ok: false, reason: "team_member" };
  return { ok: true, userId: user.id, newUser: null, needsMembership: theirs.length === 0 };
}

// Tells someone they can now sign in to see their project. A failed email never undoes the action that sent it.
export async function emailPortalWelcome(input: { studioId: string; to: string; name: string; studioName: string; projectNames: string[]; origin?: string; signed?: boolean }): Promise<boolean> {
  const first = input.name.split(" ")[0] || input.name;
  const link = `${input.origin ?? (await appOrigin())}/sign-in`;
  const projects = listText(input.projectNames);
  const lead = input.signed
    ? `Thank you for signing with ${input.studioName}. Your client portal for ${projects || "your project"} is ready.`
    : `${input.studioName} has given you access to your client portal${projects ? ` for ${projects}` : ""}.`;
  const what = "It shows where your project is up to, presentations to review, documents to sign, invoices and messages with your designer.";
  // An invited client gets service messages, and reminders about their own project until they turn them off.
  await recordConsent({ studioId: input.studioId, address: input.to, source: "invited_client", detail: "Invited to the client portal." }).catch((error: Error) => console.error("Recording where consent came from failed", error.message));
  try {
    await sendEmail({
      kind: "portal_invite",
      studioId: input.studioId,
      to: input.to,
      subject: `Your Client Portal Is Ready: ${input.studioName}`,
      fromName: input.studioName,
      text: `Hi ${first},\n\n${lead}\n\n${what}\n\nSign in with this email address:\n${link}\n\nThere is no password. We will email you a one time code.`,
      html: layout("Your Client Portal Is Ready", `${para(`Hi ${escapeHtml(first)},`)}${para(escapeHtml(lead))}${para(escapeHtml(what), true)}${button(link, "Open Your Portal")}${note("Sign in with this email address. There is no password. We will email you a one time code.")}`, {
        eyebrow: input.studioName,
        preheader: lead,
      }),
    });
    return true;
  } catch (error) {
    console.error("Portal welcome email failed", error);
    return false;
  }
}

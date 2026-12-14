import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { presentations, projectMembers, projects, users } from "@/lib/db/schema";
import { escapeHtml, layout, sendEmail } from "@/lib/email";
import { sendSms } from "@/lib/sms";

// The address of the app as the current visitor reached it, so links in messages point back to the same place.
export async function appOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const protocol = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

const button = (href: string, label: string) => `<p style="margin:24px 0"><a href="${href}" style="background:#1a1714;color:#f7f3ed;padding:12px 22px;text-decoration:none;display:inline-block">${escapeHtml(label)}</a></p>`;

export async function listMembers(studioId: string, projectId: string) {
  return db
    .select({ id: projectMembers.id, userId: users.id, name: users.name, email: users.email, phone: projectMembers.phone, createdAt: projectMembers.createdAt })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(and(eq(projectMembers.studioId, studioId), eq(projectMembers.projectId, projectId)));
}

// Tells invited clients a presentation is ready, by email and, where a mobile is on file, by text.
// A failed message never undoes the action that triggered it.
export async function notifyClients(input: { studioId: string; studioName: string; projectId: string; presentationTitle: string; origin: string; reminder?: boolean; only?: { name: string; email: string; phone: string | null }[] }) {
  const members = input.only ?? (await listMembers(input.studioId, input.projectId));
  const link = `${input.origin}/sign-in`;
  let sent = 0;
  for (const member of members) {
    const first = member.name.split(" ")[0];
    const lead = input.reminder ? `A reminder that ${input.studioName} is waiting on your feedback for "${input.presentationTitle}".` : `${input.studioName} has shared "${input.presentationTitle}" with you.`;
    try {
      await sendEmail({
        to: member.email,
        subject: input.reminder ? `Reminder: ${input.presentationTitle} Is Waiting for Your Feedback` : `Your Presentation Is Ready: ${input.presentationTitle}`,
        text: `Hi ${first},\n\n${lead}\n\nSign in with this email address to view it, leave comments and approve or decline each part:\n${link}\n\nThere is no password. We will email you a one time code.`,
        html: layout(
          input.reminder ? "Waiting for Your Feedback" : "Your Presentation Is Ready",
          `<p style="margin:0 0 12px">Hi ${escapeHtml(first)},</p><p style="margin:0">${escapeHtml(lead)}</p>${button(link, "View Presentation")}<p style="margin:0;color:#6b635a">Sign in with this email address. There is no password. We will email you a one time code.</p>`,
        ),
      });
      sent++;
    } catch (error) {
      console.error("Client notice email failed", error);
    }
    await sendSms(member.phone, `${input.studioName}: ${input.reminder ? "a reminder that" : ""} "${input.presentationTitle}" is ready for you to view. Sign in with your email at ${link}`.replace(/\s+/g, " "));
  }
  return sent;
}

// Tells the designer who made the presentation that a client has commented or decided.
export async function notifyDesigner(input: { presentationId: string; viewerName: string; what: string; detail: string | null; origin: string }) {
  try {
    const [row] = await db
      .select({ title: presentations.title, projectId: presentations.projectId, projectName: projects.name, email: users.email, name: users.name })
      .from(presentations)
      .innerJoin(projects, eq(presentations.projectId, projects.id))
      .innerJoin(users, eq(presentations.createdBy, users.id))
      .where(eq(presentations.id, input.presentationId))
      .limit(1);
    if (!row) return;
    const link = `${input.origin}/projects/${row.projectId}/presentations/${input.presentationId}`;
    await sendEmail({
      to: row.email,
      subject: `${input.viewerName} ${input.what}: ${row.title}`,
      text: `${input.viewerName} ${input.what} on "${row.title}" for ${row.projectName}.${input.detail ? `\n\n"${input.detail}"` : ""}\n\nSee all activity:\n${link}`,
      html: layout(`${input.viewerName} ${input.what}`, `<p style="margin:0">On "${escapeHtml(row.title)}" for ${escapeHtml(row.projectName)}.</p>${input.detail ? `<p style="margin:16px 0 0;padding-left:14px;border-left:2px solid #c4453f;white-space:pre-line">${escapeHtml(input.detail)}</p>` : ""}${button(link, "See All Activity")}`),
    });
  } catch (error) {
    console.error("Designer notice failed", error);
  }
}

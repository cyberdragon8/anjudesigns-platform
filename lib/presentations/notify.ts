import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { presentations, projectMembers, projects, users } from "@/lib/db/schema";
import { button, escapeHtml, layout, note, para, quote, sendEmail } from "@/lib/email";
import { sendSms } from "@/lib/sms";

// The address of the app as the current visitor reached it, so links in messages point back to the same place.
export async function appOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const protocol = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}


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
      // The first notice is part of the service. A reminder is optional: it carries an unsubscribe link and is
      // skipped for anyone who has turned reminders off.
      const result = await sendEmail({
        kind: input.reminder ? "presentation_reminder" : "presentation_ready",
        studioId: input.studioId,
        fromName: input.studioName,
        to: member.email,
        subject: input.reminder ? `Reminder: ${input.presentationTitle} Is Waiting for Your Feedback` : `Your Presentation Is Ready: ${input.presentationTitle}`,
        project: { studioId: input.studioId, projectId: input.projectId },
        text: `Hi ${first},\n\n${lead}\n\nSign in with this email address to view it, leave comments and approve or decline each part:\n${link}\n\nThere is no password. We will email you a one time code.`,
        html: layout(
          input.reminder ? "Waiting for Your Feedback" : "Your Presentation Is Ready",
          `${para(`Hi ${escapeHtml(first)},`)}${para(escapeHtml(lead), true)}${button(link, "View Presentation")}${note("Sign in with this email address. There is no password. We will email you a one time code.")}`,
          { eyebrow: input.studioName, preheader: lead },
        ),
      });
      if (result.ok) sent++;
    } catch (error) {
      console.error("Client notice email failed", error);
    }
    await sendSms({
      kind: input.reminder ? "presentation_reminder" : "presentation_ready",
      studioId: input.studioId,
      studioName: input.studioName,
      to: member.phone,
      content: `${input.reminder ? "A reminder that " : ""}"${input.presentationTitle}" is ready for you to view. Sign in with your email at ${link}`,
      projectId: input.projectId,
    });
  }
  return sent;
}

// Tells the designer who made the presentation that a client has commented or decided.
export async function notifyDesigner(input: { presentationId: string; viewerName: string; what: string; detail: string | null; origin: string }) {
  try {
    const [row] = await db
      .select({ studioId: presentations.studioId, title: presentations.title, projectId: presentations.projectId, projectName: projects.name, email: users.email, name: users.name })
      .from(presentations)
      .innerJoin(projects, eq(presentations.projectId, projects.id))
      .innerJoin(users, eq(presentations.createdBy, users.id))
      .where(eq(presentations.id, input.presentationId))
      .limit(1);
    if (!row) return;
    const link = `${input.origin}/projects/${row.projectId}/presentations/${input.presentationId}`;
    await sendEmail({
      kind: "client_activity_notice",
      studioId: row.studioId,
      related: { type: "presentation", id: input.presentationId },
      to: row.email,
      subject: `${input.viewerName} ${input.what}: ${row.title}`,
      text: `${input.viewerName} ${input.what} on "${row.title}" for ${row.projectName}.${input.detail ? `\n\n"${input.detail}"` : ""}\n\nSee all activity:\n${link}`,
      html: layout(`${input.viewerName} ${input.what}`, `${para(`On "${escapeHtml(row.title)}" for ${escapeHtml(row.projectName)}.`, true)}${input.detail ? quote(input.detail) : ""}${button(link, "See All Activity")}`, { eyebrow: "Client Activity" }),
    });
  } catch (error) {
    console.error("Designer notice failed", error);
  }
}

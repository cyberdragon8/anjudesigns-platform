import "server-only";
import { and, eq, inArray, ne } from "drizzle-orm";
import { writeWeeklySummary } from "@/lib/ai/weekly-summary";
import { db } from "@/lib/db";
import { memberships, projects, users, weeklySummaries, weeklySummaryPreferences } from "@/lib/db/schema";
import { escapeHtml, layout, note, para, sendEmail } from "@/lib/email";
import { setPreference, subscribedTo } from "@/lib/email/preferences";
import { projectOwner } from "@/lib/projects/owner";
import type { WeeklyContent, WeeklyFacts } from "./facts";
import { gatherWeeklyFacts, saveWeeklySummary } from "./queries";
import { weekLabel } from "./week";

// Produces and stores weekly summaries, and sends the Monday email. Used by the Monday workflow and by
// Summarise This Week on a project. Every read and write is limited to one studio.

/** Reads the facts for one project and week, has the wording written, and stores the result. Safe to run again. */
export async function summariseProjectWeek(studioId: string, projectId: string, weekStart: string, by: { trigger: "cron" | "manual"; userId: string | null }, now = new Date()) {
  const [project] = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(and(eq(projects.studioId, studioId), eq(projects.id, projectId)))
    .limit(1);
  if (!project) return null;
  const facts = await gatherWeeklyFacts(studioId, project, weekStart, now);
  const content = await writeWeeklySummary(facts);
  await saveWeeklySummary(studioId, projectId, weekStart, facts, content, by);
  return { facts, content };
}

/** Every project that is not complete, across all studios, for the Monday run. */
export async function listActiveProjects() {
  return db.select({ studioId: projects.studioId, projectId: projects.id }).from(projects).where(ne(projects.stage, "complete"));
}

/** Everyone who runs projects in a studio that has a summary for the week: studio admins and designers. */
export async function listSummaryRecipients(weekStart: string) {
  const studiosWithSummaries = await db.selectDistinct({ studioId: weeklySummaries.studioId }).from(weeklySummaries).where(eq(weeklySummaries.weekStart, weekStart));
  if (!studiosWithSummaries.length) return [];
  return db
    .select({ studioId: memberships.studioId, userId: memberships.userId })
    .from(memberships)
    .where(and(inArray(memberships.studioId, studiosWithSummaries.map((s) => s.studioId)), inArray(memberships.role, ["studio_admin", "designer"])));
}

const origin = () => `https://app.${process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "studioanju.com.au"}`;

type EmailProject = { id: string; name: string; facts: WeeklyFacts; content: WeeklyContent };

/** The email's text and HTML for a set of project summaries. Pure, so it can be checked without sending. */
export function weeklyEmail(input: { firstName: string; weekStart: string; projects: EmailProject[]; origin: string }) {
  const label = weekLabel(input.weekStart);
  const needing = input.projects.filter((p) => p.facts.stuck.length).length;
  const lead = needing
    ? `Here is where your projects got to in the week of ${label}. ${needing === 1 ? "One project has" : `${needing} projects have`} something waiting.`
    : `Here is where your projects got to in the week of ${label}. Nothing is stuck.`;
  // Projects with something stuck come first.
  const ordered = [...input.projects].sort((a, b) => b.facts.stuck.length - a.facts.stuck.length || a.name.localeCompare(b.name));

  const text = [
    `Hi ${input.firstName},`,
    lead,
    ...ordered.map((p) =>
      [
        `${p.name}`,
        p.content.headline,
        `What moved: ${p.content.moved}`,
        `What is stuck: ${p.content.stuck}`,
        "Chase next:",
        ...p.content.chase.map((c, i) => `${i + 1}. ${c.text} ${input.origin}${p.facts.chase.find((f) => f.id === c.id)?.href ?? `/projects/${p.id}`}`),
        `Open the project: ${input.origin}/projects/${p.id}`,
      ].join("\n"),
    ),
    `To stop this email, use the link at the end, or turn it off under Notifications: ${input.origin}/settings/notifications`,
  ].join("\n\n");

  const block = (p: EmailProject) => {
    const chase = p.content.chase
      .map((c) => {
        const href = `${input.origin}${p.facts.chase.find((f) => f.id === c.id)?.href ?? `/projects/${p.id}`}`;
        return `<li style="margin:0 0 6px"><a href="${escapeHtml(href)}" style="color:#141311">${escapeHtml(c.text)}</a></li>`;
      })
      .join("");
    return `<div style="margin:28px 0 0;padding:22px 0 0;border-top:1px solid #eee9e0">
<p style="margin:0 0 4px;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.25;color:#141311"><a href="${escapeHtml(`${input.origin}/projects/${p.id}`)}" style="color:#141311;text-decoration:none">${escapeHtml(p.name)}</a></p>
<p style="margin:0 0 14px;font-weight:600;color:#141311">${escapeHtml(p.content.headline)}</p>
<p style="margin:0 0 10px"><strong>What Moved</strong><br>${escapeHtml(p.content.moved)}</p>
<p style="margin:0 0 10px"><strong>What Is Stuck</strong><br>${escapeHtml(p.content.stuck)}</p>
<p style="margin:0 0 6px"><strong>Chase Next</strong></p>
<ol style="margin:0;padding-left:20px">${chase}</ol>
</div>`;
  };
  const html = layout(
    "Your Projects This Week",
    `${para(`Hi ${escapeHtml(input.firstName)},`)}${para(escapeHtml(lead), true)}${ordered.map(block).join("")}${note(`The figures come from your studio's records. The wording is written from those figures. To stop this email, use the link below or turn it off under <a href="${escapeHtml(`${input.origin}/settings/notifications`)}" style="color:#6f6a62">Notifications</a>.`)}`,
    { eyebrow: `Week of ${label}`, preheader: lead },
  );
  return { subject: `Your Projects This Week: ${label}`, text, html };
}

/**
 * Sends one person their summary email for a week, once. Studio admins get every active project. Designers get
 * the projects they created. Returns whether an email went out.
 */
export async function emailWeeklySummary(studioId: string, userId: string, weekStart: string): Promise<boolean> {
  const [member] = await db
    .select({ role: memberships.role, name: users.name, email: users.email })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.studioId, studioId), eq(memberships.userId, userId)))
    .limit(1);
  if (!member || (member.role !== "studio_admin" && member.role !== "designer")) return false;

  const [pref] = await db
    .select()
    .from(weeklySummaryPreferences)
    .where(and(eq(weeklySummaryPreferences.studioId, studioId), eq(weeklySummaryPreferences.userId, userId)))
    .limit(1);
  // Whether the person has turned the email off is checked where it is sent, which also notes it in the Email Log.
  if (pref?.lastEmailedWeek === weekStart) return false;

  const rows = await db
    .select({ id: projects.id, name: projects.name, createdBy: projects.createdBy, assignedTo: projects.assignedTo, facts: weeklySummaries.facts, content: weeklySummaries.content })
    .from(weeklySummaries)
    .innerJoin(projects, eq(weeklySummaries.projectId, projects.id))
    .where(and(eq(weeklySummaries.studioId, studioId), eq(projects.studioId, studioId), eq(weeklySummaries.weekStart, weekStart), ne(projects.stage, "complete")));
  // A studio admin gets every project. A designer gets the ones they run: assigned to them, or made by them
  // when nobody is assigned.
  const mine = rows.filter((r) => member.role === "studio_admin" || projectOwner(r) === userId);
  if (!mine.length) return false;

  // Marked as sent first, so a retry of this step can never send the same week twice.
  await db
    .insert(weeklySummaryPreferences)
    .values({ studioId, userId, lastEmailedWeek: weekStart })
    .onConflictDoUpdate({ target: [weeklySummaryPreferences.studioId, weeklySummaryPreferences.userId], set: { lastEmailedWeek: weekStart, updatedAt: new Date() } });

  const email = weeklyEmail({
    firstName: member.name.trim().split(/\s+/)[0] || member.name,
    weekStart,
    projects: mine.map((r) => ({ id: r.id, name: r.name, facts: r.facts as WeeklyFacts, content: r.content as WeeklyContent })),
    origin: origin(),
  });
  try {
    const result = await sendEmail({ kind: "weekly_summary", studioId, to: member.email, ...email });
    return result.ok;
  } catch (error) {
    console.error("Weekly summary email failed", error);
    return false;
  }
}

const emailOf = async (userId: string) => (await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1))[0]?.email ?? null;

/**
 * Whether the Monday email is on for a person. On unless they turned it off. The choice is kept with every
 * other optional message; one made before that is still read from the older table.
 */
export async function weeklyEmailEnabled(studioId: string, userId: string): Promise<boolean> {
  const email = await emailOf(userId);
  return email ? subscribedTo(studioId, email, "weekly_summary") : false;
}

export async function setWeeklyEmailEnabled(studioId: string, userId: string, enabled: boolean, method: "preference_centre" | "unsubscribe_link" = "preference_centre") {
  const email = await emailOf(userId);
  if (email) await setPreference({ studioId, address: email, kind: "weekly_summary", subscribed: enabled, method, changedBy: method === "preference_centre" ? userId : null });
  // The older table is kept in step, so nothing that still reads it sees a different answer.
  await db
    .insert(weeklySummaryPreferences)
    .values({ studioId, userId, emailEnabled: enabled })
    .onConflictDoUpdate({ target: [weeklySummaryPreferences.studioId, weeklySummaryPreferences.userId], set: { emailEnabled: enabled, updatedAt: new Date() } });
}

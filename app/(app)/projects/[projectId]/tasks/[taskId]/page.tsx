import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SectionHeader } from "@/components/shell/page-header";
import { DueText, LinkChips, PriorityPill, StatusPill } from "@/components/tasks/task-bits";
import { Checklist, TaskComments, TaskFiles, TaskForm, TaskLinks, TaskSideActions } from "@/components/tasks/task-detail";
import { Panel } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/format";
import { listDesigners } from "@/lib/projects/designers";
import { loadProject } from "@/lib/projects/load";
import { projectPrefix } from "@/lib/storage";
import { linkOptions, listPhases, listTasks, loadTaskDetail } from "@/lib/tasks/queries";
import type { TaskFormInput } from "@/lib/validation/tasks";
import { brisbaneDate } from "@/lib/weekly/week";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Task" };

export default async function TaskPage({ params }: PageProps<"/projects/[projectId]/tasks/[taskId]">) {
  const { ctx, project } = await loadProject(params);
  const { taskId } = await params;
  const detail = z.uuid().safeParse(taskId).success ? await loadTaskDetail(ctx.studio.id, project.id, taskId) : null;
  if (!detail) notFound();
  const { task } = detail;
  const [team, phases, options, all] = await Promise.all([listDesigners(ctx.studio.id), listPhases(ctx.studio.id, project), linkOptions(ctx.studio.id, project.id), listTasks(ctx.studio.id, project.id)]);
  const today = brisbaneDate(new Date());
  const initial: TaskFormInput = {
    title: task.title,
    notes: task.notes ?? "",
    assigneeId: task.assigneeId ?? (task.owner ? "other" : ""),
    owner: task.assigneeId ? "" : (task.owner ?? ""),
    startDate: task.startDate ?? "",
    dueDate: task.dueDate ?? "",
    priority: task.priority,
    status: task.status,
    phaseId: task.phaseId ?? "",
    tags: task.tags.join(", "),
    dependsOnId: task.dependsOnId ?? "",
  };
  // The form starts afresh when the task changes somewhere else, such as a move on the board.
  const formKey = JSON.stringify(initial);

  return (
    <>
      <SectionHeader title={task.title} eyebrow="Task" route="/projects/[projectId]/tasks/[taskId]" back={{ href: `/projects/${project.id}/tasks`, label: "All Tasks" }} />

      <div className="rise -mt-3 mb-8 flex flex-wrap items-center gap-x-3 gap-y-2">
        <StatusPill status={task.status} />
        <PriorityPill priority={task.priority} />
        <DueText task={task} today={today} long />
        <span className="text-sm text-muted-foreground">{task.owner ? `With ${task.owner}` : "Nobody assigned"}</span>
        {task.phaseName ? <span className="text-sm text-muted-foreground">{task.phaseName} phase</span> : null}
        {task.fromMeeting ? <span className="text-sm text-muted-foreground">From a Meeting</span> : null}
        <LinkChips links={task.links} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid min-w-0 gap-6">
          <Panel title="Details">
            <TaskForm key={formKey} taskId={task.id} initial={initial} team={team} phases={phases} otherTasks={all.filter((t) => t.id !== task.id).map((t) => ({ id: t.id, title: t.title }))} />
          </Panel>
          <Panel title="Checklist">
            <Checklist taskId={task.id} subtasks={detail.subtasks} />
          </Panel>
          <Panel title="Linked Records" description="What this task is about. Each one opens the record.">
            <TaskLinks taskId={task.id} links={task.links} options={options} />
          </Panel>
          <Panel title="Files">
            <TaskFiles taskId={task.id} projectId={project.id} uploadPrefix={projectPrefix(ctx.studio.id, project.id)} files={detail.attachments.map((f) => ({ id: f.id, filename: f.filename, sizeBytes: f.sizeBytes }))} />
          </Panel>
          <Panel title="Comments">
            <TaskComments taskId={task.id} comments={detail.comments.map((c) => ({ id: c.id, authorId: c.authorId, authorName: c.authorName, body: c.body, when: formatDateTime(c.createdAt) }))} team={team} userId={ctx.user.id} canDeleteAny={can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_team")} />
          </Panel>
        </div>

        <div className="grid gap-6 lg:sticky lg:top-24">
          <Panel title="Actions">
            <TaskSideActions taskId={task.id} projectId={project.id} title={task.title} />
          </Panel>
          <Panel title="Activity" description="Who changed what, newest first.">
            {detail.activity.length ? (
              <ol aria-label="Task activity" className="grid gap-3 text-sm">
                {detail.activity.map((a) => (
                  <li key={a.id}>
                    <p className="break-words">
                      <span className="font-medium">{a.userName}:</span> {a.detail}
                    </p>
                    <p className="text-muted-foreground">{formatDateTime(a.createdAt)}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing has been recorded on this task yet.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

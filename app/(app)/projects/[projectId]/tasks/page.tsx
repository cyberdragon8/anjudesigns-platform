import type { Metadata } from "next";
import { ListChecks } from "lucide-react";
import { AddTaskForm, TaskList, type TaskRow } from "@/components/tasks/task-list";
import { SectionHeader } from "@/components/shell/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { formatDate } from "@/lib/format";
import { loadProject } from "@/lib/projects/load";
import { listTasks } from "@/lib/tasks/queries";
import { brisbaneDate } from "@/lib/weekly/week";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const tasks = await listTasks(ctx.studio.id, project.id);
  const today = brisbaneDate(new Date());
  const rows: TaskRow[] = tasks.map((t) => ({ id: t.id, title: t.title, owner: t.owner, due: t.dueDate ? formatDate(t.dueDate) : null, overdue: Boolean(t.dueDate && t.dueDate < today), done: t.done, fromMeeting: t.source === "meeting" }));
  const open = rows.filter((t) => !t.done);
  const done = rows.filter((t) => t.done);

  return (
    <>
      <SectionHeader title="Tasks" intro="What needs doing on this project, who is doing it and by when. Tasks you accept from Meeting Notes land here." route="/projects/[projectId]/tasks" />

      <Panel title="Add a Task">
        <AddTaskForm projectId={project.id} />
      </Panel>

      <div className="mt-6 grid gap-6">
        {open.length ? (
          <Panel title="To Do" description={`${open.length} ${open.length === 1 ? "task" : "tasks"} open.`} flush>
            <TaskList tasks={open} label="Open tasks" />
          </Panel>
        ) : (
          <EmptyState icon={ListChecks} title={done.length ? "Everything is done" : "No tasks yet"}>
            Add a task above, or accept the tasks drafted from a meeting in Meeting Notes.
          </EmptyState>
        )}
        {done.length ? (
          <Panel title="Done" flush>
            <TaskList tasks={done} label="Finished tasks" />
          </Panel>
        ) : null}
      </div>
    </>
  );
}

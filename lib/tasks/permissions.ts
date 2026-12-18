import { can, type Actor } from "@/lib/auth/permissions";

// Who can do what with tasks. Tasks are for the studio only: a client can never see, add or change one.

/** See and work with tasks on the studio's projects. Studio admins and designers. */
export const canUseTasks = (actor: Actor | null | undefined) => can(actor, "projects.manage");

/** See everyone's tasks and the workload strip on Studio Tasks. Studio admins. */
export const canSeeStudioTasks = (actor: Actor | null | undefined) => can(actor, "studio.manage_team");

/** Add, change and remove the studio's project templates. Studio admins. Designers can still apply one. */
export const canManageTemplates = (actor: Actor | null | undefined) => can(actor, "studio.manage_team");

/** A comment can be deleted by whoever wrote it, or by a studio admin. */
export const canDeleteComment = (actor: Actor | null | undefined, userId: string, authorId: string | null) => canUseTasks(actor) && (authorId === userId || can(actor, "studio.manage_team"));

/** Whose tasks a person may list: their own always, anyone's when they can see Studio Tasks. */
export const canListTasksOf = (actor: Actor | null | undefined, userId: string, ownerId: string) => canUseTasks(actor) && (userId === ownerId || canSeeStudioTasks(actor));

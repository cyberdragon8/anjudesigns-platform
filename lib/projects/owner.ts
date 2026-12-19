// Who runs a project: the designer it is assigned to, or when nobody is assigned, the person who made it.
// Used wherever something is shown as "your projects", so reports, summaries and mail all agree.
export function projectOwner(project: { assignedTo: string | null; createdBy: string | null }): string | null {
  return project.assignedTo ?? project.createdBy;
}

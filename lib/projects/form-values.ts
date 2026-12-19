import { moneyInputValue } from "@/lib/pricing/money";
import type { ProjectInput } from "@/lib/validation/projects";

type ProjectRow = {
  name: string;
  clientId: string | null;
  siteAddress: string | null;
  budgetCents: number | null;
  gstInclusive: boolean;
  targetMarginBps: number;
  sellPolicy: string;
  sellAdjustBps: number | null;
  startDate: string | null;
  targetDate: string | null;
  brief: string | null;
  scope: string | null;
  constraints: string | null;
};

/** A saved project as the project form's values, for the Details page and anything that saves one part in place. */
export function projectFormValues(project: ProjectRow): ProjectInput {
  return {
    name: project.name,
    clientId: project.clientId ?? "",
    newClientName: "",
    siteAddress: project.siteAddress ?? "",
    budget: moneyInputValue(project.budgetCents),
    gstInclusive: project.gstInclusive,
    targetMargin: String(project.targetMarginBps / 100),
    sellPolicy: project.sellPolicy === "markup" || project.sellPolicy === "discount" ? project.sellPolicy : "retail",
    sellAdjust: project.sellAdjustBps ? String(project.sellAdjustBps / 100) : "",
    startDate: project.startDate ?? "",
    targetDate: project.targetDate ?? "",
    brief: project.brief ?? "",
    scope: project.scope ?? "",
    constraints: project.constraints ?? "",
  };
}

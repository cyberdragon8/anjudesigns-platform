import { fitLabels, fitSentence, type FitResult, type FitStatus, type Size } from "./fit";
import type { FitChecker } from "./queries";

// Turns fit results into what the studio's screens show. Pure, apart from taking a checker that was loaded for the project.

export type FitNote = { status: FitStatus; label: string; text: string };

export const toFitNote = (result: FitResult): FitNote => ({ status: result.status, label: fitLabels[result.status], text: fitSentence(result) });

/**
 * The warning to show beside a product, or null when there is nothing to warn about.
 * A product with no size on file is flagged once access sizes exist, since it then cannot be checked.
 */
export function fitWarning(checker: FitChecker, roomId: string | null, size: Size): FitNote | null {
  if (!checker.recorded) return null;
  const result = checker.check(roomId, size);
  if (result.status === "fits") return null;
  return toFitNote(result);
}

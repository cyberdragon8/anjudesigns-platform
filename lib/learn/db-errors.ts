// Telling a missing table or column (a migration not applied yet) apart from any other database problem.

/**
 * Whether an error means the learn_progress table is not there yet (its migration has not been applied). Learn
 * then shows everything as not started instead of failing, and finishing a step says it could not be saved.
 */
export function isMissingTable(error: unknown): boolean {
  for (let e: unknown = error, depth = 0; e && depth < 4; e = (e as { cause?: unknown }).cause, depth++) {
    const code = (e as { code?: string }).code;
    if (code === "42P01" || code === "42703") return true;
  }
  return false;
}

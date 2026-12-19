// Window events that tie the help panel, the Show Me tour and the buttons that open them together.

export const OPEN_STUCK_EVENT = "studioanju:open-stuck";
export const START_TOUR_EVENT = "studioanju:start-tour";

/**
 * Asks the help panel to open. Returns true when a panel took it (studio people), and false when there is none
 * (clients), so the caller can carry on to the help article as a plain link.
 */
export function openStuck(article?: string | null): boolean {
  const e = new CustomEvent(OPEN_STUCK_EVENT, { cancelable: true, detail: { article: article ?? null } });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}

export function startTour(stepIds: string[]) {
  window.dispatchEvent(new CustomEvent(START_TOUR_EVENT, { detail: { steps: stepIds } }));
}

/** The first matching element a person can see. Hidden copies of earlier pages are skipped. */
export function findVisibleAnchor(anchor: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-guide="${CSS.escape(anchor)}"]`)) {
    const visible = typeof el.checkVisibility === "function" ? el.checkVisibility() : el.offsetParent !== null;
    if (visible && el.getClientRects().length) return el;
  }
  return null;
}

"use client";

import { createContext, useContext } from "react";
import type { ScheduleChange, ScheduleView } from "@/lib/selection/view-model";

export type ActionResult = { ok: true } | { ok: false; formError?: string; fieldErrors?: unknown };

export type ScheduleContextValue = {
  projectId: string;
  canSeeCosts: boolean;
  /** The schedule as it will be once changes still on their way to the server have landed. */
  view: ScheduleView;
  /** Shows a change at once, sends it to the server, then reloads the figures. Says so if it could not be saved. */
  change: (change: ScheduleChange | null, work: () => Promise<ActionResult | null>, done?: string) => void;
  /** Opens the options drawer for an item. With find, it also looks for products that suit the room. */
  openItem: (itemId: string, how?: { find?: boolean; edit?: boolean; remove?: boolean }) => void;
  refresh: () => void;
};

const ScheduleContext = createContext<ScheduleContextValue | null>(null);
export const ScheduleProvider = ScheduleContext.Provider;

export function useSchedule(): ScheduleContextValue {
  const value = useContext(ScheduleContext);
  if (!value) throw new Error("useSchedule must be used inside the schedule workspace");
  return value;
}

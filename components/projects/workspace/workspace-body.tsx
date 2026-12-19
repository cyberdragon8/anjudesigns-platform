"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Pages that keep their own spacing for now, by the first part of the address after the project.
const ownSpacing = new Set(["schedule", "schemes", "tasks"]);

/**
 * Holds the page under a project's navigation. It is always at least a screen tall, so a short page or the loading
 * placeholder cannot shrink the page and pull the pinned navigation up and down while moving between pages. It also
 * marks the page as part of the project workspace, which gives panels, tables, figures and empty states their
 * tighter workspace look (see "Project workspace" in globals.css).
 */
export function WorkspaceBody({ base, children }: { base: string; children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const section = pathname.startsWith(base) ? (pathname.slice(base.length).split("/").filter(Boolean)[0] ?? "") : "";
  const second = pathname.slice(base.length).split("/").filter(Boolean)[2] ?? "";
  const dense = !ownSpacing.has(section) && !(section === "rooms" && second === "schemes");
  return <div className={dense ? "workspace min-h-dvh" : "min-h-dvh"}>{children}</div>;
}

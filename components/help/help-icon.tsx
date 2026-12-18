import { createElement } from "react";
import { helpIcon } from "./icons";

/** Draws one of the named help icons, or nothing when the name is unknown. */
export function HelpIcon({ name, className }: { name?: string; className?: string }) {
  const icon = helpIcon(name);
  return icon ? createElement(icon, { "aria-hidden": true, className, strokeWidth: 1.6 }) : null;
}

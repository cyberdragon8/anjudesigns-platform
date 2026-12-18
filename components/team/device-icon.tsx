import { Monitor, Smartphone, Tablet } from "lucide-react";
import type { DeviceType } from "@/lib/auth/device";
import { cn } from "@/lib/utils";

/** A small outline picture of a computer, tablet or phone. Decorative: the words beside it say the same. */
export function DeviceIcon({ type, className }: { type: DeviceType; className?: string }) {
  const Icon = type === "phone" ? Smartphone : type === "tablet" ? Tablet : Monitor;
  return <Icon aria-hidden className={cn("size-4 shrink-0 text-muted-foreground", className)} strokeWidth={1.7} />;
}

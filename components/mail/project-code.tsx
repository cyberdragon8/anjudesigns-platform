import { cn } from "@/lib/utils";

/**
 * A project's code, such as AD-0042, as a small label. It is the reference on every email about the project, so
 * it reads the same wherever it appears. Use it anywhere a project is shown next to its mail.
 */
export function ProjectCode({ code, className }: { code: string | null | undefined; className?: string }) {
  if (!code) return null;
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full bg-foreground/[0.07] px-2.5 py-0.5 text-xs font-semibold tracking-[0.06em] text-foreground/80", className)} title="Project code">
      {code}
    </span>
  );
}

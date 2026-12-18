import { cn } from "@/lib/utils";

/** The Studio Anju wordmark. Light tone is for dark backgrounds. */
export function Logo({ tone = "ink", className }: { tone?: "ink" | "light"; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={tone === "light" ? "/brand/studio-anju-logo-white.svg" : "/brand/studio-anju-logo.svg"}
      alt="Studio Anju"
      width={4310}
      height={1071}
      className={cn("h-8 w-auto select-none", className)}
      draggable={false}
    />
  );
}

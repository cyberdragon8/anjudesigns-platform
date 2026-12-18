import { cn } from "@/lib/utils";

/**
 * The Studio Anju wordmark. "ink" is for light backgrounds and switches to the light version in dark mode.
 * "light" is for backgrounds that are always dark, such as the side menu.
 */
export function Logo({ tone = "ink", className }: { tone?: "ink" | "light"; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={tone === "light" ? "/brand/studio-anju-logo-white.svg" : "/brand/studio-anju-logo.svg"}
      alt="Studio Anju"
      width={433}
      height={234}
      className={cn("h-10 w-auto select-none", tone === "ink" && "dark:invert", className)}
      draggable={false}
    />
  );
}

/** The SA monogram, for the collapsed side menu. */
export function LogoMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/studio-anju-mark-white.svg" alt="Studio Anju" width={160} height={160} className={cn("size-10 select-none", className)} draggable={false} />
  );
}

import type { CapturedImage, CapturedStep, MarkerBox } from "@/content/learn/types";
import { cn } from "@/lib/utils";
import { LearnIcon } from "./icons";

const pct = (n: number) => `${(n * 100).toFixed(3)}%`;

/** The numbered markers over a picture. Each outlines its element and has its number at the top left corner. */
function Markers({ boxes, className }: { boxes: MarkerBox[]; className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0", className)}>
      {boxes.slice(0, 3).map((b, i) => (
        <div key={i} className="absolute" style={{ left: pct(b.x), top: pct(b.y), width: pct(b.w), height: pct(b.h) }}>
          <div className="absolute -inset-1.5 rounded-lg ring-2 ring-clay/80" />
          <span
            className="learn-pulse absolute -left-4 -top-4 flex size-8 items-center justify-center rounded-full bg-clay font-heading text-base text-white shadow-[var(--shadow-soft)]"
            style={{ animationDelay: `${i * 0.4}s` }}
          >
            {i + 1}
          </span>
        </div>
      ))}
    </div>
  );
}

function Img({ image, alt, className, priority }: { image: CapturedImage; alt: string; className?: string; priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small pre-sized pictures, already compressed by pnpm learn:capture
    <img src={image.src} width={image.width} height={image.height} alt={alt} loading={priority ? "eager" : "lazy"} decoding="async" className={cn("block h-auto w-full", className)} />
  );
}

/**
 * A lesson's picture, matched to the light or dark theme, with its numbered markers. A clip plays as a short
 * loop, and as a still for people who ask for less motion. Before the first capture it shows a calm placeholder.
 */
export function Shot({ shot, alt, icon, markers = true, priority, className }: { shot?: CapturedStep; alt: string; icon: string; markers?: boolean; priority?: boolean; className?: string }) {
  const frame = "relative overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/10 shadow-[var(--shadow-lift)]";
  if (!shot?.light && !shot?.dark) {
    return (
      <div className={cn(frame, "flex aspect-[1440/900] items-center justify-center", className)}>
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <LearnIcon name={icon} aria-hidden className="size-12 text-clay/70" strokeWidth={1.2} />
          <span className="text-sm">Picture coming soon</span>
        </div>
      </div>
    );
  }
  const themes = [
    { key: "light" as const, image: shot.light ?? shot.dark!, boxes: shot.markers.light ?? shot.markers.dark ?? [], clip: shot.clip?.light, cls: "dark:hidden" },
    { key: "dark" as const, image: shot.dark ?? shot.light!, boxes: shot.markers.dark ?? shot.markers.light ?? [], clip: shot.clip?.dark, cls: "hidden dark:block" },
  ];
  return (
    <div className={cn(frame, className)}>
      {themes.map((t) => (
        <div key={t.key} className={cn("relative", t.cls)}>
          {t.clip && t.clip.type === "webp" ? (
            <picture>
              <source media="(prefers-reduced-motion: reduce)" srcSet={t.clip.poster} />
              <Img image={{ ...t.image, src: t.clip.src }} alt={alt} priority={priority} />
            </picture>
          ) : t.clip && t.clip.type === "video" ? (
            <video autoPlay loop muted playsInline poster={t.clip.poster} width={t.image.width} height={t.image.height} className="block h-auto w-full motion-reduce:hidden" aria-label={alt}>
              <source src={t.clip.src} type="video/webm" />
              {t.clip.mp4 ? <source src={t.clip.mp4} type="video/mp4" /> : null}
            </video>
          ) : (
            <Img image={t.image} alt={alt} priority={priority} />
          )}
          {t.clip?.type === "video" ? <Img image={{ ...t.image, src: t.clip.poster }} alt={alt} className="hidden motion-reduce:block" /> : null}
          {markers ? <Markers boxes={t.boxes} /> : null}
        </div>
      ))}
    </div>
  );
}

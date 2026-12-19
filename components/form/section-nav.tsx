"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A short list of a long form's sections, kept in view at the side. The section on screen is marked, and choosing
 * one scrolls to it.
 */
export function SectionNav({ sections, label = "Sections" }: { sections: { id: string; title: string }[]; label?: string }) {
  const [current, setCurrent] = useState(sections[0]?.id ?? "");
  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => Boolean(el));
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setCurrent(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    for (const el of els) observer.observe(el);
    return () => observer.disconnect();
  }, [sections]);
  return (
    <nav aria-label={label} className="max-lg:hidden lg:sticky lg:top-[calc(var(--tabs-top,0px)+var(--tabs-h,0px)+1.5rem)]">
      <ul className="grid gap-0.5 border-l border-border">
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={current === s.id ? "location" : undefined}
              className={cn("-ml-px block border-l-2 py-1.5 pl-3 text-sm transition-colors", current === s.id ? "border-foreground font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {s.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

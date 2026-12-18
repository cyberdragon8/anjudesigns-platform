// The accent colours, as whole class names so Tailwind finds them. Each has a solid fill (with readable text),
// a soft tint, and a text colour.
export type Accent = "clay" | "sage" | "ochre" | "slate" | "plum" | "olive";

export const accentSolid: Record<Accent, string> = {
  clay: "bg-clay text-white dark:text-[#1c1a18]",
  sage: "bg-sage text-white dark:text-[#1c1a18]",
  ochre: "bg-ochre text-white dark:text-[#1c1a18]",
  slate: "bg-slate text-white dark:text-[#1c1a18]",
  plum: "bg-plum text-white dark:text-[#1c1a18]",
  olive: "bg-olive text-white dark:text-[#1c1a18]",
};

export const accentSoft: Record<Accent, string> = {
  clay: "bg-clay/12 text-clay",
  sage: "bg-sage/12 text-sage",
  ochre: "bg-ochre/12 text-ochre",
  slate: "bg-slate/12 text-slate",
  plum: "bg-plum/12 text-plum",
  olive: "bg-olive/12 text-olive",
};

export const accentText: Record<Accent, string> = {
  clay: "text-clay",
  sage: "text-sage",
  ochre: "text-ochre",
  slate: "text-slate",
  plum: "text-plum",
  olive: "text-olive",
};

/** Each project stage keeps one colour everywhere it appears. */
export const stageAccent: Record<string, Accent> = {
  brief: "slate",
  concept: "ochre",
  selection: "sage",
  presentation: "plum",
  approved: "olive",
  ordering: "clay",
  complete: "sage",
};

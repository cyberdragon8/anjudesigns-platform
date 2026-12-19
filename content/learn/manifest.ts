import data from "./manifest.json";
import type { CapturedStep, LearnManifest } from "./types";

// Written by pnpm learn:capture. Pictures live in public/learn-pictures, named by their content so they cache forever.
export const manifest = data as unknown as LearnManifest;

export const captured = (stepId: string): CapturedStep | undefined => manifest.steps[stepId];

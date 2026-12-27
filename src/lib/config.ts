import type { SittingMode } from "./types";

// Attempts that unlock the choice.
export const ATTEMPT_TARGET: Record<SittingMode, number> = { demo: 2, short: 3, full: 6 };

// Shown only; nothing stops at the end.
export const SITTING_MINUTES: Record<SittingMode, number> = { demo: 2, short: 10, full: 25 };

// Not applied in the demo.
export const MIN_ATTEMPT_GAP_MS = 30_000;

// Saaras takes up to 30.
export const MAX_CLIP_SECONDS = 25;

// How sure Prism must be.
export const LABEL_THRESHOLD = 0.6;
export const CHOICE_THRESHOLD = 0.6;
export const CHECK_THRESHOLD = 0.7;

export const BREAK_SECONDS = 120;

export const STORY_ID = "s2";
export const EPISODE_COUNT = 5;


export type SittingMode = "demo" | "short" | "full";

/** "other" = empty, noise or unrelated. */
export type ClipLabel = "attempt" | "quit" | "done" | "other";

export type ForkSide = "A" | "B";

/** Hinglish is Hindi in Roman letters on screen. */
export type Lang = "hinglish" | "english";

export type Both = Record<Lang, string>;

/** `speech` is the Hinglish in Devanagari: Bulbul reads Roman Hindi badly. */
export type Line = Both & { speech: string };

// Story

export interface EpisodeLine extends Line {
  /** Set on the first line of a part. */
  part?: Both;
  /** The version about the user's work, with {work}, {n} and {detail} left open. */
  own?: Line;
}

export interface ForkOption extends Both {
  /** What this side means, for Prism. */
  means: string;
}

export interface Fork {
  question: Line;
  A: ForkOption;
  B: ForkOption;
}

export interface Episode {
  id: string;
  number: number;
  title: Both;
  lines: EpisodeLine[];
  /** Missing on the last episode. */
  fork?: Fork;
}

export interface StoryMeta {
  id: string;
  title: Both;
  voices: Record<Lang, { speaker: string; pace: number }>;
}

// POST /api/turn

export type TurnPhase = "task" | "work" | "check" | "choice";

export interface WorkContext {
  task: string;
  step: string;
}

export interface ChoiceContext {
  question: string;
  A: string;
  B: string;
}

export interface CheckContext {
  task: string;
  question: string;
  said: string[];
}

/** Request: form data with phase, audio or text, and context as JSON. */
export interface TurnOk {
  ok: true;
  transcript: string;
  /** Phase "work". */
  label?: ClipLabel;
  /** Phase "choice". Null = unsure, so the screen shows two buttons. */
  choice?: ForkSide | null;
  /** Phase "check". */
  passed?: boolean;
}

export type ApiErrorCode = "bad_request" | "empty_audio" | "too_large" | "sarvam_error" | "rate_limited";

export interface ApiErr {
  ok: false;
  code: ApiErrorCode;
  /** Safe to show to the user. */
  message: string;
}

export type TurnResult = TurnOk | ApiErr;

// POST /api/step

export interface StepRequest {
  lang: Lang;
  task: string;
  previousSteps?: string[];
}

export interface SpokenText {
  display: string;
  /** For Bulbul: Hindi words in Devanagari. */
  speech: string;
}

export interface StepOk {
  ok: true;
  step: SpokenText;
  /** Offered when they want to quit. */
  smaller: SpokenText;
}

export type StepResult = StepOk | ApiErr;

// POST /api/write

export type WriteRequest =
  /** Name the work they keep putting off. */
  | { kind: "work"; lang: Lang; said: string }
  /** The story line about their work. */
  | { kind: "line"; lang: Lang; episodeId: string; work: SpokenText; attempts: number; said: string[] }
  /** The question that checks the work happened. */
  | { kind: "check"; lang: Lang; task: string; said: string[]; asked: string[] };

export type WriteResult = { ok: true; text: SpokenText } | ApiErr;

// POST /api/speak

export interface SpeakRequest {
  text: string;
  lang: Lang;
}

// Saved state

export interface Attempt {
  at: number;
  transcript: string;
  label: ClipLabel;
  /** False when it came too soon or repeated an earlier one. */
  counted: boolean;
}

export interface Check {
  question: SpokenText;
  answer?: string;
  passed?: boolean;
}

export interface Sitting {
  id: string;
  mode: SittingMode;
  target: number;
  startedAt: number;
  endedAt?: number;
  task: string;
  steps: string[];
  attempts: Attempt[];
  quitThoughts: number;
  /** Every miss raises the target by one. */
  checks: Check[];
  cleared: boolean;
}

export interface Progress {
  /** Choices made, in order. */
  path: ForkSide[];
  heard: string[];
  /** Cleared sittings not yet spent on a choice. */
  credits: number;
  /** Kept so a replay says the same line. */
  live: Record<string, SpokenText & { lang: Lang }>;
}

export interface AppState {
  version: 2;
  lang: Lang;
  /** Null until onboarding. */
  work: SpokenText | null;
  progress: Progress;
  sittings: Sitting[];
  current: Sitting | null;
}

export type StoryStatus =
  | { kind: "episode_ready"; episodeId: string; number: number }
  | { kind: "fork_locked" | "fork_unlocked"; episodeId: string }
  | { kind: "finished" };

"use client";
// All app state. It lives in localStorage; there is no database.
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { ATTEMPT_TARGET, EPISODE_COUNT, MIN_ATTEMPT_GAP_MS } from "./config";
import { sameWords } from "./words";
import type {
  AppState,
  Attempt,
  ClipLabel,
  ForkSide,
  Lang,
  Sitting,
  SittingMode,
  SpokenText,
  StoryStatus,
} from "./types";

const KEY = "baithak.v2";

const EMPTY: AppState = {
  version: 2,
  lang: "hinglish",
  work: null,
  progress: { path: [], heard: [], credits: 0, live: {} },
  sittings: [],
  current: null,
};

let cache: AppState | null = null;
const listeners = new Set<() => void>();

function read(): AppState {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as AppState) : null;
    // A broken save starts clean instead of crashing every page.
    const p = parsed?.progress;
    const valid =
      parsed?.version === 2 &&
      Array.isArray(p?.path) &&
      Array.isArray(p?.heard) &&
      typeof p?.credits === "number" &&
      typeof p?.live === "object" &&
      Array.isArray(parsed.sittings);
    cache = valid ? parsed : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(next: AppState) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage is full or blocked: keep going in memory.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** t("Hinglish", "English") */
export function useT(): (hinglish: string, english: string) => string {
  const { lang } = useAppState();
  return (hinglish, english) => (lang === "english" ? english : hinglish);
}

/** Changes screen with a soft dissolve. */
export function glide(change: () => void) {
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  document.startViewTransition(async () => {
    flushSync(change);
    // Wait for the new picture, but not for long.
    const pictures = [...document.querySelectorAll<HTMLImageElement>(".room img")].map((i) => i.decode().catch(() => {}));
    await Promise.race([Promise.all(pictures), new Promise((r) => setTimeout(r, 500))]);
  });
}

export function getState(): AppState {
  return read();
}

export function setLang(lang: Lang) {
  write({ ...read(), lang });
}

export function setWork(work: SpokenText) {
  write({ ...read(), work });
}

/** "ep1", then "ep2a" or "ep2b" by the last choice. */
export function episodeIdFor(number: number, path: ForkSide[]): string {
  if (number <= 1) return "ep1";
  const side = path[number - 2];
  return `ep${number}${side === "B" ? "b" : "a"}`;
}

export function storyStatus(state: AppState): StoryStatus {
  const { path, heard, credits } = state.progress;
  const number = path.length + 1; // the episode the user is on
  const episodeId = episodeIdFor(number, path);
  if (!heard.includes(episodeId)) return { kind: "episode_ready", episodeId, number };
  if (number >= EPISODE_COUNT) return { kind: "finished" };
  return { kind: credits > 0 ? "fork_unlocked" : "fork_locked", episodeId };
}

export function markHeard(episodeId: string) {
  const s = read();
  if (s.progress.heard.includes(episodeId)) return;
  write({ ...s, progress: { ...s.progress, heard: [...s.progress.heard, episodeId] } });
}

export function saveLive(episodeId: string, line: SpokenText, lang: Lang) {
  const s = read();
  write({ ...s, progress: { ...s.progress, live: { ...s.progress.live, [episodeId]: { ...line, lang } } } });
}

/** Spends one credit on a choice. */
export function answerFork(side: ForkSide) {
  const s = read();
  if (s.progress.credits < 1) return;
  // File a cleared sitting left open, so it cannot be used twice.
  const filed = s.current?.cleared ? { ...s.current, endedAt: Date.now() } : null;
  write({
    ...s,
    current: filed ? null : s.current,
    sittings: filed ? [...s.sittings, filed] : s.sittings,
    progress: { ...s.progress, credits: s.progress.credits - 1, path: [...s.progress.path, side] },
  });
}

export function countedAttempts(sitting: Sitting | null): number {
  return sitting ? sitting.attempts.filter((a) => a.counted).length : 0;
}

export function saidIn(sitting: Sitting): string[] {
  return sitting.attempts.filter((a) => a.counted).map((a) => a.transcript);
}

/** Attempts in the last sitting of the same kind. */
export function lastCount(state: AppState, mode: SittingMode): number | null {
  const pool = state.sittings.filter(
    (x) => (mode === "demo" ? x.mode === "demo" : x.mode !== "demo") && countedAttempts(x) > 0,
  );
  const last = pool[pool.length - 1];
  return last ? countedAttempts(last) : null;
}

export function startSitting(mode: SittingMode) {
  const sitting: Sitting = {
    id: `${Date.now()}`,
    mode,
    target: ATTEMPT_TARGET[mode],
    startedAt: Date.now(),
    task: "",
    steps: [],
    attempts: [],
    quitThoughts: 0,
    checks: [],
    cleared: false,
  };
  write({ ...read(), current: sitting });
}

function patchCurrent(patch: (c: Sitting) => Sitting) {
  const s = read();
  if (!s.current) return;
  write({ ...s, current: patch(s.current) });
}

export function setTask(task: string) {
  patchCurrent((c) => ({ ...c, task }));
}

export function addStep(step: string) {
  patchCurrent((c) => ({ ...c, steps: [...c.steps, step] }));
}

export interface ClipOutcome {
  counted: boolean;
  /** Set when it came too soon. */
  waitMs?: number;
  repeat?: boolean;
  count: number;
}

/** "attempt" and "done" both count, unless repeated or too soon. */
export function recordClip(transcript: string, label: ClipLabel): ClipOutcome {
  const s = read();
  const c = s.current;
  if (!c) return { counted: false, count: 0 };

  const now = Date.now();
  const isAttempt = label === "attempt" || label === "done";
  const before = c.attempts.filter((a) => a.counted);
  const repeat = isAttempt && before.some((a) => sameWords(a.transcript, transcript));
  const gap = before.length ? now - before[before.length - 1].at : Infinity;
  const tooSoon = isAttempt && !repeat && c.mode !== "demo" && gap < MIN_ATTEMPT_GAP_MS;
  const counted = isAttempt && !repeat && !tooSoon;

  const attempt: Attempt = { at: now, transcript, label, counted };
  write({
    ...s,
    current: { ...c, attempts: [...c.attempts, attempt], quitThoughts: c.quitThoughts + (label === "quit" ? 1 : 0) },
  });
  return {
    counted,
    repeat: repeat || undefined,
    waitMs: tooSoon ? MIN_ATTEMPT_GAP_MS - gap : undefined,
    count: before.length + (counted ? 1 : 0),
  };
}

export function askCheck(question: SpokenText) {
  patchCurrent((c) => ({ ...c, checks: [...c.checks, { question }] }));
}

/** A pass clears the sitting and adds a credit. A miss asks for one more attempt. */
export function answerCheck(answer: string, passed: boolean) {
  const s = read();
  const c = s.current;
  const last = c?.checks.at(-1);
  if (!c || !last || c.cleared) return;
  write({
    ...s,
    current: {
      ...c,
      checks: [...c.checks.slice(0, -1), { ...last, answer, passed }],
      target: passed ? c.target : countedAttempts(c) + 1,
      cleared: passed,
    },
    progress: passed ? { ...s.progress, credits: s.progress.credits + 1 } : s.progress,
  });
}

export function recordQuitTap() {
  patchCurrent((c) => ({ ...c, quitThoughts: c.quitThoughts + 1 }));
}

export function endSitting() {
  const s = read();
  if (s.current) write({ ...s, current: null, sittings: [...s.sittings, { ...s.current, endedAt: Date.now() }] });
}

/** Clears everything but the language. */
export function resetAll() {
  write({ ...EMPTY, lang: read().lang });
}

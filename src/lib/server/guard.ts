// Input limits for the API routes.
import type { ApiErr, ApiErrorCode, Lang } from "../types";
import { isRecord } from "./sarvam";

export const LIMITS = {
  audioBytes: 3 * 1024 * 1024,
  bodyBytes: 4 * 1024 * 1024,
  textChars: 500,
  contextChars: 20_000,
  taskChars: 300,
  stepChars: 200,
  previousSteps: 8,
  saidLines: 6,
  speakChars: 500,
} as const;

// Per IP per minute.
const PER_MINUTE = { turn: 90, step: 30, write: 30, speak: 90 } as const;

export function fail(code: ApiErrorCode, message: string, status: number): Response {
  const body: ApiErr = { ok: false, code, message };
  return Response.json(body, { status });
}

export function rateLimited(): Response {
  return fail("rate_limited", "Too many requests. Wait a minute and try again.", 429);
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
}

const WINDOW_MS = 60_000;
const windows = new Map<string, { start: number; count: number }>();

// shortcut: counts live in memory per server instance, use a shared store if this gets real traffic
export function allow(route: keyof typeof PER_MINUTE, request: Request): boolean {
  const now = Date.now();
  if (windows.size > 5000) {
    for (const [key, w] of windows) if (now - w.start >= WINDOW_MS) windows.delete(key);
  }
  const key = `${route}:${clientIp(request)}`;
  const current = windows.get(key);
  if (!current || now - current.start >= WINDOW_MS) {
    windows.set(key, { start: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= PER_MINUTE[route];
}

/** The JSON body, or {}. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  return isRecord(body) ? body : {};
}

export const langOf = (input: Record<string, unknown>): Lang => (input.lang === "english" ? "english" : "hinglish");

export function bodyTooLarge(request: Request): boolean {
  const declared = Number(request.headers.get("content-length"));
  return Number.isFinite(declared) && declared > LIMITS.bodyBytes;
}

/** Trimmed and cut to `max`; "" if not a string. */
export function clip(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Keeps the newest `items`. */
export function clipList(value: unknown, items: number, chars: number): string[] {
  return (Array.isArray(value) ? value : []).map((x) => clip(x, chars)).filter(Boolean).slice(-items);
}

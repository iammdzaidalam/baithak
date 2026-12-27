"use client";
import type {
  ApiErr,
  CheckContext,
  ChoiceContext,
  SpeakRequest,
  StepRequest,
  StepResult,
  TurnPhase,
  TurnResult,
  WorkContext,
  WriteRequest,
  WriteResult,
} from "./types";

const NETWORK_ERR: ApiErr = { ok: false, code: "sarvam_error", message: "Could not reach the server. Try again." };

// A little over the slowest server reply, so a dropped connection never leaves the user waiting.
const TIMEOUT_MS = 15_000;

interface TurnInput {
  phase: TurnPhase;
  audio?: Blob;
  text?: string;
  context?: WorkContext | CheckContext | ChoiceContext;
}

export async function sendTurn(input: TurnInput): Promise<TurnResult> {
  const form = new FormData();
  form.set("phase", input.phase);
  if (input.audio) {
    const ext = input.audio.type.includes("mp4") ? "mp4" : input.audio.type.includes("ogg") ? "ogg" : "webm";
    form.set("audio", input.audio, `clip.${ext}`);
  }
  if (input.text) form.set("text", input.text);
  if (input.context) form.set("context", JSON.stringify(input.context));
  try {
    const res = await fetch("/api/turn", { method: "POST", body: form, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return (await res.json()) as TurnResult;
  } catch {
    return NETWORK_ERR;
  }
}

async function postJson<T>(path: string, body: unknown): Promise<T | ApiErr> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return (await res.json()) as T;
  } catch {
    return NETWORK_ERR;
  }
}

export const fetchStep = (req: StepRequest) => postJson<StepResult>("/api/step", req);
export const write = (req: WriteRequest) => postJson<WriteResult>("/api/write", req);

/** An object URL to play, or null when there is no speech. */
export async function speak(req: SpeakRequest): Promise<string | null> {
  try {
    const res = await fetch("/api/speak", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("audio/")) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
}

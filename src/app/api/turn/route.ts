// One spoken or typed turn: Saaras hears it, Prism judges it.
import { CHECK_THRESHOLD, CHOICE_THRESHOLD, LABEL_THRESHOLD } from "@/lib/config";
import { allow, bodyTooLarge, clip, clipList, fail, LIMITS, rateLimited } from "@/lib/server/guard";
import { isRecord, judgeCheck, judgeChoice, judgeWork, transcribe, type SarvamFailKind } from "@/lib/server/sarvam";
import type { TurnOk, TurnPhase } from "@/lib/types";

export const maxDuration = 30;

const PHASES: readonly TurnPhase[] = ["task", "work", "check", "choice"];
const AUDIO_TYPES = /^(audio\/|video\/(webm|mp4)$|application\/octet-stream$)/;
const TOO_BIG = "That clip is too big. Keep it under 25 seconds.";

function parseContext(raw: FormDataEntryValue | null): Record<string, unknown> {
  if (typeof raw !== "string" || raw.length > LIMITS.contextChars) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function sarvamFailed(kind: SarvamFailKind): Response {
  if (kind === "rate_limited") return fail("rate_limited", "Busy right now. Try again in a moment.", 429);
  if (kind === "timeout" || kind === "network")
    return fail("sarvam_error", "That took too long. Try again, or type it.", 504);
  return fail("sarvam_error", "Could not hear that clip. Try again, or type it.", 502);
}

export async function POST(request: Request): Promise<Response> {
  if (!allow("turn", request)) return rateLimited();
  if (bodyTooLarge(request)) return fail("too_large", TOO_BIG, 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("bad_request", "Send the turn as form data.", 400);
  }

  const phase = PHASES.find((p) => p === form.get("phase"));
  if (!phase) return fail("bad_request", "Unknown phase.", 400);

  const sent = form.get("audio");
  const audio = typeof sent === "string" ? null : sent;
  const text = clip(form.get("text"), LIMITS.textChars);
  if (audio && audio.size > LIMITS.audioBytes) return fail("too_large", TOO_BIG, 413);
  if (audio?.size && audio.type && !AUDIO_TYPES.test(audio.type))
    return fail("bad_request", "That file is not audio.", 400);
  if (!audio?.size && !text)
    return audio
      ? fail("empty_audio", "The clip was empty. Try again, or type it.", 400)
      : fail("bad_request", "Send a clip or some text.", 400);

  const context = parseContext(form.get("context"));
  const task = clip(context.task, LIMITS.taskChars);
  const question = clip(context.question, LIMITS.taskChars);
  const A = clip(context.A, LIMITS.taskChars);
  const B = clip(context.B, LIMITS.taskChars);
  if (phase === "choice" && !(A && B)) return fail("bad_request", "The two options are missing.", 400);

  let transcript = text;
  if (audio?.size) {
    const heard = await transcribe(audio, audio.name || "clip.webm");
    if (!heard.ok) return sarvamFailed(heard.kind);
    transcript = heard.data.trim();
  }
  if (phase === "task" && !transcript)
    return fail("empty_audio", "No words came through. Try again, or type it.", 422);

  const body: TurnOk = { ok: true, transcript };
  if (phase === "work") {
    const step = clip(context.step, LIMITS.stepChars);
    body.label = (await judgeWork(transcript, { task, step }, LABEL_THRESHOLD)).label;
  } else if (phase === "check") {
    const said = clipList(context.said, LIMITS.saidLines, LIMITS.textChars);
    body.passed = await judgeCheck(transcript, { task, question, said }, CHECK_THRESHOLD);
  } else if (phase === "choice") {
    body.choice = (await judgeChoice(transcript, { question, A, B }, CHOICE_THRESHOLD)).choice;
  }
  return Response.json(body);
}

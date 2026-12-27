// Every Sarvam API call. The scripts import this file in plain Node, so use only type imports here.
import type { CheckContext, ChoiceContext, ClipLabel, ForkSide, Lang, WorkContext } from "../types";

if (typeof window !== "undefined") {
  throw new Error("src/lib/server/sarvam.ts must not be imported in the browser");
}

const BASE_URL = "https://api.sarvam.ai";

const MODELS = {
  stt: "saaras:v4",
  judge: "sarvam-prism",
  chat: "sarvam-105b-conversations",
  tts: "bulbul:v4-flash",
} as const;

const TIMEOUTS = { stt: 8_000, judge: 6_000, chat: 10_000, tts: 12_000 } as const;

export type SarvamFailKind =
  | "no_key"
  | "timeout"
  | "network"
  | "auth"
  | "quota"
  | "rate_limited"
  | "bad_request"
  | "upstream"
  | "bad_response";

export interface SarvamOk<T> {
  ok: true;
  data: T;
  ms: number;
}

export interface SarvamFail {
  ok: false;
  kind: SarvamFailKind;
  ms: number;
  status?: number;
  /** For server logs only. */
  detail?: string;
}

export type SarvamResult<T> = SarvamOk<T> | SarvamFail;

function kindForStatus(status: number): SarvamFailKind {
  if (status === 401 || status === 403) return "auth";
  if (status === 402) return "quota";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "upstream";
  return "bad_request";
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** "code: message" from a Sarvam error body. */
function errorDetail(body: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(body);
    if (isRecord(parsed) && isRecord(parsed.error)) {
      return `${String(parsed.error.code ?? "")}: ${String(parsed.error.message ?? "")}`.slice(0, 300);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

const RETRY_WAIT_MS = 400;

/** Never throws. Retries a 429 or 503 once, inside the time limit. */
async function post(
  what: string,
  path: string,
  body: FormData | Record<string, unknown>,
  timeoutMs: number,
): Promise<SarvamResult<unknown>> {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) return { ok: false, kind: "no_key", ms: 0 };

  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  const signal = AbortSignal.timeout(timeoutMs);
  let fail: SarvamFail;
  try {
    const isForm = body instanceof FormData;
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(BASE_URL + path, {
        method: "POST",
        headers: isForm
          ? { "api-subscription-key": key }
          : { "api-subscription-key": key, "content-type": "application/json" },
        body: isForm ? body : JSON.stringify(body),
        signal,
      });
      const text = await res.text();
      if (res.ok) {
        try {
          return { ok: true, data: JSON.parse(text) as unknown, ms: elapsed() };
        } catch {
          fail = { ok: false, kind: "bad_response", ms: elapsed(), status: res.status };
        }
        break;
      }
      fail = { ok: false, kind: kindForStatus(res.status), ms: elapsed(), status: res.status, detail: errorDetail(text) };
      const retryable = res.status === 429 || res.status === 503;
      if (!retryable || attempt > 0 || elapsed() + 2 * RETRY_WAIT_MS > timeoutMs) break;
      console.warn(`[sarvam] ${what} got ${res.status}, trying once more`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_WAIT_MS));
    }
  } catch {
    fail = { ok: false, kind: signal.aborted ? "timeout" : "network", ms: elapsed() };
  }
  console.warn(`[sarvam] ${what} failed: ${fail.kind}`, fail.status ?? "", fail.detail ?? "", `${fail.ms}ms`);
  return fail;
}

function badResponse(what: string, ms: number): SarvamFail {
  console.warn(`[sarvam] ${what} failed: bad_response (unexpected body shape)`);
  return { ok: false, kind: "bad_response", ms };
}

// Saaras

/** `translit` returns Hindi in Roman letters and leaves English alone. */
export async function transcribe(file: Blob, filename: string): Promise<SarvamResult<string>> {
  // Saaras rejects untyped files, and types with a codec suffix.
  const bareType = file.type.split(";")[0].trim() || "audio/webm";
  const form = new FormData();
  form.set("file", file.slice(0, file.size, bareType), filename);
  form.set("model", MODELS.stt);
  form.set("mode", "translit");
  form.set("language_code", "unknown"); // people switch between Hindi and English mid-sentence

  const res = await post("transcribe", "/speech-to-text", form, TIMEOUTS.stt);
  if (!res.ok) return res;
  if (!isRecord(res.data) || typeof res.data.transcript !== "string") return badResponse("transcribe", res.ms);
  return { ok: true, data: res.data.transcript, ms: res.ms };
}

// Prism

interface PrismChoiceQuestion {
  type: "choice";
  instructions: string;
  /** Option id -> when it applies. */
  criteria: Record<string, string>;
}

interface PrismChoiceAnswer {
  choice: string;
  probabilities: Record<string, number>;
}

async function prismAsk<K extends string>(
  state: Record<string, unknown>,
  questions: Record<K, PrismChoiceQuestion>,
): Promise<SarvamResult<Record<K, PrismChoiceAnswer>>> {
  const res = await post("prism", "/v2/systemone", { model: MODELS.judge, state, questions }, TIMEOUTS.judge);
  if (!res.ok) return res;
  if (!isRecord(res.data) || !isRecord(res.data.answers)) return badResponse("prism", res.ms);

  const answers = {} as Record<K, PrismChoiceAnswer>;
  for (const id of Object.keys(questions) as K[]) {
    const answer = res.data.answers[id];
    if (!isRecord(answer) || typeof answer.choice !== "string" || !isRecord(answer.probabilities)) {
      return badResponse("prism", res.ms);
    }
    const probabilities: Record<string, number> = {};
    for (const [option, p] of Object.entries(answer.probabilities)) {
      if (typeof p === "number" && Number.isFinite(p)) probabilities[option] = p;
    }
    answers[id] = { choice: answer.choice, probabilities };
  }
  return { ok: true, data: answers, ms: res.ms };
}

/** The likeliest of `allowed`. */
function topOption<T extends string>(answer: PrismChoiceAnswer, allowed: readonly T[]): { id: T; prob: number } | null {
  let best: { id: T; prob: number } | null = null;
  for (const id of allowed) {
    const prob = answer.probabilities[id];
    if (typeof prob === "number" && (best === null || prob > best.prob)) best = { id, prob };
  }
  return best;
}

function countRealWords(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

const CLIP_LABELS = ["attempt", "quit", "done", "other"] as const;

function workQuestion(): PrismChoiceQuestion {
  return {
    type: "choice",
    instructions:
      "A student is working alone on the `task` and the current `step` given in the state. `said` is what they just said aloud, transcribed from speech in Hindi, English or Hinglish; the transcript may have small errors. What kind of statement is `said`?",
    criteria: {
      attempt:
        "They say something specific that they tried, noticed, worked out or are thinking about the task. It can be right or wrong, finished or half-formed.",
      quit: 'They want to stop, give up, postpone it, or let AI or someone else do it. For example "chhod yaar", "kal kar lunga", "AI kar dega", "mujhse nahi hoga".',
      done: 'They say the step or the task is finished or solved. For example "ho gaya", "done", "solve ho gaya".',
      other:
        "Nothing they tried: only that they are working or about to start (\"main kar raha hoon\"), talk that has nothing to do with the task, speech meant for someone else, or noise.",
    },
  };
}

export interface WorkJudgement {
  label: ClipLabel;
  /** Prism's first pick, before the threshold. */
  raw: ClipLabel | null;
  prob?: number;
  probabilities?: Record<string, number>;
  ms?: number;
}

/** Unsure or failed counts as an attempt: never throw away real work. */
export async function judgeWork(transcript: string, context: WorkContext, threshold: number): Promise<WorkJudgement> {
  if (countRealWords(transcript) < 2) return { label: "other", raw: null };

  const res = await prismAsk({ task: context.task, step: context.step, said: transcript }, { label: workQuestion() });
  if (!res.ok) return { label: "attempt", raw: null, ms: res.ms };
  const top = topOption(res.data.label, CLIP_LABELS);
  if (!top) return { label: "attempt", raw: null, ms: res.ms };
  return {
    label: top.prob < threshold ? "attempt" : top.id,
    raw: top.id,
    prob: top.prob,
    probabilities: res.data.label.probabilities,
    ms: res.ms,
  };
}

const FORK_SIDES = ["A", "B"] as const;

function choiceQuestion(context: ChoiceContext): PrismChoiceQuestion {
  return {
    type: "choice",
    instructions:
      "A listener of an audio story was asked the `question` given in the state, and answered aloud. `said` is their answer, transcribed from speech in Hindi, English or Hinglish; the transcript may have small errors. Which option did they choose?",
    criteria: {
      A: context.A,
      B: context.B,
      neither: "They do not pick one. They say they don't know, ask something, or talk about something else.",
    },
  };
}

export interface ChoiceJudgement {
  choice: ForkSide | null;
  raw: ForkSide | null;
  prob?: number;
  probabilities?: Record<string, number>;
  ms?: number;
}

/** Null when unsure. */
export async function judgeChoice(
  transcript: string,
  context: ChoiceContext,
  threshold: number,
): Promise<ChoiceJudgement> {
  if (countRealWords(transcript) < 1) return { choice: null, raw: null };

  const res = await prismAsk({ question: context.question, said: transcript }, { side: choiceQuestion(context) });
  if (!res.ok) return { choice: null, raw: null, ms: res.ms };
  // "neither" takes its share, so an unclear answer stays under the threshold.
  const top = topOption(res.data.side, FORK_SIDES);
  if (!top) return { choice: null, raw: null, ms: res.ms };
  return {
    choice: top.prob < threshold ? null : top.id,
    raw: top.id,
    prob: top.prob,
    probabilities: res.data.side.probabilities,
    ms: res.ms,
  };
}

/** Did the answer come from doing the work? Wrong is fine, and unsure passes. */
export async function judgeCheck(answer: string, context: CheckContext, threshold: number): Promise<boolean> {
  if (countRealWords(answer) < 2) return false;
  const res = await prismAsk(
    { task: context.task, earlier: context.said, question: context.question, answer },
    {
      check: {
        type: "choice",
        instructions:
          "Someone says they just worked on the `task`. `earlier` is what they said while working. They were asked the `question` and gave the `answer`, transcribed from speech in Hindi, English or Hinglish; it may have small errors. Does the answer show they did the work?",
        criteria: {
          did: "It gives at least one concrete detail about this task: a name, number, step, example, reason, mistake or the exact place they got stuck. It may be wrong, short or half-formed.",
          empty:
            'It gives nothing concrete. It is vague, dodges the question, only repeats it, only claims to have finished, or is about something else. For example "haan ho gaya", "sab samajh aa gaya", "bas padh liya", "pata nahi", "it went well".',
        },
      },
    },
  );
  return !res.ok || (res.data.check.probabilities.empty ?? 0) < threshold;
}

// Sarvam 105B

interface ChatJsonArgs {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  temperature?: number;
}

/** Returns parsed JSON; the caller checks its shape. */
export async function chatJson(args: ChatJsonArgs): Promise<SarvamResult<unknown>> {
  const res = await post(
    "chat",
    "/v2/chat/completions",
    {
      model: MODELS.chat,
      messages: [
        { role: "system", content: args.system },
        { role: "user", content: args.user },
      ],
      max_tokens: args.maxTokens,
      temperature: args.temperature ?? 0.4,
      response_format: {
        type: "json_schema",
        json_schema: { name: args.schemaName, strict: true, schema: args.schema },
      },
    },
    TIMEOUTS.chat,
  );
  if (!res.ok) return res;

  const choices = isRecord(res.data) ? res.data.choices : undefined;
  const first: unknown = Array.isArray(choices) ? choices[0] : undefined;
  const message = isRecord(first) ? first.message : undefined;
  const content = isRecord(message) ? message.content : undefined;
  if (typeof content !== "string") return badResponse("chat", res.ms);
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start === -1 || end <= start) return badResponse("chat", res.ms);
  try {
    return { ok: true, data: JSON.parse(content.slice(start, end + 1)) as unknown, ms: res.ms };
  } catch {
    return badResponse("chat", res.ms);
  }
}

// Bulbul

/** MP3 bytes. `speaker` is a bulbul:v4-flash voice. */
export async function tts(
  text: string,
  lang: Lang,
  speaker: string,
  pace: number,
  timeoutMs: number = TIMEOUTS.tts,
): Promise<SarvamResult<Buffer>> {
  const body = {
    text,
    speaker,
    pace,
    language_code: lang === "english" ? "en-IN" : "hi-IN",
    model: MODELS.tts,
    output_audio_codec: "mp3",
  };

  const res = await post("tts", "/text-to-speech", body, timeoutMs);
  if (!res.ok) return res;
  const audios = isRecord(res.data) ? res.data.audios : undefined;
  if (!Array.isArray(audios) || audios.length === 0 || !audios.every((a) => typeof a === "string")) {
    return badResponse("tts", res.ms);
  }
  const bytes = Buffer.concat(audios.map((a: string) => Buffer.from(a, "base64")));
  if (bytes.length === 0) return badResponse("tts", res.ms);
  return { ok: true, data: bytes, ms: res.ms };
}

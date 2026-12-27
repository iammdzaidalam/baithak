// Speaks one short line with Bulbul.
import { allow, fail, langOf, LIMITS, rateLimited, readBody } from "@/lib/server/guard";
import { tts } from "@/lib/server/sarvam";
import { getStoryMeta } from "@/lib/story";

export const maxDuration = 30;

// The same lines get replayed.
const CACHE_MAX = 100;
const cache = new Map<string, Buffer>();

export async function POST(request: Request): Promise<Response> {
  if (!allow("speak", request)) return rateLimited();
  const input = await readBody(request);
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (!text) return fail("bad_request", "The text is missing.", 400);
  if (text.length > LIMITS.speakChars) return fail("bad_request", "That line is too long to speak.", 400);

  const lang = langOf(input);
  const voice = getStoryMeta().voices[lang];
  const key = `${lang}|${text}`;
  let audio = cache.get(key);
  if (!audio) {
    const spoken = await tts(text, lang, voice.speaker, voice.pace);
    if (!spoken.ok)
      return spoken.kind === "rate_limited"
        ? fail("rate_limited", "Busy right now. Try again in a moment.", 429)
        : fail("sarvam_error", "Speech is unavailable right now.", 502);
    audio = spoken.data;
    cache.set(key, audio);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  }
  return new Response(new Uint8Array(audio), {
    headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=86400" },
  });
}

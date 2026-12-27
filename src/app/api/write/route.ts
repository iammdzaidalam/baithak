// 105B writes from the user's own words: a name for the work, a story line, a check question.
import { say } from "@/lib/lang";
import { CHECK } from "@/lib/server/fallback";
import { allow, clip, clipList, fail, langOf, LIMITS, rateLimited, readBody } from "@/lib/server/guard";
import { chatJson, isRecord } from "@/lib/server/sarvam";
import { DISPLAY_RULE, SPOKEN_TEXT, spokenText } from "@/lib/server/spoken";
import { getEpisode } from "@/lib/story";
import type { Lang, SpokenText, WriteResult } from "@/lib/types";

export const maxDuration = 30;

const WORK = `Someone in India was asked what work they keep putting off, and answered aloud. Give the short name of that work, as it would be written on a label.
- 1 to 4 words. A noun, not a sentence. Keep their own word for it: "DSA", "English speaking", "Thesis ka chapter 2", "Gym".
- If they named several things, take the first.
${DISPLAY_RULE}
Reply with JSON only.`;

const DETAIL = `You get what a person said while working on a task. Write the one sentence they would say about it later that night, telling the story to a friend.
- First person, past tense, 5 to 14 words. One concrete detail from "They said", preferably where it went wrong or turned. Invent nothing.
- Do not say how many attempts there were. Do not name the task. No feelings, no lesson, no advice, no exclamation marks.
${DISPLAY_RULE}

Example, Language hinglish, They said ["maine two pointers lagaya par left aage nahi badha","array sorted nahi tha isliye galat aaya"]:
{"display":"Array sorted hi nahi tha, isliye pehla jawaab galat aaya.","speech":"Array sorted ही नहीं था, इसलिए पहला जवाब ग़लत आया."}
Example, Language english, They said ["pehla paragraph likha par boring laga","intro ko do baar kaata"]:
{"display":"I cut the introduction twice, and it was still boring.","speech":"I cut the introduction twice, and it was still boring."}
Reply with JSON only.`;

const QUESTION = `Someone has just worked on a task alone, saying their attempts aloud. Write one question that is easy for a person who really did it, and hard for a person who only pretended.
- Ask about one concrete thing in "They said": what came out, why they chose it, where exactly it broke, what they would try next.
- One sentence, under 18 words. Answerable aloud in one sentence, without looking anything up.
- Do not put the answer in the question. Do not correct them or teach. Do not ask whether they did it.
- Do not ask anything in "Already asked".
- No praise, no greeting, no exclamation marks. Curious and plain, like a friend at the next desk. In Hinglish, say "tum".
${DISPLAY_RULE}

Example, Language hinglish, They said ["left aur right pointer rakha","sum bada aaya toh left badhaya, galat nikla"]:
{"display":"Sum bada aane par tumne left hi kyun badhaya?","speech":"Sum बड़ा आने पर तुमने left ही क्यों बढ़ाया?"}
Example, Language english, They said ["I described my room for a minute","kept mixing up is and was"]:
{"display":"Which sentence made you mix up is and was?","speech":"Which sentence made you mix up is and was?"}
Reply with JSON only.`;

const COUNTS = {
  hinglish: ["Ek", "Do", "Teen", "Chaar", "Paanch", "Chhe", "Saat", "Aath", "Nau", "Das"],
  speech: ["एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ", "दस"],
  english: ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"],
};

const ok = (text: SpokenText) => Response.json({ ok: true, text } satisfies WriteResult);

async function ask(system: string, lang: Lang, facts: string[], maxChars: number): Promise<SpokenText | null> {
  // 105B sometimes mixes up the scripts, so try twice.
  for (const temperature of [0.3, 0.6]) {
    const user = [`Language: ${lang}`, ...facts].join("\n");
    const reply = await chatJson({ system, user, schemaName: "line", schema: SPOKEN_TEXT, maxTokens: 400, temperature });
    if (!reply.ok) return null;
    const text = spokenText(reply.data, lang, maxChars);
    if (text) return text;
  }
  return null;
}

function fill(line: string, work: string, n: string, detail: string): string {
  return line
    .replaceAll("{work}", work)
    // Capital only at the start of a sentence.
    .replace(/(^|[.] )?\{n\}/g, (_, start?: string) => (start === undefined ? n.toLowerCase() : start + n))
    .replace("{detail}", detail)
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(request: Request): Promise<Response> {
  if (!allow("write", request)) return rateLimited();
  const input = await readBody(request);
  const lang = langOf(input);

  if (input.kind === "work") {
    const said = clip(input.said, LIMITS.taskChars);
    if (!said) return fail("bad_request", "The work is missing.", 400);
    const plain = said.replace(/[.।!?]+$/, "").slice(0, 40);
    return ok((await ask(WORK, lang, [`They said: ${JSON.stringify(said)}`], 48)) ?? { display: plain, speech: plain });
  }

  const lines = clipList(input.said, LIMITS.saidLines, LIMITS.stepChars);
  const said = `They said: ${JSON.stringify(lines)}`;

  if (input.kind === "line") {
    const own = getEpisode(clip(input.episodeId, 8))?.lines.find((l) => l.own)?.own;
    const work = isRecord(input.work) ? input.work : {};
    const display = clip(work.display, 60);
    const speech = clip(work.speech, 60);
    if (!own || !display || !speech) return fail("bad_request", "Unknown episode or no work.", 400);
    const attempts = Math.max(1, Number(input.attempts) || 1);
    const count = (words: string[]) => words[attempts - 1] ?? String(attempts);
    const detail = lines.length && own.english.includes("{detail}") ? await ask(DETAIL, lang, [said], 130) : null;
    const base = say(own, lang);
    return ok({
      display: fill(base.display, display, count(COUNTS[lang]), detail?.display ?? ""),
      speech: fill(base.speech, speech, count(COUNTS[lang === "english" ? "english" : "speech"]), detail?.speech ?? ""),
    });
  }

  if (input.kind === "check") {
    const task = clip(input.task, LIMITS.taskChars);
    if (!task) return fail("bad_request", "The task is missing.", 400);
    const asked = clipList(input.asked, 4, LIMITS.stepChars);
    const facts = [`Task: ${JSON.stringify(task)}`, said, `Already asked: ${JSON.stringify(asked)}`];
    return ok((await ask(QUESTION, lang, facts, 180)) ?? say(CHECK, lang));
  }

  return fail("bad_request", "Unknown kind.", 400);
}

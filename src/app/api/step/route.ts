// Turns the task into one small first step, and a smaller one.
import { say } from "@/lib/lang";
import { STEPS } from "@/lib/server/fallback";
import { allow, clip, clipList, fail, langOf, LIMITS, rateLimited, readBody } from "@/lib/server/guard";
import { chatJson, isRecord } from "@/lib/server/sarvam";
import { DISPLAY_RULE, SPOKEN_TEXT, spokenText } from "@/lib/server/spoken";
import type { StepOk } from "@/lib/types";

export const maxDuration = 30;

const SYSTEM = `You are the companion in Baithak, an app for people in India who keep putting off their work: study, writing, practice, chores, anything. The user has said aloud what they need to do. Give them one small first step.

Rules:
- "step": one concrete action they can start right now. About two minutes of work. Under 15 words. Small enough that it is hard to refuse.
- "smaller": about half of "step". Under 12 words. It is offered if they want to quit.
- Name the actual thing from their task (the topic, chapter or problem). No generic study advice.
- Never solve the task, give the answer or explain the concept. Only say what to do next.
- No praise, no motivation, no lecture, no emojis, no exclamation marks. Plain and dry, like a calm friend at the next desk.
- If earlier steps are listed, the user has already finished them. Give the next small step that goes further into the task. Do not repeat an earlier step or give a part of one.
${DISPLAY_RULE}

Example for the task "Ek DSA problem karni hai, two pointers.":
{"step":{"display":"Sirf pehla example haath se chala ke dekho.","speech":"सिर्फ़ पहला example हाथ से चला के देखो।"},"smaller":{"display":"Bas problem statement ek baar padho.","speech":"बस problem statement एक बार पढ़ो।"}}

Example for the task "Mujhe history ka chapter 3 padhna hai, French Revolution.":
{"step":{"display":"French Revolution chapter ke headings ek baar padh lo.","speech":"French Revolution chapter के headings एक बार पढ़ लो।"},"smaller":{"display":"Bas chapter 3 ka pehla heading padho.","speech":"बस chapter 3 का पहला heading पढ़ो।"}}

Reply with JSON only.`;

const SCHEMA = {
  type: "object",
  properties: { step: SPOKEN_TEXT, smaller: SPOKEN_TEXT },
  required: ["step", "smaller"],
  additionalProperties: false,
};

export async function POST(request: Request): Promise<Response> {
  if (!allow("step", request)) return rateLimited();
  const input = await readBody(request);
  const task = clip(input.task, LIMITS.taskChars);
  if (!task) return fail("bad_request", "The task is missing.", 400);
  const lang = langOf(input);
  const previous = clipList(input.previousSteps, LIMITS.previousSteps, LIMITS.stepChars);

  const user = [
    `Language: ${lang}`,
    `Task: ${JSON.stringify(task)}`,
    ...(previous.length ? ["Earlier steps, oldest first:"] : []),
    ...previous.map((s, i) => `${i + 1}. ${s}`),
  ].join("\n");
  const reply = await chatJson({ system: SYSTEM, user, schemaName: "first_step", schema: SCHEMA, maxTokens: 400 });
  const data = reply.ok && isRecord(reply.data) ? reply.data : {};
  const step = spokenText(data.step, lang);
  const smaller = spokenText(data.smaller, lang);

  const plain = STEPS[previous.length % STEPS.length];
  const body: StepOk =
    step && smaller
      ? { ok: true, step, smaller }
      : { ok: true, step: say(plain.step, lang), smaller: say(plain.smaller, lang) };
  return Response.json(body);
}

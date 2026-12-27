// The built-in puzzle for the 2-minute demo.
import { say } from "./lang";
import type { Both, Lang, Line, SpokenText } from "./types";

// Answer: Bilal, Asha, Chitra, Dev.
export const DEMO_TASK: { task: Both; clues: Both[]; steps: { step: Line; smaller: Line }[] } = {
  task: {
    hinglish: "Bench par Asha, Bilal, Chitra aur Dev. Kaun kahan baitha hai?",
    english: "Asha, Bilal, Chitra and Dev on a bench. Who sits where?",
  },
  clues: [
    { hinglish: "Asha aur Chitra beech ki do seats par hain.", english: "Asha and Chitra have the two middle seats." },
    { hinglish: "Bilal, Chitra ke left mein kahin hai.", english: "Bilal is somewhere to the left of Chitra." },
    { hinglish: "Dev, Asha ke bagal mein nahi hai.", english: "Dev is not next to Asha." },
  ],
  steps: [
    {
      step: {
        hinglish: "Bolo, Bilal aur Dev kahan kahan baith sakte hain.",
        speech: "बोलो, बिलाल और देव कहाँ कहाँ बैठ सकते हैं.",
        english: "Say where Bilal and Dev could sit.",
      },
      smaller: {
        hinglish: "Pehla clue padho. Kaunsi do seats bachi?",
        speech: "पहला clue पढ़ो. कौनसी दो seats बची?",
        english: "Read the first clue. Which two seats are left?",
      },
    },
    {
      step: {
        hinglish: "Ab Dev ko bithao. Kaunsa kona, aur kyun?",
        speech: "अब देव को बिठाओ. कौनसा कोना, और क्यों?",
        english: "Now seat Dev. Which end, and why?",
      },
      smaller: {
        hinglish: "Ek seat batao jahan Dev nahi baith sakta.",
        speech: "एक seat बताओ जहाँ देव नहीं बैठ सकता.",
        english: "Name one seat Dev cannot take.",
      },
    },
    {
      step: {
        hinglish: "Poora order bolo, left se right. Galat bhi chalega.",
        speech: "पूरा order बोलो, left से right. ग़लत भी चलेगा.",
        english: "Say the whole order, left to right. Wrong is fine.",
      },
      smaller: {
        hinglish: "Koi bhi order bol do, phir ek clue se milao.",
        speech: "कोई भी order बोल दो, फिर एक clue से मिलाओ.",
        english: "Guess any order, then test it against one clue.",
      },
    },
  ],
};

interface DemoStepInfo {
  speech: string;
  /** Null when the smaller step is already on screen. */
  smaller: SpokenText | null;
  next: SpokenText | null;
}

/** Finds a step by its text, so a reloaded demo still works. */
export function demoStepInfo(display: string, lang: Lang): DemoStepInfo | null {
  const { steps } = DEMO_TASK;
  const isOn = (l: Line) => l.hinglish === display || l.english === display;
  const i = steps.findIndex((s) => isOn(s.step) || isOn(s.smaller));
  if (i === -1) return null;
  const next = steps[i + 1] ? say(steps[i + 1].step, lang) : null;
  return isOn(steps[i].step)
    ? { speech: say(steps[i].step, lang).speech, smaller: say(steps[i].smaller, lang), next }
    : { speech: say(steps[i].smaller, lang).speech, smaller: null, next };
}

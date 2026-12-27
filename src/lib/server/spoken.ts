// Text 105B writes: `display` for the screen, `speech` for Bulbul.
import type { Lang, SpokenText } from "../types";

export const SPOKEN_TEXT = {
  type: "object",
  properties: { display: { type: "string" }, speech: { type: "string" } },
  required: ["display", "speech"],
  additionalProperties: false,
};

export const DISPLAY_RULE = `- When Language is hinglish: "display" is everyday Hinglish in Roman (Latin) letters only, never a Devanagari character. "speech" is the same sentence for text-to-speech: Hindi words in Devanagari, English words kept in Latin letters.
- When Language is english: write plain, simple English, even if the user spoke Hindi. "speech" is the same as "display".`;

const PICTOGRAPHS = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
const DEVANAGARI = /[\u0900-\u097F]/;
// Roman Hindi in English text, or in the line for Bulbul, means 105B mixed up the scripts.
const ROMAN_HINDI = /\b(hai|hain|tha|thi|ka|ki|ko|mein|se|par|aur|nahi|kya|kahan|kyun|kaunsa|maine|tumne|mujhe|tum|raha|rahi|kiya|kaise|toh|liye)\b/i;

/** Null when the text is empty, too long or in the wrong script. */
export function spokenText(value: unknown, lang: Lang, maxChars = 160): SpokenText | null {
  if (typeof value !== "object" || value === null) return null;
  const tidy = (x: unknown) => (typeof x === "string" ? x.replace(PICTOGRAPHS, "").replace(/\s+/g, " ").trim() : "");
  const { display, speech } = value as Record<string, unknown>;
  const d = tidy(display);
  const s = lang === "english" ? d : tidy(speech);
  if (!d || !s || d.length > maxChars || s.length > maxChars || DEVANAGARI.test(d) || ROMAN_HINDI.test(s)) return null;
  return { display: d[0].toUpperCase() + d.slice(1), speech: s };
}

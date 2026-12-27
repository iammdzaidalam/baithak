import type { Lang, Line, SpokenText } from "./types";

export function say(line: Line, lang: Lang): SpokenText {
  return { display: line[lang], speech: lang === "english" ? line.english : line.speech };
}

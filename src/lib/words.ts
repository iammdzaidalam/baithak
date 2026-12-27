// No imports here: scripts/check-words.mjs runs this in plain Node.

const MAX_WORDS = 4;

/** Each word with where it ends in the line (0 to 1) and the caption it belongs to. */
export function captionWords(text: string): { word: string; end: number; group: number }[] {
  const words = text.split(/\s+/).filter(Boolean);
  const total = words.reduce((n, w) => n + w.length + 1, 0);
  // Split at punctuation, then cut long phrases evenly so no word is left alone.
  const pieces: string[][] = [];
  let phrase: string[] = [];
  words.forEach((word, i) => {
    phrase.push(word);
    if (!/[.,?!]$/.test(word) && i < words.length - 1) return;
    const n = Math.ceil(phrase.length / MAX_WORDS);
    for (let k = 0; k < n; k++)
      pieces.push(phrase.slice(Math.round((k * phrase.length) / n), Math.round(((k + 1) * phrase.length) / n)));
    phrase = [];
  });
  let at = 0;
  return pieces.flatMap((piece, group) =>
    piece.map((word) => {
      at += word.length + 1;
      return { word, end: at / total, group };
    }),
  );
}

/** True when two attempts are mostly the same words. */
export function sameWords(a: string, b: string): boolean {
  const words = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []);
  const [x, y] = [words(a), words(b)];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared > 0 && shared / (x.size + y.size - shared) >= 0.8;
}

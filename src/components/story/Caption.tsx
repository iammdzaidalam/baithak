"use client";
// The spoken line, a few words at a time, with the current word lit.
import { useEffect, useMemo, useState } from "react";
import { captionWords } from "@/lib/words";

/** `at` returns how far the voice is through the line, 0 to 1. */
export function Caption({ text, at, running }: { text: string; at: () => number; running: boolean }) {
  const words = useMemo(() => captionWords(text), [text]);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const read = () => {
      const p = at();
      const i = words.findIndex((w) => p < w.end);
      setIndex(i === -1 ? words.length - 1 : i);
    };
    read();
    if (!running) return;
    const timer = setInterval(read, 90);
    return () => clearInterval(timer);
  }, [words, at, running]);
  const group = words[index]?.group;
  return (
    <p aria-hidden="true" className="caption">
      {words.map((w, i) =>
        w.group === group ? (
          <span key={i} className={i === index ? "text-accent" : undefined}>
            {w.word}{" "}
          </span>
        ) : null,
      )}
    </p>
  );
}

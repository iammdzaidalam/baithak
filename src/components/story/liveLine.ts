"use client";
// The line about the user's own work: 105B writes it, Bulbul says it.
import { useEffect, useState } from "react";
import { speak, write } from "@/lib/api";
import { countedAttempts, getState, saidIn, saveLive } from "@/lib/store";
import type { Lang, SpokenText } from "@/lib/types";

export interface LiveLine {
  text: SpokenText;
  /** Null when Bulbul could not say it. */
  url: string | null;
}

const asked = new Map<string, Promise<LiveLine | null>>();

async function make(episodeId: string, lang: Lang): Promise<LiveLine | null> {
  const { work, progress, sittings } = getState();
  if (!work) return null;
  const saved = progress.live[episodeId];
  let text: SpokenText | null = saved?.lang === lang ? saved : null;
  if (!text) {
    const opened = sittings.findLast((s) => s.cleared);
    const res = await write({
      kind: "line",
      lang,
      episodeId,
      work,
      attempts: countedAttempts(opened ?? null),
      said: opened ? saidIn(opened) : [],
    });
    if (!res.ok) return null;
    text = res.text;
    saveLive(episodeId, text, lang);
  }
  return { text, url: await speak({ text: text.speech, lang }) };
}

/** Undefined while loading, null when it failed. */
export function useLiveLine(episodeId: string, lang: Lang): LiveLine | null | undefined {
  const [line, setLine] = useState<LiveLine | null | undefined>(undefined);
  useEffect(() => {
    let here = true;
    const { work, sittings } = getState();
    const key = [episodeId, lang, work?.display, sittings.length].join("|");
    if (!asked.has(key)) asked.set(key, make(episodeId, lang));
    void asked.get(key)!.then((l) => here && setLine(l));
    return () => {
      here = false;
    };
  }, [episodeId, lang]);
  return line;
}

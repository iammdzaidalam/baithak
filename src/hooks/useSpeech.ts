"use client";
// Plays Bulbul lines one at a time.
import { useCallback, useEffect, useRef } from "react";
import { speak } from "@/lib/api";
import { getState } from "@/lib/store";

export function useSpeech() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0); // a newer line, or stop, cancels one still loading

  const stop = useCallback(() => {
    turn.current += 1;
    audio.current?.pause();
  }, []);

  /** False when Bulbul could not say it. */
  const play = useCallback(async (text: string): Promise<boolean> => {
    const mine = ++turn.current;
    const url = await speak({ text, lang: getState().lang });
    if (!url) return false;
    if (mine !== turn.current) {
      URL.revokeObjectURL(url);
      return true;
    }
    audio.current ??= new Audio();
    if (audio.current.src) URL.revokeObjectURL(audio.current.src);
    audio.current.src = url;
    audio.current.play().catch(() => {});
    return true;
  }, []);

  useEffect(() => stop, [stop]);

  return { play, stop };
}

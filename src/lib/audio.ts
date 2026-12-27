"use client";
import { useEffect, useState } from "react";
import { STORY_ID } from "./config";
import type { Lang } from "./types";

/** Written by scripts/make-audio.mjs. Keys are "<language>/<episode id>". */
interface AudioManifest {
  rendered: string[];
  /** Start of each line in seconds; the last one is the question. */
  cues: Record<string, number[]>;
  length: Record<string, number>;
}

let loaded: Promise<AudioManifest> | null = null;

/** Null while loading. */
export function useAudioManifest(): AudioManifest | null {
  const [manifest, setManifest] = useState<AudioManifest | null>(null);
  useEffect(() => {
    loaded ??= fetch(`/audio/${STORY_ID}/manifest.json`)
      .then((r) => r.json())
      .catch(() => ({ rendered: [], cues: {}, length: {} }));
    void loaded.then(setManifest);
  }, []);
  return manifest;
}

export const audioKey = (lang: Lang, episodeId: string) => `${lang}/${episodeId}`;
export const audioUrl = (key: string) => `/audio/${STORY_ID}/${key}.mp3`;

import audio from "../../public/audio/s2/manifest.json";
import { STORY_ID } from "./config";
import type { Lang } from "./types";

/** Written by scripts/make-audio.mjs. Keys are "<language>/<episode id>". */
interface AudioManifest {
  rendered: string[];
  /** Start of each line in seconds; the last one is the question. */
  cues: Record<string, number[]>;
  /** Seconds. */
  length: Record<string, number>;
}

export const manifest: AudioManifest = audio;

export const audioKey = (lang: Lang, episodeId: string) => `${lang}/${episodeId}`;
export const audioUrl = (key: string) => `/audio/${STORY_ID}/${key}.mp3`;

"use client";
import Link from "next/link";
import { audioKey, useAudioManifest } from "@/lib/audio";
import { mmss } from "@/lib/clock";
import { EPISODE_COUNT } from "@/lib/config";
import { episodeIdFor, useAppState, useT } from "@/lib/store";
import { getEpisode } from "@/lib/story";
import type { Progress, StoryStatus } from "@/lib/types";

/** Titles ahead of you stay hidden. */
export function TrackList({ progress, status }: { progress: Progress; status: StoryStatus }) {
  const on = progress.path.length + 1; // the last episode that is open
  const manifest = useAudioManifest();
  const { lang } = useAppState();
  const t = useT();

  return (
    <ol>
      {Array.from({ length: EPISODE_COUNT }, (_, i) => {
        const number = i + 1;
        const id = episodeIdFor(number, progress.path);
        const open = number <= on;
        const heard = open && progress.heard.includes(id);
        const now = number === on && status.kind === "episode_ready";
        const length = manifest?.length[audioKey(lang, id)];
        const row = (
          <>
            <span className="w-3 text-ink-soft tabular-nums">{number}</span>
            {open ? (
              <span className="truncate font-medium">{getEpisode(id)?.title[lang]}</span>
            ) : (
              <span className="truncate text-ink-soft">
                {number === on + 1 ? t("Tumhari choice se khulega", "Your choice opens it") : t("Abhi band", "Not open yet")}
              </span>
            )}
            <span className="ml-auto text-ink-soft tabular-nums">
              {heard ? t("Suna", "Heard") : open && length ? mmss(length) : ""}
            </span>
          </>
        );
        const grid = "flex min-h-11 items-center gap-3 border-t border-white/8";
        return (
          <li key={number}>
            {now ? (
              <Link href="/story" className={`${grid} transition-colors hover:text-accent`}>
                {row}
              </Link>
            ) : (
              <div className={grid}>{row}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

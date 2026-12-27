"use client";
// Home: the one next thing to do.
import { useState } from "react";
import { SitLinks } from "@/components/sitting/SitLinks";
import { ButtonLink, LINK } from "@/components/ui/Button";
import { Screen } from "@/components/ui/Screen";
import { useHydrated } from "@/lib/clock";
import { EPISODE_COUNT } from "@/lib/config";
import { countedAttempts, glide, storyStatus, useAppState, useT } from "@/lib/store";
import { getEpisode, getStoryMeta } from "@/lib/story";
import { Start, WorkHeard } from "./Start";
import { TrackList } from "./TrackList";

export function Home() {
  const hydrated = useHydrated(); // saved state is unknown until then
  const state = useAppState();
  const t = useT();
  const [changing, setChanging] = useState(false);
  const { lang, work, progress, current } = state;

  if (!hydrated) return <Screen shot="home" lit dock={false} />;
  if (!work) return <Start />;
  if (changing) return <Start onDone={() => setChanging(false)} />;
  if (progress.heard.length === 0) return <WorkHeard work={work.display} onChange={() => setChanging(true)} />;

  const status = storyStatus(state);
  const episode = status.kind === "finished" ? undefined : getEpisode(status.episodeId);
  const story = getStoryMeta().title[lang];

  return (
    <Screen shot="home" lit={status.kind === "fork_locked"} step={status.kind}>
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Baithak</h1>
        <p className="text-ink-soft">
          {t("Kaam", "Work")}: <span className="text-ink">{work.display}</span>
          <button type="button" className={`${LINK} ml-3 min-h-8!`} onClick={() => glide(() => setChanging(true))}>
            {t("Badlo", "Change")}
          </button>
        </p>
      </div>

      {status.kind === "finished" ? (
        <>
          <p className="title">{t("Kahani poori hui.", "The story is over.")}</p>
          <ButtonLink href="/story" className="w-full">
            {t("Tumhare chunav dekho", "See where your choices led")}
          </ButtonLink>
        </>
      ) : status.kind === "episode_ready" ? (
        <>
          <p className="title">{episode?.title[lang]}</p>
          <ButtonLink href="/story" className="w-full">
            {t(`Episode ${status.number} suno`, `Play episode ${status.number}`)}
          </ButtonLink>
        </>
      ) : (
        <>
          <p className="title">{episode?.fork?.question[lang]}</p>
          {status.kind === "fork_unlocked" ? (
            <ButtonLink href="/story" className="w-full">
              {t("Bolo, kya karoge", "Say what you do")}
            </ButtonLink>
          ) : (
            <SitLinks />
          )}
        </>
      )}
      {current && !current.cleared && status.kind !== "fork_locked" ? (
        <ButtonLink href="/sitting" variant="quiet" className="w-full">
          {t("Baithak jaari rakho", "Resume your sitting")}, {countedAttempts(current)}/{current.target}
        </ButtonLink>
      ) : null}

      <div>
        <h2 className="pb-1 font-semibold">
          {story} <span className="font-normal text-ink-soft">{EPISODE_COUNT} episodes</span>
        </h2>
        <TrackList progress={progress} status={status} />
      </div>
    </Screen>
  );
}

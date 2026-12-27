"use client";
import { Deck } from "@/components/room/Deck";
import { StartOver } from "@/components/home/StartOver";
import { ButtonLink, LINK } from "@/components/ui/Button";
import { Screen } from "@/components/ui/Screen";
import { audioKey, audioUrl, useAudioManifest } from "@/lib/audio";
import { useHydrated } from "@/lib/clock";
import { EPISODE_COUNT } from "@/lib/config";
import { episodeIdFor, storyStatus, useAppState, useT } from "@/lib/store";
import { getEpisode } from "@/lib/story";
import { EpisodePlayer, Lines } from "./EpisodePlayer";
import { ForkPanel } from "./ForkPanel";

export function StoryScreen() {
  const hydrated = useHydrated();
  const state = useAppState();
  const manifest = useAudioManifest();
  const t = useT();
  const { lang, progress } = state;
  const status = storyStatus(state);
  const id = status.kind === "finished" ? episodeIdFor(EPISODE_COUNT, progress.path) : status.episodeId;
  const episode = getEpisode(id);
  const key = audioKey(lang, id);

  if (!hydrated || !manifest || !episode)
    return (
      <Screen
        shot="player"
        lit
        live={<Deck lit playing={false} progress={null} episode={episode?.number ?? 1} title="" story="" parts={[]} />}
      />
    );

  if (status.kind === "episode_ready")
    return (
      <EpisodePlayer
        key={key}
        episode={episode}
        lang={lang}
        audioUrl={manifest.rendered.includes(key) ? audioUrl(key) : null}
        cues={manifest.cues[key]}
      />
    );

  // Between episodes: the box. After the last one: the dark room.
  return (
    <Screen
      shot={status.kind === "finished" ? "home" : "parcel"}
      lit={status.kind !== "finished"}
      step={`${id}-${status.kind}`}
    >
      {status.kind !== "finished" && episode.fork ? (
        <ForkPanel key={id} fork={episode.fork} unlocked={status.kind === "fork_unlocked"} />
      ) : (
        <>
          <h1 className="title">{t("Kahani yahan tak, tumhare chunav se.", "Your choices brought the story here.")}</h1>
          <ol>
            {progress.path.map((side, i) => {
              const fork = getEpisode(episodeIdFor(i + 1, progress.path))?.fork;
              return fork ? (
                <li key={i} className="border-t border-white/8 py-3">
                  <p className="text-ink-soft">{fork.question[lang]}</p>
                  <p className="font-semibold">{fork[side][lang]}</p>
                </li>
              ) : null;
            })}
          </ol>
          <ButtonLink href="/progress">{t("Kitna kaam hua", "See the work behind it")}</ButtonLink>
          <StartOver />
        </>
      )}

      <details className="border-t border-white/8">
        <summary className={`${LINK} cursor-pointer`}>
          {t(`Episode ${episode.number} phir se padho`, `Read episode ${episode.number} again`)}
        </summary>
        <Lines lines={episode.lines} lang={lang} own={progress.live[id]?.lang === lang ? progress.live[id].display : undefined} />
      </details>
    </Screen>
  );
}

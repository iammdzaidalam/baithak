"use client";
// Plays one episode. The user's own line replaces the general one inside the recording.
// Without a recording, the lines appear one by one.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Deck } from "@/components/room/Deck";
import { LINK } from "@/components/ui/Button";
import { Screen } from "@/components/ui/Screen";
import { mmss } from "@/lib/clock";
import { EPISODE_COUNT } from "@/lib/config";
import { glide, markHeard, useT } from "@/lib/store";
import { CHARS_PER_SECOND, getStoryMeta } from "@/lib/story";
import type { Episode, EpisodeLine, Lang } from "@/lib/types";
import { Caption } from "./Caption";
import { useLiveLine } from "./liveLine";

/** `reached` dims the lines still to come. */
export function Lines({ lines, lang, own, reached }: { lines: EpisodeLine[]; lang: Lang; own?: string; reached?: number }) {
  return (
    <ol className="flex flex-col gap-2.5">
      {lines.map((l, i) => (
        <li key={i} className={`${l.part && i ? "pt-3" : ""} ${reached !== undefined && i >= reached ? "text-ink-soft" : ""}`}>
          {(l.own && own) || l[lang]}
        </li>
      ))}
    </ol>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const PLAY = "M8.5 5.2v13.6L19 12z";
const PAUSE = "M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z";
const BACK = "M12 6.5v11L4 12zM20.5 6.5v11l-8-5.5z";
const FORWARD = "M12 6.5v11l8-5.5zM3.5 6.5v11l8-5.5z";

// Same as GAP_SECONDS in scripts/make-audio.mjs.
const GAP = 0.32;
// How long to wait for the user's line before starting.
const PATIENCE_MS = 4500;

export function EpisodePlayer({
  episode,
  lang,
  audioUrl,
  cues,
}: {
  episode: Episode;
  lang: Lang;
  audioUrl: string | null;
  cues?: number[];
}) {
  const { id, lines } = episode;
  const t = useT();
  const [audioFailed, setAudioFailed] = useState(false);
  const textMode = !audioUrl || !cues || audioFailed;
  const [playing, setPlaying] = useState(textMode);
  const [shown, setShown] = useState(1);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const tape = useRef<HTMLAudioElement>(null);
  const insert = useRef<HTMLAudioElement>(null);
  const inInsert = useRef(false);
  const shownAt = useRef(0);

  // The user's own line
  const own = useLiveLine(id, lang);
  const at = lines.findIndex((l) => l.own);
  const from = cues?.[at] ?? 0;
  const to = cues?.[at + 1] ?? 0;
  const [patient, setPatient] = useState(true);
  const waiting = !textMode && at === 0 && own === undefined && patient;
  useEffect(() => {
    const timer = setTimeout(() => setPatient(false), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);

  /** Plays the user's line instead of the general one. False when there is none. */
  const playInsert = useCallback(() => {
    const el = insert.current;
    if (!el || !own?.url) return false;
    inInsert.current = true;
    tape.current?.pause();
    el.currentTime = 0;
    el.play().catch(() => {
      inInsert.current = false;
      setPlaying(false);
    });
    return true;
  }, [own]);

  const play = useCallback(() => {
    if (inInsert.current) insert.current?.play().catch(() => {});
    else if (at !== 0 || (tape.current?.currentTime ?? 0) > 0.05 || !playInsert()) tape.current?.play().catch(() => {});
  }, [at, playInsert]);

  function leaveInsert(time: number) {
    inInsert.current = false;
    insert.current?.pause();
    if (tape.current) tape.current.currentTime = time;
    setTime(time);
  }

  // A hidden page stays mounted, so stop the sound when leaving.
  const started = useRef(false);
  useEffect(() => {
    if (waiting || started.current) return;
    started.current = true;
    play();
  }, [waiting, play]);
  useLayoutEffect(() => {
    const [a, b] = [tape.current, insert.current];
    return () => {
      a?.pause();
      b?.pause();
      started.current = false;
    };
  }, []);

  function onTape(now: number) {
    // The pause between lines is longer than the gap between these events.
    if (at > 0 && !inInsert.current && now >= from - GAP && now < from + 0.3 && playInsert()) return;
    if (!inInsert.current) setTime(now);
  }

  // Text mode
  const words = (l: EpisodeLine) => (l.own && own?.text.display) || l[lang];
  const readingMs = Math.max(1200, (words(lines[shown - 1]).length / CHARS_PER_SECOND) * 1000);
  const finish = useCallback(() => glide(() => markHeard(id)), [id]);
  useEffect(() => {
    if (!textMode || !playing) return;
    shownAt.current = performance.now();
    const timer = setTimeout(() => (shown < lines.length ? setShown(shown + 1) : finish()), readingMs);
    return () => clearTimeout(timer);
  }, [textMode, playing, shown, lines, readingMs, finish]);

  // Where we are
  const line = textMode ? shown - 1 : Math.max(0, cues.filter((c) => c <= time + 0.05).length - 1);
  const asking = line >= lines.length; // the question that ends the episode
  const starts = lines.flatMap((l, i) => (l.part ? [i] : []));
  const partAt = Math.max(0, starts.filter((s) => s <= line).length - 1);
  const fill = textMode ? (shown / lines.length) * 100 : duration ? (time / duration) * 100 : 0;
  const begun = playing || fill > 0;
  const speakingOwn = lines[line]?.own && own?.url;
  const caption = asking ? (episode.fork?.question[lang] ?? "") : speakingOwn ? own.text.display : textMode ? words(lines[line]) : lines[line][lang];

  const through = useCallback(() => {
    if (textMode) return (performance.now() - shownAt.current) / readingMs;
    const clip = insert.current;
    if (inInsert.current && clip?.duration) return clip.currentTime / clip.duration;
    const now = tape.current?.currentTime ?? 0;
    const end = (cues[line + 1] ?? duration - 0.5) - GAP;
    return (now - cues[line]) / Math.max(0.5, end - cues[line]);
  }, [textMode, readingMs, cues, line, duration]);

  // Controls
  function toggle() {
    if (textMode) return setPlaying(!playing);
    if (!playing) return play();
    (inInsert.current ? insert : tape).current?.pause();
  }
  function jump(index: number) {
    if (textMode) return setShown(index + 1);
    leaveInsert(cues[index]);
    play();
  }
  /** Back goes to the start of this part first. */
  function skip(by: 1 | -1) {
    const here = starts[partAt] ?? 0;
    const deep = textMode ? line > here : time - cues[here] > 2;
    const index = by === 1 ? starts[partAt + 1] : deep ? here : (starts[partAt - 1] ?? 0);
    if (index !== undefined) jump(index);
  }

  const KEY =
    "flex size-12 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-white/8 hover:text-ink disabled:pointer-events-none disabled:opacity-35";
  return (
    <Screen
      shot="player"
      lit={!begun}
      live={
        <Deck
          lit={!begun}
          playing={playing || waiting}
          progress={begun ? fill / 100 : null}
          episode={episode.number}
          title={episode.title[lang]}
          story={getStoryMeta().title[lang]}
          parts={starts.map((s) => lines[s].part![lang])}
          onSwitch={toggle}
        />
      }
      caption={begun ? <Caption key={caption} text={caption} at={through} running={playing} /> : null}
    >
      <div>
        <h1 className="title">{episode.title[lang]}</h1>
        <p className="text-ink-soft">
          {getStoryMeta().title[lang]}, episode {episode.number} {t("/", "of")} {EPISODE_COUNT}
        </p>
      </div>

      <div>
        {/* the line: drag to move, with a notch where each part starts */}
        <div className="relative">
          <input
            type="range"
            className="tape-bar block w-full text-accent"
            aria-label={t("Episode mein jagah", "Position in the episode")}
            disabled={textMode}
            min={0}
            max={duration || 1}
            step={0.1}
            value={textMode ? fill / 100 : time}
            style={{ "--fill": `${fill}%` } as CSSProperties}
            onChange={(e) => leaveInsert(Number(e.target.value))}
          />
          {(textMode ? [] : starts.slice(1)).map((s) =>
            duration ? (
              <span
                key={s}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 h-2 w-px -translate-y-1/2 bg-ink/50"
                style={{ left: `${(cues![s] / duration) * 100}%` }}
              />
            ) : null,
          )}
        </div>
        <p className="flex justify-between text-sm text-ink-soft tabular-nums">
          <span>{textMode ? shown : mmss(time)}</span>
          <span>{textMode ? lines.length : duration ? mmss(duration) : ""}</span>
        </p>
        <div className="flex items-center justify-center gap-5">
          <button type="button" className={KEY} aria-label={t("Pichla hissa", "Back one part")} onClick={() => skip(-1)}>
            <Icon d={BACK} />
          </button>
          <button
            type="button"
            className="flex size-16 cursor-pointer items-center justify-center rounded-full bg-ink text-night transition-[background-color,transform] duration-200 hover:bg-accent active:scale-95"
            aria-label={playing ? t("Roko", "Pause") : t("Chalao", "Play")}
            onClick={toggle}
          >
            <Icon d={playing ? PAUSE : PLAY} />
          </button>
          <button
            type="button"
            className={KEY}
            aria-label={t("Agla hissa", "Forward one part")}
            disabled={partAt >= starts.length - 1}
            onClick={() => skip(1)}
          >
            <Icon d={FORWARD} />
          </button>
        </div>
        <p role="status" className="min-h-6 text-center text-sm text-ink-soft">
          {waiting ? t("Sui rakh rahe hain", "Lowering the needle") : ""}
        </p>
        {textMode ? (
          <button type="button" className={LINK} onClick={finish}>
            {t("Seedha end par", "Skip to the end")}
          </button>
        ) : (
          <>
            <audio
              ref={tape}
              preload="auto"
              src={audioUrl}
              onPlay={() => setPlaying(true)}
              onPause={() => inInsert.current || setPlaying(false)}
              onTimeUpdate={(e) => onTape(e.currentTarget.currentTime)}
              onDurationChange={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
              onEnded={finish}
              onError={() => {
                setAudioFailed(true);
                setPlaying(true);
              }}
            />
            <audio
              ref={insert}
              preload="auto"
              src={own?.url ?? undefined}
              onPlay={() => setPlaying(true)}
              onPause={(e) => e.currentTarget.ended || !inInsert.current || setPlaying(false)}
              onTimeUpdate={(e) => {
                const { currentTime, duration: length } = e.currentTarget;
                if (inInsert.current && length) setTime(from + 0.06 + (currentTime / length) * (to - from - 0.2));
              }}
              onEnded={() => {
                leaveInsert(to - 0.1);
                tape.current?.play().catch(() => {});
              }}
            />
          </>
        )}
      </div>

      <ol>
        {starts.map((s, i) => (
          <li key={s} className="border-t border-white/8">
            <button
              type="button"
              aria-current={i === partAt ? "true" : undefined}
              onClick={() => jump(s)}
              className={`flex min-h-11 w-full cursor-pointer items-center gap-3 text-left transition-colors hover:text-accent ${i === partAt ? "" : "text-ink-soft"}`}
            >
              <span className="w-3 tabular-nums">{i + 1}</span>
              <span className="font-medium">{lines[s].part![lang]}</span>
              <span className="ml-auto tabular-nums">{textMode ? "" : mmss(cues[s])}</span>
            </button>
          </li>
        ))}
      </ol>

      <details className="border-t border-white/8">
        <summary className={`${LINK} cursor-pointer`}>{t("Saath mein padho", "Read along")}</summary>
        <Lines lines={lines} lang={lang} own={own?.text.display} reached={line + 1} />
      </details>
    </Screen>
  );
}

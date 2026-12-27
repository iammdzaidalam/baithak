"use client";
// Numbers from saved sittings. No streaks, no praise.
import { SitLinks } from "@/components/sitting/SitLinks";
import { StartOver } from "@/components/home/StartOver";
import { ButtonLink } from "@/components/ui/Button";
import { Screen } from "@/components/ui/Screen";
import { mmss, useHydrated } from "@/lib/clock";
import { countedAttempts, episodeIdFor, storyStatus, useAppState, useT } from "@/lib/store";
import { getEpisode } from "@/lib/story";
import type { Sitting } from "@/lib/types";

const DAY = 86_400_000;
const DAYS = 14;
const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);

export function ProgressScreen() {
  const hydrated = useHydrated();
  const state = useAppState();
  const t = useT();
  if (!hydrated) return <Screen shot="home" lit />;

  const { lang, progress } = state;
  const sittings: Sitting[] = [...state.sittings, ...(state.current ? [state.current] : [])].filter(
    (s) => countedAttempts(s) > 0,
  );
  const perDay = new Map<number, number>();
  for (const s of sittings) for (const a of s.attempts) if (a.counted) perDay.set(midnight(a.at), (perDay.get(midnight(a.at)) ?? 0) + 1);
  // The k-th choice was paid for by the k-th cleared sitting.
  const cleared = sittings.filter((s) => s.cleared);
  const total = [...perDay.values()].reduce((a, b) => a + b, 0);
  const date = (at: number) => new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  if (total === 0)
    return (
      <Screen shot="home" lit step="empty">
        <h1 className="title">{t("Abhi page khaali hai.", "The page is still empty.")}</h1>
        <p className="text-ink-soft">
          {t("Pehli koshish ke baad yahan sab dikhega: kab baithe, kya kiya, kahani kahan mudi.", "After your first attempt it all shows here: when you sat, what you did, where the story turned.")}
        </p>
        {progress.heard.length ? <SitLinks /> : <ButtonLink href="/">{t("Shuru karo", "Start")}</ButtonLink>}
      </Screen>
    );

  const today = midnight(sittings.at(-1)!.attempts.at(-1)!.at);
  const days = Array.from({ length: DAYS }, (_, i) => midnight(today - (DAYS - 1 - i) * DAY + DAY / 2));
  const most = Math.max(...days.map((d) => perDay.get(d) ?? 0), 1);
  const facts = [
    [total, total === 1 ? t("koshish", "attempt") : t("koshishein", "attempts")],
    [cleared.length, t("baithak poori", "sittings done")],
    [perDay.size, t("din", perDay.size === 1 ? "day" : "days")],
  ];

  return (
    <Screen shot="home" lit={storyStatus(state).kind === "fork_locked"} step="page">
      <h1 className="title">{state.work?.display ?? "Progress"}</h1>
      <dl className="flex gap-8">
        {facts.map(([n, name]) => (
          <div key={name} className="flex flex-col-reverse">
            <dt className="text-ink-soft">{name}</dt>
            <dd className="text-3xl font-semibold tracking-tight tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>

      <div>
        <ol className="flex h-16 items-end gap-1.5" aria-label={t("Roz ki koshishein", "Attempts per day")}>
          {days.map((d) => {
            const n = perDay.get(d) ?? 0;
            return (
              <li key={d} className="flex h-full flex-1 items-end" title={`${date(d)}: ${n}`}>
                <span className="sr-only">{`${date(d)}: ${n}`}</span>
                <span
                  aria-hidden="true"
                  className={`w-full rounded-sm ${n ? "bg-accent" : "bg-white/10"}`}
                  style={{ height: n ? `${Math.max(14, (n / most) * 100)}%` : 3 }}
                />
              </li>
            );
          })}
        </ol>
        <p className="flex justify-between pt-1.5 text-sm text-ink-soft">
          <span>{date(days[0])}</span>
          <span>{date(today)}</span>
        </p>
      </div>

      {progress.path.length ? (
        <div>
          <h2 className="pb-1 font-semibold">{t("Kahani kahan mudi", "Where the story turned")}</h2>
          <ol>
            {progress.path.map((side, i) => {
              const fork = getEpisode(episodeIdFor(i + 1, progress.path))?.fork;
              const by = cleared[i];
              return fork ? (
                <li key={i} className="flex items-baseline justify-between gap-4 border-t border-white/8 py-2.5">
                  <span className="font-medium">{fork[side][lang]}</span>
                  <span className="shrink-0 text-ink-soft">
                    {by ? `${countedAttempts(by)} ${countedAttempts(by) === 1 ? t("koshish", "attempt") : t("koshishein", "attempts")}` : ""}
                  </span>
                </li>
              ) : null;
            })}
          </ol>
        </div>
      ) : null}

      <div>
        <h2 className="pb-1 font-semibold">{t("Baithkein", "Sittings")}</h2>
        <ol>
          {[...sittings].reverse().map((s) => {
            const last = s.checks.at(-1);
            return (
              <li key={s.id} className="border-t border-white/8">
                <details>
                  <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 py-2.5 transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
                    <span className="truncate font-medium">{s.task}</span>
                    <span className="shrink-0 text-ink-soft tabular-nums">
                      {countedAttempts(s)}, {date(s.startedAt)}
                    </span>
                  </summary>
                  <ol className="flex flex-col gap-1.5 pb-3 text-ink-soft">
                    {s.attempts
                      .filter((a) => a.counted)
                      .map((a) => (
                        <li key={a.at} className="flex gap-3">
                          <span className="tabular-nums">{mmss((a.at - s.startedAt) / 1000)}</span>
                          <span>{a.transcript}</span>
                        </li>
                      ))}
                    {last?.answer ? (
                      <li className="pt-1.5">
                        <span className="text-ink">{last.question.display}</span> {last.answer}
                      </li>
                    ) : null}
                  </ol>
                </details>
              </li>
            );
          })}
        </ol>
      </div>
      <StartOver />
    </Screen>
  );
}

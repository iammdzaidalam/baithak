"use client";
import { useState } from "react";
import type { ReactNode } from "react";
import { Button, LINK } from "@/components/ui/Button";
import { mmss } from "@/lib/clock";
import { BREAK_SECONDS } from "@/lib/config";
import { DEMO_TASK } from "@/lib/demoTask";
import { useAppState, useT } from "@/lib/store";
import type { SpokenText } from "@/lib/types";

/** Asks twice, so a stray tap does not end the sitting. */
export function EndControl({ onEnd }: { onEnd: () => void }) {
  const [asking, setAsking] = useState(false);
  const t = useT();
  if (!asking)
    return (
      <button type="button" className={LINK} onClick={() => setAsking(true)}>
        {t("Uth jao", "End")}
      </button>
    );
  return (
    <span className="flex items-center gap-4">
      <button type="button" className={`${LINK} text-ink!`} onClick={onEnd}>
        {t("Haan, bas", "End now")}
      </button>
      <button type="button" className={LINK} onClick={() => setAsking(false)}>
        {t("Baitho", "Stay")}
      </button>
    </span>
  );
}

export function Tally({
  count,
  target,
  elapsed,
  minutes,
}: {
  count: number;
  target: number;
  elapsed: number | null;
  minutes: number;
}) {
  const t = useT();
  return (
    <div>
      <div className="flex gap-1.5" aria-hidden="true">
        {Array.from({ length: Math.max(target, count) }, (_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${i < count ? "bg-accent" : "bg-white/12"}`} />
        ))}
      </div>
      <p className="flex justify-between pt-2 text-sm text-ink-soft tabular-nums">
        <span>
          {count}/{target} {t("koshishein", "attempts")}
        </span>
        <span>
          {elapsed === null ? "" : mmss(elapsed)} / {minutes}:00
        </span>
      </p>
    </div>
  );
}

export function Prompt({
  text,
  waiting,
  voice,
  onHear,
}: {
  text: string;
  /** Shown while the text is being written. */
  waiting?: string | null;
  voice: "idle" | "loading" | "none";
  onHear: () => void;
}) {
  const t = useT();
  if (waiting) return <p className="title animate-pulse text-ink-soft">{waiting}</p>;
  return (
    <div key={text} className="arrive">
      <h1 className="title">{text}</h1>
      <button type="button" className={LINK} onClick={onHear} disabled={voice === "loading"}>
        {voice === "loading"
          ? t("Awaaz aa rahi hai", "Getting the voice")
          : voice === "none"
            ? t("Awaaz abhi nahi hai", "No voice right now")
            : t("Phir se suno", "Hear it")}
      </button>
    </div>
  );
}

export function DemoPuzzle() {
  const { lang } = useAppState();
  return (
    <div>
      <p className="pb-2 font-medium">{DEMO_TASK.task[lang]}</p>
      <ol className="text-ink-soft">
        {DEMO_TASK.clues.map((clue, i) => (
          <li key={i} className="flex gap-3 border-t border-white/8 py-2">
            <span className="w-3 tabular-nums">{i + 1}</span>
            {clue[lang]}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function QuitPanel({
  smaller,
  smallerLoading,
  count,
  fromVoice,
  onSmaller,
  onBreak,
  onLeave,
  onBack,
  onCountIt,
}: {
  smaller: SpokenText | null;
  smallerLoading: boolean;
  count: number;
  /** They said it, rather than tapping. */
  fromVoice: boolean;
  onSmaller: () => void;
  onBreak: () => void;
  onLeave: () => void;
  onBack: () => void;
  onCountIt: () => void;
}) {
  const t = useT();
  const minutes = Math.round(BREAK_SECONDS / 60);
  return (
    <div role="status" className="flex flex-col gap-3">
      <h1 className="title">{t("Theek hai. Teen raaste hain.", "Fine. There are three ways to go.")}</h1>
      {smaller || smallerLoading ? (
        <div className="flex flex-col gap-3 pb-2">
          <p className="text-ink-soft">
            {t("Isse chhota:", "Something smaller:")}{" "}
            <span className="text-ink">{smaller?.display ?? t("dhoondh rahe hain", "looking for it")}</span>
          </p>
          <Button onClick={onSmaller} disabled={!smaller}>
            {t("Bas itna karte hain", "Do just this")}
          </Button>
        </div>
      ) : null}
      <Button variant="quiet" onClick={onBreak}>
        {t(`${minutes} minute ka break`, `${minutes} minute break`)}
      </Button>
      <Button variant="quiet" onClick={onLeave}>
        {count ? t(count === 1 ? "Uth jao, 1 koshish save hai" : `Uth jao, ${count} koshishein save hain`, `Leave, ${count} saved`) : t("Uth jao", "Leave")}
      </Button>
      <div className="flex flex-wrap justify-between gap-x-4">
        <button type="button" className={LINK} onClick={onBack}>
          {t("Wapas kaam par", "Back to the step")}
        </button>
        {fromVoice ? (
          <button type="button" className={LINK} onClick={onCountIt}>
            {t("Wo koshish thi, gino", "That was an attempt")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function BreakPanel({ remaining, onBack }: { remaining: number; onBack: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-6xl font-semibold tracking-tight tabular-nums" aria-label={`${remaining} seconds`}>
        {mmss(remaining)}
      </p>
      <p className="text-ink-soft">{t("Break. Kaam wahin rakha hai.", "Break. The step stays where it is.")}</p>
      <Button variant="quiet" onClick={onBack}>
        {t("Abhi wapas", "Back now")}
      </Button>
    </div>
  );
}

export function ClearedPanel({
  question,
  recap,
  onStory,
  onKeepGoing,
}: {
  question: string | null;
  recap: ReactNode;
  onStory: () => void;
  onKeepGoing: () => void;
}) {
  const t = useT();
  return (
    <div role="status" className="arrive flex flex-col gap-4">
      <p className="text-ink-soft">{recap}</p>
      <h1 className="title">{question ?? t("Agli choice tumhari.", "The next choice is yours.")}</h1>
      <Button onClick={onStory}>{t("Jawaab do", "Answer it")}</Button>
      <button type="button" className={`${LINK} self-center`} onClick={onKeepGoing}>
        {t("Abhi aur baithna hai", "Keep working")}
      </button>
    </div>
  );
}

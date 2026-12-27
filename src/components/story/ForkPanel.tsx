"use client";
// The choice at the end of an episode: locked until the work is done, then answered by voice.
import { useState } from "react";
import { HoldToTalk, type TalkResult } from "@/components/HoldToTalk";
import { SitLinks } from "@/components/sitting/SitLinks";
import { Button, LINK } from "@/components/ui/Button";
import { sendTurn } from "@/lib/api";
import { answerFork, glide, useAppState, useT } from "@/lib/store";
import type { Fork, ForkSide } from "@/lib/types";

type Phase =
  | { kind: "ask" }
  | { kind: "busy" }
  | { kind: "matched"; side: ForkSide; heard: string }
  /** Unsure: show the two buttons. */
  | { kind: "pick"; note: string };

const SIDES = ["A", "B"] as const;

export function ForkPanel({ fork, unlocked }: { fork: Fork; unlocked: boolean }) {
  const [phase, setPhase] = useState<Phase>({ kind: "ask" });
  const { lang } = useAppState();
  const t = useT();
  const choose = (side: ForkSide) => glide(() => answerFork(side));

  async function onResult(r: TalkResult) {
    setPhase({ kind: "busy" });
    // People answer in either language.
    const option = (side: ForkSide) => `"${fork[side].english}" or "${fork[side].hinglish}". ${fork[side].means}`;
    const context = { question: `${fork.question.english} / ${fork.question.hinglish}`, A: option("A"), B: option("B") };
    const res = await sendTurn({ phase: "choice", audio: r.audio, text: r.text, context });
    const unsure = t("Samajh nahi aaya kaunsa. Chun lo.", "Could not tell which one. Pick it.");
    if (!res.ok) setPhase({ kind: "pick", note: res.message });
    else if (res.choice) setPhase({ kind: "matched", side: res.choice, heard: res.transcript });
    else setPhase({ kind: "pick", note: res.transcript ? `"${res.transcript}" ${unsure}` : unsure });
  }

  return (
    <>
      <h1 className="title">{fork.question[lang]}</h1>

      {phase.kind === "matched" ? (
        <div aria-live="polite" className="flex flex-col gap-4">
          <p className="text-ink-soft">&ldquo;{phase.heard}&rdquo;</p>
          <p className="text-xl font-semibold text-accent">{fork[phase.side][lang]}.</p>
          <Button onClick={() => choose(phase.side)}>{t("Haan, aage chalo", "Yes, go on")}</Button>
          <button type="button" className={`${LINK} self-center`} onClick={() => setPhase({ kind: "pick", note: t("Chun lo.", "Pick one.") })}>
            {t("Nahi, ye nahi", "No, not that")}
          </button>
        </div>
      ) : unlocked && phase.kind === "pick" ? (
        <div aria-live="polite" className="flex flex-col gap-2">
          <p className="pb-1 text-ink-soft">{phase.note}</p>
          {SIDES.map((side) => (
            <Button key={side} variant="quiet" onClick={() => choose(side)}>
              {fork[side][lang]}
            </Button>
          ))}
          <button type="button" className={`${LINK} self-center`} onClick={() => setPhase({ kind: "ask" })}>
            {t("Phir se bolo", "Say it again")}
          </button>
        </div>
      ) : (
        <>
          <ul>
            {SIDES.map((side) => (
              <li key={side} className={`flex min-h-12 items-center justify-between gap-4 border-t border-white/8 ${unlocked ? "font-medium" : "text-ink-soft"}`}>
                {fork[side][lang]}
                {unlocked ? null : (
                  <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" role="img" aria-label={t("Band hai", "Locked")}>
                    <rect x="5" y="11" width="14" height="9" rx="2" />
                    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                  </svg>
                )}
              </li>
            ))}
          </ul>
          {unlocked ? (
            <HoldToTalk onResult={onResult} busy={phase.kind === "busy"} prompt={t("Daba ke bolo, kya karoge", "Hold and say what you do")} />
          ) : (
            <SitLinks />
          )}
        </>
      )}
    </>
  );
}

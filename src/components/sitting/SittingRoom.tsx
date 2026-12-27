"use client";
// A sitting: say the task, get a small step, speak your attempts, answer one question.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HoldToTalk, type TalkResult } from "@/components/HoldToTalk";
import { Notebook } from "@/components/room/Notebook";
import { Button, LINK } from "@/components/ui/Button";
import { Screen } from "@/components/ui/Screen";
import { useSpeech } from "@/hooks/useSpeech";
import { fetchStep, sendTurn, write } from "@/lib/api";
import { useHydrated, useNowSeconds } from "@/lib/clock";
import { ATTEMPT_TARGET, BREAK_SECONDS, MIN_ATTEMPT_GAP_MS, SITTING_MINUTES } from "@/lib/config";
import { DEMO_TASK, demoStepInfo } from "@/lib/demoTask";
import { say } from "@/lib/lang";
import {
  addStep,
  answerCheck,
  askCheck,
  countedAttempts,
  endSitting,
  getState,
  lastCount,
  recordClip,
  recordQuitTap,
  saidIn,
  setTask,
  startSitting,
  storyStatus,
  useAppState,
  useT,
  type ClipOutcome,
} from "@/lib/store";
import { getEpisode } from "@/lib/story";
import type { ClipLabel, SittingMode, SpokenText } from "@/lib/types";
import { BreakPanel, ClearedPanel, DemoPuzzle, EndControl, Prompt, QuitPanel, Tally } from "./panels";

/** Not saved: fetched again after a reload. */
interface StepExtras {
  forStep: string;
  speech: string;
  smaller: SpokenText | null;
}

function parseMode(value: string | null): SittingMode {
  return value === "demo" || value === "full" ? value : "short";
}

export function Frame({ live, step, children }: { live?: ReactNode; step?: string; children?: ReactNode }) {
  return (
    <Screen shot="desk" lit dock={false} live={live} step={step}>
      {children}
    </Screen>
  );
}

export function SittingRoom() {
  const urlMode = parseMode(useSearchParams().get("mode"));
  const router = useRouter();
  const hydrated = useHydrated();
  const state = useAppState();
  const nowSec = useNowSeconds();
  const t = useT();
  const { lang } = state;

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [stepStatus, setStepStatus] = useState<"idle" | "loading" | "error">("idle");
  const [savedExtras, setSavedExtras] = useState<StepExtras | null>(null);
  const [quit, setQuit] = useState<{ fromVoice: boolean; transcript: string } | null>(null);
  const [smallerLoading, setSmallerLoading] = useState(false);
  const [breakEndsAt, setBreakEndsAt] = useState<number | null>(null);
  const [keptGoing, setKeptGoing] = useState(false);
  const [retask, setRetask] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [voice, setVoice] = useState<"idle" | "loading" | "none">("idle");

  const { play: playSpeech, stop: stopSpeech } = useSpeech();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Next keeps this page mounted while hidden, so reset it on leaving.
  useLayoutEffect(
    () => () => {
      setLeaving(false);
      setKeptGoing(false);
      setQuit(null);
      setNotice(null);
      setBreakEndsAt(null);
      setRetask(false);
      setBusy(false);
    },
    [],
  );

  // The demo starts by itself with its built-in puzzle.
  useEffect(() => {
    if (urlMode !== "demo") return;
    const { current: open, lang } = getState();
    if (open?.mode === "demo" && !open.cleared) return;
    if (open) endSitting();
    const first = say(DEMO_TASK.steps[0].step, lang);
    startSitting("demo");
    setTask(DEMO_TASK.task[lang]);
    addStep(first.display);
    void playSpeech(first.speech);
  }, [urlMode, playSpeech]);

  // What is on screen
  const sitting = hydrated ? state.current : null;
  const mode = sitting?.mode ?? urlMode;
  const demo = mode === "demo";
  const task = sitting?.task ?? "";
  const steps = sitting?.steps ?? [];
  const step = steps[steps.length - 1] ?? "";
  const count = countedAttempts(sitting);
  const target = sitting?.target ?? ATTEMPT_TARGET[mode];

  const demoInfo = demo && step ? demoStepInfo(step, lang) : null;
  const extras = demo ? demoInfo : savedExtras?.forStep === step ? savedExtras : null;
  const speech = extras?.speech ?? step;
  const smaller = extras?.smaller ?? null;

  const checking = sitting !== null && !sitting.cleared && count >= target;
  const lastCheck = sitting?.checks.at(-1);
  const check = checking && lastCheck?.passed === undefined ? lastCheck : undefined;
  const wantsCheck = checking && !check;

  const elapsed = sitting && nowSec > 0 ? Math.max(0, nowSec - Math.floor(sitting.startedAt / 1000)) : null;
  const lastCounted = sitting?.attempts.findLast((a) => a.counted);
  const waitSeconds =
    !demo && lastCounted && nowSec > 0
      ? Math.max(0, Math.ceil((lastCounted.at + MIN_ATTEMPT_GAP_MS) / 1000) - nowSec)
      : 0;
  const breakLeft = breakEndsAt !== null && nowSec > 0 ? Math.max(0, Math.ceil(breakEndsAt / 1000) - nowSec) : 0;
  const onBreak = breakEndsAt !== null && breakLeft > 0;

  // The check question
  const writing = useRef(false);
  useEffect(() => {
    const c = getState().current;
    if (!wantsCheck || !c || writing.current) return;
    writing.current = true;
    void write({ kind: "check", lang, task: c.task, said: saidIn(c), asked: c.checks.map((x) => x.question.display) }).then((res) => {
      writing.current = false;
      if (getState().current?.id !== c.id) return;
      if (!res.ok) {
        // No question, nothing to check: pass.
        askCheck({ display: "", speech: "" });
        answerCheck("", true);
        return;
      }
      askCheck(res.text);
      if (mounted.current) void playSpeech(res.text.speech);
    });
  }, [wantsCheck, lang, playSpeech]);

  async function onAnswer(r: TalkResult) {
    if (!check) return;
    setBusy(true);
    setNotice(null);
    const context = {
      task,
      question: check.question.display,
      said: saidIn(sitting!),
    };
    const res = await sendTurn({ phase: "check", audio: r.audio, text: r.text, context });
    if (!mounted.current || getState().current?.id !== sitting?.id) return;
    setBusy(false);
    if (!res.ok) return setNotice(res.message);
    if (!res.transcript.trim()) return setNotice(t("Kuch sunai nahi diya. Phir se bolo.", "Didn't catch that. Say it again."));
    const passed = res.passed ?? true;
    answerCheck(res.transcript, passed);
    if (!passed)
      setNotice(
        t(
          "Is jawaab mein kaam nahi dikha. Ek koshish aur, phir ek naya sawaal.",
          "The work doesn't show in that answer. One more attempt, then a new question.",
        ),
      );
  }

  // The task and its steps
  async function loadStep(forTask: string, previous: string[]) {
    setStepStatus("loading");
    const res = await fetchStep({ lang, task: forTask, previousSteps: previous });
    if (!mounted.current) return;
    if (!res.ok) {
      setStepStatus("error");
      setNotice(res.message);
      return;
    }
    addStep(res.step.display);
    setSavedExtras({ forStep: res.step.display, speech: res.step.speech, smaller: res.smaller });
    setStepStatus("idle");
    setVoice("idle");
    void playSpeech(res.step.speech);
  }

  async function onTask(r: TalkResult) {
    setBusy(true);
    setNotice(null);
    const res = await sendTurn({ phase: "task", audio: r.audio, text: r.text });
    if (!mounted.current) return; // the user left while it was thinking
    setBusy(false);
    if (!res.ok) return setNotice(res.message);
    const said = res.transcript.trim();
    if (!getState().current) startSitting(urlMode);
    setTask(said);
    setRetask(false);
    await loadStep(said, []);
  }

  function announce(out: ClipOutcome) {
    if (out.repeat) setNotice(t("Ye toh pehle bola tha. Kuch naya hua?", "You said that already. What's new?"));
    else if (out.waitMs !== undefined) {
      const s = Math.ceil(out.waitMs / 1000);
      setNotice(t(`Suna. Agli koshish ${s} second baad ginenge.`, `Heard. The next one counts in ${s} seconds.`));
    } else if (out.counted) setNotice(t(`Koshish ${out.count} likh li.`, `Attempt ${out.count} is on the page.`));
  }

  function nextStep() {
    if (!demo) return void loadStep(task, steps);
    const next = demoInfo?.next;
    if (!next) return;
    addStep(next.display);
    setVoice("idle");
    void playSpeech(next.speech);
  }

  async function onWork(r: TalkResult) {
    setBusy(true);
    setNotice(null);
    setBreakEndsAt(null);
    const res = await sendTurn({ phase: "work", audio: r.audio, text: r.text, context: { task, step } });
    if (!mounted.current || getState().current?.id !== sitting?.id) return; // left, or a different sitting by now
    setBusy(false);
    if (!res.ok) return setNotice(res.message);
    const transcript = res.transcript.trim();
    // Unsure counts as an attempt.
    const label: ClipLabel = res.label ?? (transcript ? "attempt" : "other");
    const out = recordClip(transcript, label);
    if (label === "quit") return openQuit(true, transcript);
    if (label === "other")
      return setNotice(t("Isme koshish nahi mili. Bolo, kya try kiya.", "No attempt in that. Say what you tried."));
    announce(out);
    if (out.counted && (label === "done" || demo) && out.count < target) nextStep();
  }

  // Wanting to stop
  async function findSmaller() {
    setSmallerLoading(true);
    const res = await fetchStep({ lang, task, previousSteps: steps });
    setSmallerLoading(false);
    if (res.ok) setSavedExtras({ forStep: step, speech, smaller: res.smaller });
  }

  function openQuit(fromVoice: boolean, transcript: string) {
    stopSpeech();
    setNotice(null);
    setQuit({ fromVoice, transcript });
    if (!smaller && !demo) void findSmaller();
  }

  function takeSmaller() {
    if (!smaller) return;
    addStep(smaller.display);
    if (!demo) setSavedExtras({ forStep: smaller.display, speech: smaller.speech, smaller: null });
    setQuit(null);
    setVoice("idle");
    void playSpeech(smaller.speech);
  }

  /** "That was an attempt", after a clip was heard as quitting. */
  function countIt() {
    if (!quit) return;
    const out = recordClip(quit.transcript, "attempt");
    setQuit(null);
    announce(out);
  }

  function leave(to: "/" | "/story") {
    stopSpeech();
    setLeaving(true);
    endSitting();
    router.push(to);
  }

  async function hear(text: string) {
    setVoice("loading");
    setVoice((await playSpeech(text)) ? "idle" : "none");
  }

  // Screens
  const page = sitting?.task ? (
    <Notebook task={task} attempts={sitting.attempts} startedAt={sitting.startedAt} target={target} />
  ) : null;
  const said = (
    <p role="status" aria-live="polite" className="min-h-6">
      {notice ?? (breakEndsAt !== null && !onBreak ? t("Break khatam. Kaam wahi hai.", "Break over. Same step.") : "")}
    </p>
  );

  if (!hydrated || leaving || (!sitting && urlMode === "demo")) return <Frame live={page} />;

  if (!sitting?.task || retask) {
    return (
      <Frame step="task">
        <h1 className="title">
          {state.work ? `${state.work.display}. ` : ""}
          {t("Abhi exactly kya karna hai?", "What exactly, right now?")}
        </h1>
        <p className="text-ink-soft">
          {t(
            `Ek line mein bolo. ${target} koshishein, lagbhag ${SITTING_MINUTES[mode]} minute. Galat koshish bhi ginti hai.`,
            `Say it in one line. ${target} attempts, about ${SITTING_MINUTES[mode]} minutes. Wrong ones count.`,
          )}
        </p>
        <HoldToTalk onResult={onTask} busy={busy || stepStatus === "loading"} prompt={t("Daba ke bolo", "Hold and say it")} />
        {said}
        <button
          type="button"
          className={`${LINK} self-start`}
          onClick={() => (retask ? setRetask(false) : leave("/"))}
        >
          {retask ? t("Purana hi theek hai", "Keep the old one") : t("Wapas", "Back")}
        </button>
      </Frame>
    );
  }

  const tally = <Tally count={count} target={target} elapsed={elapsed} minutes={SITTING_MINUTES[mode]} />;

  if (sitting.cleared && !keptGoing) {
    const pending = storyStatus(state);
    const waiting = pending.kind === "fork_locked" || pending.kind === "fork_unlocked";
    const last = lastCount(state, mode);
    return (
      <Frame live={page} step="cleared">
        <ClearedPanel
          question={waiting ? (getEpisode(pending.episodeId)?.fork?.question[lang] ?? null) : null}
          recap={
            <>
              {t(`${count} koshishein`, `${count} attempts`)}
              {sitting.quitThoughts ? t(`, ${sitting.quitThoughts} baar chhodne ka man`, `, ${sitting.quitThoughts} times you wanted to stop`) : ""}
              {last === null ? "." : t(`. Pichli baar ${last}.`, `. Last time ${last}.`)}
            </>
          }
          onStory={() => leave("/story")}
          onKeepGoing={() => setKeptGoing(true)}
        />
      </Frame>
    );
  }

  if (checking)
    return (
      <Frame live={page} step="check">
        {tally}
        <p className="text-ink-soft">
          {t("Kahani khulne se pehle ek sawaal. Galat jawaab chalega.", "One question before the story opens. A wrong answer is fine.")}
        </p>
        <Prompt
          text={check?.question.display ?? ""}
          waiting={check ? null : t("Tumhari koshishein padh rahe hain", "Reading your attempts")}
          voice={voice}
          onHear={() => void hear(check?.question.speech ?? "")}
        />
        {check ? <HoldToTalk key="check" onResult={onAnswer} busy={busy} prompt={t("Daba ke jawaab do", "Hold and answer")} /> : null}
        {said}
      </Frame>
    );

  if (onBreak || quit)
    return (
      <Frame live={page} step={onBreak ? "break" : "quit"}>
        {tally}
        {onBreak ? (
          <BreakPanel remaining={breakLeft} onBack={() => setBreakEndsAt(null)} />
        ) : (
          <QuitPanel
            smaller={smaller}
            smallerLoading={smallerLoading}
            count={count}
            fromVoice={quit!.fromVoice}
            onSmaller={takeSmaller}
            onBreak={() => {
              setBreakEndsAt(Date.now() + BREAK_SECONDS * 1000);
              setQuit(null);
            }}
            onLeave={() => leave("/")}
            onBack={() => setQuit(null)}
            onCountIt={countIt}
          />
        )}
      </Frame>
    );

  return (
    <Frame live={page} step="work">
      {tally}
      <Prompt
        text={step}
        waiting={
          stepStatus === "loading"
            ? t("Ek chhota kadam dhoondh rahe hain", "Finding one small step")
            : step
              ? null
              : task
        }
        voice={voice}
        onHear={() => void hear(speech)}
      />
      {stepStatus === "error" || (!step && stepStatus !== "loading") ? (
        <Button variant="quiet" onClick={() => void loadStep(task, steps)}>
          {t("Chhota kadam do", "Get a small step")}
        </Button>
      ) : null}
      {demo ? <DemoPuzzle /> : null}
      <div onPointerDownCapture={stopSpeech} onKeyDownCapture={stopSpeech}>
        <HoldToTalk key="work" onResult={onWork} busy={busy} prompt={t("Daba ke bolo, kya try kiya", "Hold and say what you tried")} />
      </div>
      {notice || waitSeconds === 0 ? (
        said
      ) : (
        <p className="min-h-6 text-ink-soft tabular-nums">
          {t(`Kaam karo. ${waitSeconds} second baad agli koshish ginenge.`, `Keep at it. The next attempt counts in ${waitSeconds} s.`)}
        </p>
      )}
      {sitting.cleared ? <Button onClick={() => leave("/story")}>{t("Kahani par chalo", "To the story")}</Button> : null}
      <div className="flex flex-wrap justify-between gap-x-4 border-t border-white/8 pt-1">
        <button
          type="button"
          className={LINK}
          disabled={busy}
          onClick={() => {
            recordQuitTap();
            openQuit(false, "");
          }}
        >
          {t("Chhodne ka man hai", "I want to stop")}
        </button>
        {!demo && sitting.attempts.length === 0 ? (
          <button type="button" className={LINK} onClick={() => setRetask(true)}>
            {t("Kaam badlo", "Change the task")}
          </button>
        ) : (
          <EndControl onEnd={() => leave("/")} />
        )}
      </div>
    </Frame>
  );
}

"use client";
// Hold, tap or press Space to record. Typing always works too.
import { useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { useRecorder, type RecorderProblem } from "@/hooks/useRecorder";
import { Button, LINK } from "@/components/ui/Button";
import { mmss } from "@/lib/clock";
import { MAX_CLIP_SECONDS } from "@/lib/config";
import { useT } from "@/lib/store";

export interface TalkResult {
  audio?: Blob;
  text?: string;
}

interface HoldToTalkProps {
  onResult: (r: TalkResult) => void;
  busy?: boolean;
  prompt: string;
}

// A shorter press is a tap: recording runs until the next tap.
const TAP_MS = 350;
const MAX_TEXT = 400;

const PROBLEM_LINE: Record<RecorderProblem, [string, string]> = {
  blocked: ["Mic band hai. Likh ke bhej do.", "The mic is blocked. Type it instead."],
  unsupported: ["Is browser mein recording nahi hoti. Likh ke bhej do.", "This browser cannot record. Type it instead."],
  no_mic: ["Mic nahi mila. Likh ke bhej do.", "No microphone found. Type it instead."],
  failed: ["Recording nahi hui. Likh ke bhej do.", "Recording did not work. Type it instead."],
};

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill="currentColor" />
      <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3M8 21.5h8" strokeLinecap="round" />
    </svg>
  );
}

export function HoldToTalk({
  onResult,
  busy = false,
  prompt,
}: HoldToTalkProps) {
  const t = useT();
  const [mode, setMode] = useState<"voice" | "text">("voice");
  const [problem, setProblem] = useState<RecorderProblem | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [text, setText] = useState("");

  const downAt = useRef(0);
  const swallowUp = useRef(false);
  const keyAt = useRef(0);

  const recorder = useRecorder({
    maxSeconds: MAX_CLIP_SECONDS,
    onClip: (audio) => {
      setHint(null);
      onResult({ audio });
    },
    onShort: () => setHint(t("Thoda aur dabaye rakho", "Hold a little longer")),
    onAborted: (waitedMs) => setHint(waitedMs > 1000 ? t("Mic taiyaar hai. Dabao aur bolo.", "The mic is ready. Hold and speak.") : t("Thoda aur dabaye rakho", "Hold a little longer")),
    onProblem: (p) => {
      setProblem(p);
      setHint(null);
      setMode("text");
    },
  });

  const recording = recorder.state === "recording";
  const active = recorder.state !== "idle";

  function begin() {
    setHint(null);
    setProblem(null);
    recorder.start();
  }

  function toggle() {
    if (active) recorder.stop();
    else begin();
  }

  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (busy || (e.pointerType === "mouse" && e.button !== 0)) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Holding works without capture too.
    }
    if (active) {
      // Second tap: stop.
      swallowUp.current = true;
      recorder.stop();
      return;
    }
    swallowUp.current = false;
    downAt.current = performance.now();
    begin();
  }

  function onPointerEnd() {
    if (swallowUp.current) {
      swallowUp.current = false;
      return;
    }
    if (downAt.current === 0) return;
    const held = performance.now() - downAt.current;
    downAt.current = 0;
    if (held >= TAP_MS) recorder.stop();
  }

  // The phone took the touch away: drop the clip.
  function onPointerCancel() {
    recorder.cancel();
    downAt.current = 0;
    swallowUp.current = false;
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat || busy) return;
    keyAt.current = performance.now();
    toggle();
  }

  function onKeyUp(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === " " || e.key === "Enter") e.preventDefault();
  }

  // Screen readers click without a pointer.
  function onClick(e: MouseEvent<HTMLButtonElement>) {
    if (e.detail !== 0 || busy) return;
    if (performance.now() - keyAt.current < 500) return;
    toggle();
  }

  function sendText(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setText("");
    onResult({ text: value });
  }

  function backToMic() {
    setProblem(null);
    setHint(null);
    setMode("voice");
  }

  if (mode === "text") {
    return (
      <div className="flex w-full flex-col gap-1">
        <p role="status" aria-live="polite" className="pb-1 text-ink-soft">
          {busy ? t("Ek second", "One second") : problem ? t(...PROBLEM_LINE[problem]) : prompt}
        </p>
        <form onSubmit={sendText} className="flex w-full items-center gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_TEXT}
            disabled={busy}
            enterKeyHint="send"
            autoComplete="off"
            aria-label={t("Yahan likho", "Type it here")}
            placeholder={t("Yahan likho", "Type it here")}
            className="h-12 min-w-0 flex-1 rounded-full border border-white/15 bg-black/40 px-5 text-base text-ink placeholder:text-ink-soft focus:border-ink/50 focus:outline-none disabled:opacity-60"
          />
          <Button type="submit" disabled={busy || text.trim() === ""}>
            {t("Bhejo", "Send")}
          </Button>
        </form>
        <button type="button" onClick={backToMic} disabled={busy} className={`${LINK} self-start`}>
          {problem ? t("Mic phir se try karo", "Try the mic again") : t("Bol ke batao", "Use the mic")}
        </button>
      </div>
    );
  }

  const status = busy
    ? t("Sun liya, ek second", "Heard you, one second")
    : recording
      ? t("Sun raha hoon. Chhodo toh ruk jaayega.", "Listening. Let go to stop.")
      : recorder.state === "starting"
        ? t("Mic khul raha hai", "Opening the mic")
        : (hint ?? prompt);

  const face = busy ? "bg-white/10 text-ink" : active ? "scale-95 bg-accent text-night" : "bg-ink text-night hover:bg-accent";

  return (
    <div className="flex w-full items-center gap-4">
      <div className="relative shrink-0">
        {recording && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 animate-ping rounded-full border border-accent" />
        )}
        <button
          type="button"
          aria-label={recording ? t("Recording. Rokne ke liye chhodo.", "Recording. Let go to stop.") : t("Daba ke bolo", "Hold to talk")}
          aria-pressed={active}
          aria-disabled={busy}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerCancel}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onClick={onClick}
          onContextMenu={(e) => e.preventDefault()}
          style={{ WebkitTouchCallout: "none" }}
          className={`relative flex size-20 touch-none items-center justify-center rounded-full transition-[transform,background-color] duration-200 select-none ${busy ? "cursor-progress" : "cursor-pointer"} ${face}`}
        >
          {busy ? (
            <span aria-hidden="true" className="flex gap-1.5">
              <span className="size-2 animate-pulse rounded-full bg-ink" />
              <span className="size-2 animate-pulse rounded-full bg-ink [animation-delay:200ms]" />
              <span className="size-2 animate-pulse rounded-full bg-ink [animation-delay:400ms]" />
            </span>
          ) : recording ? (
            <span aria-hidden="true" className="text-lg font-semibold tabular-nums">
              {mmss(recorder.elapsedMs / 1000)}
            </span>
          ) : (
            <MicIcon />
          )}
        </button>
      </div>
      <div className="flex min-w-0 flex-col items-start">
        <p role="status" aria-live="polite" className="text-base leading-snug font-medium">
          {status}
        </p>
        <button
          type="button"
          onClick={() => {
            recorder.cancel();
            setHint(null);
            setMode("text");
          }}
          disabled={busy}
          className={LINK}
        >
          {t("Ya likh do", "Or type it")}
        </button>
      </div>
    </div>
  );
}

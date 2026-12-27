"use client";
// Records one clip. The mic is open only while recording.
import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderState = "idle" | "starting" | "recording";

export type RecorderProblem = "unsupported" | "blocked" | "no_mic" | "failed";

interface RecorderOptions {
  maxSeconds: number;
  onClip: (clip: Blob) => void;
  onShort?: () => void;
  /** Released before the mic was ready, often because of the permission popup. */
  onAborted?: (waitedMs: number) => void;
  onProblem?: (problem: RecorderProblem) => void;
}

interface Recorder {
  state: RecorderState;
  elapsedMs: number;
  start: () => void;
  stop: () => void;
  cancel: () => void;
}

const MIN_CLIP_MS = 400;
const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

function canRecord(): boolean {
  return "MediaRecorder" in window && Boolean(navigator.mediaDevices);
}

function pickMimeType(): string {
  return MIME_CANDIDATES.find((m) => window.MediaRecorder.isTypeSupported(m)) ?? "";
}

function classify(err: unknown): RecorderProblem {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "blocked";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "no_mic";
  return "failed";
}

function release(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

export function useRecorder(options: RecorderOptions): Recorder {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);

  const opts = useRef(options);
  useEffect(() => {
    opts.current = options;
  });

  const stateRef = useRef<RecorderState>("idle");
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Bumped by cancel(), so an older start() gives up.
  const tokenRef = useRef(0);
  const stopWantedRef = useRef(false);
  const startedAtRef = useRef(0);
  const stoppedAtRef = useRef(0);

  const setBoth = useCallback((next: RecorderState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const clearTick = useCallback(() => {
    if (tickRef.current !== null) clearInterval(tickRef.current);
    tickRef.current = null;
  }, []);

  const stop = useCallback(() => {
    if (stateRef.current === "starting") {
      stopWantedRef.current = true;
      return;
    }
    const rec = recRef.current;
    if (stateRef.current !== "recording" || !rec || rec.state === "inactive") return;
    stoppedAtRef.current = performance.now();
    rec.stop();
  }, []);

  const cancel = useCallback(() => {
    tokenRef.current += 1;
    clearTick();
    const rec = recRef.current;
    recRef.current = null;
    if (rec && rec.state !== "inactive") {
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      try {
        rec.stop();
      } catch {
        // Already stopped.
      }
    }
    release(streamRef.current);
    streamRef.current = null;
    setBoth("idle");
  }, [clearTick, setBoth]);

  const start = useCallback(async () => {
    if (stateRef.current !== "idle") return;
    if (!canRecord()) {
      opts.current.onProblem?.("unsupported");
      return;
    }
    const token = ++tokenRef.current;
    stopWantedRef.current = false;
    setElapsedMs(0);
    setBoth("starting");
    const askedAt = performance.now();

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (err) {
      if (token !== tokenRef.current) return;
      setBoth("idle");
      opts.current.onProblem?.(classify(err));
      return;
    }
    if (token !== tokenRef.current) {
      release(stream);
      return;
    }
    if (stopWantedRef.current) {
      release(stream);
      setBoth("idle");
      opts.current.onAborted?.(performance.now() - askedAt);
      return;
    }

    let rec: MediaRecorder;
    const mime = pickMimeType();
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      release(stream);
      setBoth("idle");
      opts.current.onProblem?.("failed");
      return;
    }

    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onerror = () => {
      cancel();
      opts.current.onProblem?.("failed");
    };
    rec.onstop = () => {
      clearTick();
      release(stream);
      streamRef.current = null;
      recRef.current = null;
      setBoth("idle");
      const lengthMs = (stoppedAtRef.current || performance.now()) - startedAtRef.current;
      const clip = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
      if (clip.size === 0 || lengthMs < MIN_CLIP_MS) opts.current.onShort?.();
      else opts.current.onClip(clip);
    };

    streamRef.current = stream;
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      cancel();
      opts.current.onProblem?.("failed");
      return;
    }
    startedAtRef.current = performance.now();
    stoppedAtRef.current = 0;
    setBoth("recording");
    tickRef.current = setInterval(() => {
      const ms = performance.now() - startedAtRef.current;
      setElapsedMs(ms);
      if (ms >= opts.current.maxSeconds * 1000) stop();
    }, 200);
  }, [cancel, clearTick, setBoth, stop]);

  // Free the mic when leaving the page.
  useEffect(() => cancel, [cancel]);

  return { state, elapsedMs, start, stop, cancel };
}

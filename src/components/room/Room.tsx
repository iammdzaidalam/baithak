"use client";
// The rendered room behind every screen. Lamp on for work, off for the story.
import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { SHOTS, type Shot } from "./shots";

export type RoomShot = "home" | "player" | "desk" | "parcel";

const TALL = "(max-aspect-ratio: 1/1)";
const watch = (cb: () => void) => {
  const q = window.matchMedia(TALL);
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};

function View({ name, shown, keep }: { name: string; shown: boolean; keep: number }) {
  return (
    <picture>
      <source media={TALL} srcSet={`/room/${name}P.webp`} />
      <img
        src={`/room/${name}.webp`}
        alt=""
        draggable={false}
        fetchPriority={shown ? "high" : "low"}
        className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ease-in-out select-none ${shown ? "" : "opacity-0"}`}
        style={{ objectPosition: `${keep * 100}% 50%` }}
      />
    </picture>
  );
}

interface LiveView {
  shot: Shot;
  /** "P" for the tall phone pictures. */
  suffix: "" | "P";
}
const LiveContext = createContext<LiveView | null>(null);
export function useLiveView() {
  const view = useContext(LiveContext);
  if (!view) throw new Error("useLiveView outside a Room");
  return view;
}

/** Scales live parts to sit exactly on the picture. */
function Live({ shot, children }: { shot: RoomShot; children: ReactNode }) {
  const tall = useSyncExternalStore(
    watch,
    () => window.matchMedia(TALL).matches,
    () => null,
  );
  const box = useRef<HTMLDivElement>(null);
  const suffix = tall ? "P" : "";
  const view = SHOTS[`${shot}${suffix}`];

  useEffect(() => {
    const el = box.current;
    if (!el?.parentElement) return;
    const fit = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      const k = Math.max(width / view.w, height / view.h);
      el.style.transform = `translate(${(width - view.w * k) * KEEP[shot]}px, ${(height - view.h * k) / 2}px) scale(${k})`;
      el.style.visibility = "visible";
    });
    fit.observe(el.parentElement);
    return () => fit.disconnect();
  }, [view, shot]);

  if (tall === null) return null; // the server does not know the screen
  return (
    <div
      ref={box}
      className="absolute top-0 left-0 origin-top-left"
      style={{ width: view.w, height: view.h, visibility: "hidden" }}
    >
      <LiveContext value={{ shot: view, suffix }}>{children}</LiveContext>
    </div>
  );
}

const HAS_BOTH: RoomShot[] = ["home", "player"];
// Which side to keep when the screen crops the picture: 0 left, 1 right.
const KEEP: Record<RoomShot, number> = { home: 0.6, player: 0.76, desk: 0.3, parcel: 0.5 };

export function Room({ shot, lit, children }: { shot: RoomShot; lit: boolean; children?: ReactNode }) {
  return (
    <div className="room fixed inset-x-0 top-0 -z-10 overflow-hidden" aria-hidden={children ? undefined : true}>
      <div className="absolute inset-0">
        {HAS_BOTH.includes(shot) ? <View name={`${shot}-off`} shown={!lit} keep={KEEP[shot]} /> : null}
        <View name={`${shot}-on`} shown={lit || !HAS_BOTH.includes(shot)} keep={KEEP[shot]} />
        {children ? <Live shot={shot}>{children}</Live> : null}
      </div>
      <div className="room-shade pointer-events-none absolute inset-0" />
    </div>
  );
}

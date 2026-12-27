"use client";
// The moving parts of the record player: the label spins and the arm follows the audio.
import { useEffect, useMemo, useRef } from "react";
import { useLiveView } from "./Room";
import { css, inverse, plane, project, times, turnAbout } from "./shots";

// Positions in design/room3d/room.html.
const SPINDLE: [number, number] = [387, 388];
const PIVOT: [number, number] = [797, 193];
const LABEL_RADIUS = 132.5;
const RECORD_Z = 30.6;
const ARM_Z = 72;
// Where the arm's shadow falls.
const THROW: [number, number] = [-4.4, 47];
const SWITCH: [number, number, number] = [694, 742, 6];

// Arm length, pivot to spindle, and the angle it was rendered at.
const ARM = 517;
const SPAN = 454;
const RENDERED = 34.07;
// Degrees that put the needle `r` from the spindle.
const turnFor = (r: number) =>
  RENDERED - (Math.acos((ARM * ARM + SPAN * SPAN - r * r) / (2 * ARM * SPAN)) * 180) / Math.PI;
const REST = turnFor(462);
const OUTER = 362;
const INNER = 172;

// 33 1/3 rpm in degrees a second.
const FULL_SPEED = 200;
const SVG = 600; // the label is drawn this large, then laid down

interface DeckProps {
  playing: boolean;
  /** 0 to 1. Null parks the arm. */
  progress: number | null;
  lit: boolean;
  episode: number;
  title: string;
  story: string;
  parts: string[];
  onSwitch?: () => void;
}

export function Deck({ playing, progress, lit, episode, title, story, parts, onSwitch }: DeckProps) {
  const { shot, suffix } = useLiveView();
  const target = progress === null ? REST : turnFor(OUTER - (OUTER - INNER) * Math.min(1, Math.max(0, progress)));
  const label = useRef<SVGSVGElement>(null);
  const arm = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLImageElement>(null);
  const motion = useRef({ angle: 0, speed: 0, turn: REST, swing: 0, lift: 0 });

  // A heavy platter speeds up and coasts; the arm is a damped spring that lifts for long moves.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const record = plane(shot, RECORD_Z);
    const recordBack = inverse(record);
    const armBack = inverse(plane(shot, ARM_Z));
    const k = (2 * LABEL_RADIUS) / SVG;
    const lay = [k, 0, SPINDLE[0] - LABEL_RADIUS, 0, k, SPINDLE[1] - LABEL_RADIUS, 0, 0, 1];
    const m = motion.current;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const want = playing && !still ? FULL_SPEED : 0;
      m.speed += (want - m.speed) * (1 - Math.exp(-dt / (want > m.speed ? 0.55 : 1.2)));
      m.angle = (m.angle + m.speed * dt) % 360;
      const gap = target - m.turn;
      if (still) m.turn = target;
      else {
        m.swing += (gap * 16 - m.swing * 8) * dt;
        m.turn += m.swing * dt;
      }
      m.lift += ((Math.abs(gap) > 0.8 && !still ? 1 : 0) - m.lift) * (1 - Math.exp(-dt / 0.16));
      const turn = m.turn + (m.speed / FULL_SPEED) * 0.12 * Math.sin((m.angle * Math.PI) / 180);
      const up = m.lift * 9; // how far the arm is off the record
      if (label.current) label.current.style.transform = css(times(record, times(turnAbout(SPINDLE, m.angle), lay)));
      if (arm.current)
        arm.current.style.transform = css(times(plane(shot, ARM_Z + up), times(turnAbout(PIVOT, turn), armBack)));
      if (shadow.current) {
        const foot: [number, number] = [PIVOT[0] + THROW[0], PIVOT[1] + THROW[1]];
        const away = [1, 0, 0, 0, 1, up * 1.1, 0, 0, 1];
        shadow.current.style.transform = css(times(record, times(away, times(turnAbout(foot, turn), recordBack))));
      }
      if (want > 0 || m.speed > 0.2 || Math.abs(gap) > 0.01 || Math.abs(m.swing) > 0.01 || m.lift > 0.01)
        frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, target, shot]);

  // Blend only a small box around the label: a full-screen blend heats up the GPU.
  const box = useMemo(() => {
    const [cx, cy] = SPINDLE;
    const r = LABEL_RADIUS + 6;
    const rim = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * 2 * Math.PI;
      return project(shot, [cx + r * Math.cos(a), cy + r * Math.sin(a), RECORD_Z]);
    });
    const [xs, ys] = [rim.map((p) => p[0]), rim.map((p) => p[1])];
    const [left, top] = [Math.floor(Math.min(...xs)), Math.floor(Math.min(...ys))];
    return { left, top, width: Math.ceil(Math.max(...xs)) - left, height: Math.ceil(Math.max(...ys)) - top };
  }, [shot]);

  const layer = "pointer-events-none absolute inset-0 size-full origin-top-left select-none will-change-transform";
  const fade = "transition-opacity duration-1000 ease-in-out";
  const file = (name: string) => `/room/player-${name}${suffix}.webp`;
  const [sx, sy] = project(shot, SWITCH);
  const ink = "#e3bd72";
  return (
    <>
      {/* eslint-disable @next/next/no-img-element -- layers of one picture that must line up and turn on the compositor */}
      <div className="absolute isolate overflow-hidden" style={box}>
        <div className="absolute" style={{ left: -box.left, top: -box.top, width: shot.w, height: shot.h }}>
          <img src={file("off")} alt="" className={`absolute inset-0 size-full ${fade} ${lit ? "opacity-0" : ""}`} />
          <img src={file("on")} alt="" className={`absolute inset-0 size-full ${fade} ${lit ? "" : "opacity-0"}`} />

          <svg
            ref={label}
            viewBox="-100 -100 200 200"
            width={SVG}
            height={SVG}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 origin-top-left mix-blend-multiply will-change-transform"
          >
            <path
              fillRule="evenodd"
              fill="#7d1f27"
              d="M-99.4 0a99.4 99.4 0 1 0 198.8 0a99.4 99.4 0 1 0 -198.8 0M-6.6 0a6.6 6.6 0 1 1 13.2 0a6.6 6.6 0 1 1 -13.2 0"
            />
            <g fill="none" stroke={ink}>
              <circle r={95} strokeWidth={0.7} />
              <circle r={82} strokeWidth={0.45} />
              <circle r={31} stroke="#4c0f15" strokeWidth={0.9} />
              <ellipse cy={-60} rx={29} ry={11.5} strokeWidth={0.9} />
              <rect x={-74} y={-7} width={23} height={14} strokeWidth={0.7} />
            </g>
            <path id="deck-ring" d="M0 86.2A86.2 86.2 0 1 1 .01 86.2" fill="none" />
            <g fill={ink} textAnchor="middle" fontFamily="var(--font-sans)">
              <text fontSize={6.1} fontWeight={500} letterSpacing={0.9}>
                <textPath href="#deck-ring" startOffset="50%" textLength={516}>
                  PEHLE KAAM, PHIR KAHANI · SIDE B · KAAM KARO, KAHANI KHOLO · 33⅓ RPM · HINGLISH AND ENGLISH · BAITHAK ·
                </textPath>
              </text>
              <text y={-54.6} fontSize={13} fontWeight={700}>
                Baithak
              </text>
              <text x={-62.5} y={2.2} fontSize={6.2} fontWeight={600}>
                Kahani
              </text>
              <text x={-62.5} y={16} fontSize={5}>
                BTK 07
              </text>
              <text x={60} y={-7} fontSize={5}>
                Episode
              </text>
              <text x={60} y={8} fontSize={16} fontWeight={700}>
                {episode}
              </text>
              <text x={60} y={17} fontSize={5}>
                Side B
              </text>
              <text y={45} fontSize={10.5} fontWeight={600}>
                {story}
              </text>
              <text y={55} fontSize={7}>
                {title}
              </text>
              <text y={64} fontSize={5.2}>
                {parts.join("  -  ")}
              </text>
            </g>
          </svg>
        </div>
      </div>

      <img
        ref={shadow}
        src={file("shadow")}
        alt=""
        draggable={false}
        className={`${layer} ${fade} ${lit ? "opacity-40" : ""}`}
      />
      <div ref={arm} className={layer}>
        <img
          src={file("arm-off")}
          alt=""
          draggable={false}
          className={`absolute inset-0 size-full ${fade} ${lit ? "opacity-0" : ""}`}
        />
        <img
          src={file("arm-on")}
          alt=""
          draggable={false}
          className={`absolute inset-0 size-full ${fade} ${lit ? "" : "opacity-0"}`}
        />
      </div>
      {/* eslint-enable @next/next/no-img-element */}

      {/* the switch is rendered lit; this darkens it when nothing plays */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute h-28 w-40 -translate-1/2 bg-[radial-gradient(closest-side,rgb(12_8_12/0.86)_45%,transparent)] transition-opacity duration-300 ${playing ? "opacity-0" : ""}`}
        style={{ left: sx, top: sy }}
      />
      {onSwitch ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={onSwitch}
          className="absolute h-24 w-36 -translate-1/2 cursor-pointer"
          style={{ left: sx, top: sy }}
        />
      ) : null}
    </>
  );
}

"use client";
// Writes each attempt on the notebook page in the picture.
import { useState } from "react";
import type { Attempt } from "@/lib/types";
import { mmss } from "@/lib/clock";
import { useLiveView } from "./Room";
import { css, plane, times, turnAbout } from "./shots";

// Page position in design/room3d/room.html.
const AT: [number, number] = [-330, 560];
const PAGE = { w: 410, h: 570, z: -72.5, turn: -11.46 };

export function Notebook({
  task,
  attempts,
  startedAt,
  target,
}: {
  task: string;
  attempts: Attempt[];
  startedAt: number;
  target: number;
}) {
  const { shot } = useLiveView();
  const counted = attempts.filter((a) => a.counted);
  // Lines already there on load are not animated.
  const [written] = useState(counted.length);
  const place = times(
    plane(shot, PAGE.z),
    times(turnAbout(AT, PAGE.turn), [1, 0, AT[0] - PAGE.w / 2, 0, 1, AT[1] - PAGE.h / 2, 0, 0, 1]),
  );
  const room = 6; // what fits on the page; earlier ones scroll off the top
  const from = Math.max(0, counted.length - room);

  return (
    <div
      className="hand absolute top-0 left-0 origin-top-left overflow-hidden mix-blend-multiply"
      style={{ width: PAGE.w, height: PAGE.h, transform: css(place) }}
    >
      <p className="absolute top-[26px] right-4 left-[66px] truncate text-[25px] leading-none font-bold">{task}</p>
      <ol aria-label={`${counted.length} of ${target} attempts`} className="absolute top-[72px] right-3 left-[18px]">
        {Array.from({ length: Math.min(room, Math.max(target, counted.length)) }, (_, k) => {
          const i = from + k;
          const a = counted[i];
          return (
            <li key={i} className="grid h-[64.9px] grid-cols-[36px_1fr_auto] gap-x-3 text-[21px] leading-[21.6px]">
              <span className={a ? "" : "opacity-35"}>{i + 1}.</span>
              <span className={`line-clamp-2 ${a && i >= written ? "write-in" : ""}`}>
                {a ? a.transcript || "Attempt" : ""}
              </span>
              <span className="text-[15px] opacity-70">
                {a ? mmss(Math.max(0, Math.round((a.at - startedAt) / 1000))) : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

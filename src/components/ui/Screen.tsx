import type { ReactNode } from "react";
import { Room, type RoomShot } from "@/components/room/Room";
import { Dock } from "./Dock";

/** The room picture, with the words beside it on a laptop and below it on a phone. */
export function Screen({
  shot,
  lit,
  live,
  caption,
  dock = true,
  step,
  children,
}: {
  shot: RoomShot;
  lit: boolean;
  /** Moving parts laid on the picture. */
  live?: ReactNode;
  caption?: ReactNode;
  dock?: boolean;
  /** Change it to animate the new words in. */
  step?: string;
  children?: ReactNode;
}) {
  return (
    <main className="screen relative isolate flex-1 text-ink">
      <Room shot={shot} lit={lit}>
        {live}
      </Room>
      <div className="screen-view pointer-events-none flex min-w-0 flex-col justify-end p-5 sm:p-8">{caption}</div>
      <section key={step} className="screen-words arrive flex min-w-0 flex-col gap-5 px-5 sm:px-8">
        {children}
      </section>
      {dock ? <Dock /> : null}
    </main>
  );
}

"use client";
// Onboarding: what this is, then what work you keep putting off.
import { useState } from "react";
import { HoldToTalk, type TalkResult } from "@/components/HoldToTalk";
import { Button, ButtonLink, LINK } from "@/components/ui/Button";
import { LangSwitch } from "@/components/ui/Dock";
import { Screen } from "@/components/ui/Screen";
import { sendTurn, write } from "@/lib/api";
import { setWork, useAppState, useT } from "@/lib/store";

export function Start({ onDone }: { /** Set when somebody comes back only to change their work. */ onDone?: () => void }) {
  const t = useT();
  const { lang } = useAppState();
  const [asking, setAsking] = useState(onDone !== undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onSaid(r: TalkResult) {
    setBusy(true);
    setProblem(null);
    const heard = r.text ? r.text : await sendTurn({ phase: "task", audio: r.audio });
    if (typeof heard !== "string" && !heard.ok) {
      setProblem(heard.message);
      setBusy(false);
      return;
    }
    const said = typeof heard === "string" ? heard : heard.transcript;
    const named = await write({ kind: "work", lang, said });
    setWork(named.ok ? named.text : { display: said.slice(0, 40), speech: said.slice(0, 40) });
    onDone?.();
  }

  if (!asking)
    return (
      <Screen shot="home" lit dock={false} step="intro">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-lg font-semibold tracking-tight">Baithak</h1>
          <LangSwitch />
        </div>
        <p className="title">
          {t(
            "Ek audio kahani, jo tabhi aage badhti hai jab tumhara kaam aage badhta hai.",
            "An audio story that only moves when your work does.",
          )}
        </p>
        <ol className="flex flex-col gap-2.5 text-ink-soft">
          {[
            [t("Batao", "Say"), t("kaunsa kaam baar baar taal dete ho.", "what you keep putting off.")],
            [t("Suno", "Hear"), t("ek episode. Wo ek choice par rukta hai.", "one episode. It stops on a choice.")],
            [
              t("Baitho", "Sit"),
              t("kaam par, aur har koshish bol ke batao. Galat bhi ginti hai.", "down to the work and say each attempt aloud. Wrong ones count."),
            ],
            [t("Chuno", "Choose"), t("aage kya hoga. Bol ke.", "what happens next. Out loud.")],
          ].map(([verb, rest]) => (
            <li key={verb}>
              <strong className="font-semibold text-ink">{verb}</strong> {rest}
            </li>
          ))}
        </ol>
        <Button className="w-full" onClick={() => setAsking(true)}>
          {t("Shuru karo", "Start")}
        </Button>
      </Screen>
    );

  return (
    <Screen shot="home" lit dock={false} step="ask">
      <h1 className="title">{t("Kaunsa kaam roz kal par chala jaata hai?", "What do you keep pushing to tomorrow?")}</h1>
      <p className="text-ink-soft">
        {t(
          "Ek line mein bolo. Kahani mein wahi kaam tumhare darwaze par aayega.",
          "Say it in one line. In the story, that work turns up at your door.",
        )}
      </p>
      <HoldToTalk onResult={onSaid} busy={busy} prompt={t("Daba ke bolo", "Hold and say it")} />
      {problem ? <p role="alert">{problem}</p> : null}
      <div className="flex flex-wrap gap-2">
        {[
          "DSA",
          "English speaking",
          t("Exam ki padhai", "Exam prep"),
          "Assignment",
          "Gym",
        ].map((w) => (
          <Button key={w} variant="quiet" className="min-h-10! px-4! font-medium!" disabled={busy} onClick={() => void onSaid({ text: w })}>
            {w}
          </Button>
        ))}
      </div>
      <p className="text-sm text-ink-soft">
        {t("Awaaz Sarvam sunta hai. Recording yahan save nahi hoti.", "Sarvam turns your voice into text. The recording is not kept here.")}
      </p>
      {onDone ? (
        <button type="button" className={`${LINK} self-start`} onClick={onDone}>
          {t("Rehne do", "Leave it as it is")}
        </button>
      ) : null}
    </Screen>
  );
}

export function WorkHeard({ work, onChange }: { work: string; onChange: () => void }) {
  const t = useT();
  return (
    <Screen shot="home" lit dock={false} step="heard">
      <h1 className="title">{work}.</h1>
      <p className="text-ink-soft">
        {t(
          "Theek hai. Is town mein adhoora kaam dabba ban ke darwaze par aata hai. Tumhare dabbe mein yahi hai.",
          "All right. In this town, unfinished work turns into a box at your door. This is what's in yours.",
        )}
      </p>
      <ButtonLink href="/story" className="w-full">
        {t("Episode 1 suno", "Play episode 1")}
      </ButtonLink>
      <button type="button" className={`${LINK} self-center`} onClick={onChange}>
        {t("Nahi, kuch aur hai", "No, it's something else")}
      </button>
    </Screen>
  );
}

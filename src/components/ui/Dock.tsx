"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { setLang, useAppState, useT } from "@/lib/store";
import type { Lang } from "@/lib/types";

const PLACES = [
  { href: "/", hi: "Baithak", en: "Baithak", d: "M4 11.2 12 4.5l8 6.7V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" },
  { href: "/story", hi: "Kahani", en: "Story", d: "M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0M9.7 12a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 0 0-4.6 0" },
  { href: "/progress", hi: "Progress", en: "Progress", d: "M5 19v-6M12 19V5M19 19v-9" },
];

export function LangSwitch() {
  const { lang } = useAppState();
  const names: [Lang, string, string][] = [
    ["hinglish", "Hinglish", "Hi"],
    ["english", "English", "En"],
  ];
  return (
    <div role="group" aria-label="Language" className="flex items-center">
      {names.map(([id, name, short]) => (
        <button
          key={id}
          type="button"
          aria-label={name}
          aria-pressed={lang === id}
          onClick={() => setLang(id)}
          className={`h-10 min-w-10 cursor-pointer rounded-xl px-2.5 text-sm font-medium transition-colors ${lang === id ? "bg-white/10 text-ink" : "text-ink-soft hover:text-ink"}`}
        >
          {short}
        </button>
      ))}
    </div>
  );
}

const RULE = <span aria-hidden="true" className="mx-1.5 h-5 border-l border-dotted border-ink/30" />;

export function Dock() {
  const at = usePathname();
  const t = useT();
  return (
    <nav
      aria-label="Baithak"
      style={{ viewTransitionName: "dock" }}
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex -translate-x-1/2 items-center rounded-2xl border border-white/10 bg-[#151821] p-1 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.8)]"
    >
      {PLACES.map(({ href, hi, en, d }) => {
        const here = at === href;
        return (
          <Link
            key={href}
            href={href}
            aria-label={t(hi, en)}
            aria-current={here ? "page" : undefined}
            className={`flex h-10 min-w-11 items-center justify-center gap-2 rounded-xl px-2.5 text-sm font-medium transition-colors ${here ? "bg-white/10 text-ink" : "text-ink-soft hover:text-ink"}`}
          >
            <svg viewBox="0 0 24 24" className="size-[1.125rem]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={d} />
            </svg>
            {here ? <span>{t(hi, en)}</span> : null}
          </Link>
        );
      })}
      {RULE}
      <LangSwitch />
    </nav>
  );
}

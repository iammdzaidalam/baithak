"use client";
import { ButtonLink } from "@/components/ui/Button";
import { ATTEMPT_TARGET, SITTING_MINUTES } from "@/lib/config";
import { countedAttempts, useAppState, useT } from "@/lib/store";

export function SitLinks() {
  const { current, work } = useAppState();
  const t = useT();
  if (current && !current.cleared)
    return (
      <ButtonLink href="/sitting" className="w-full">
        {t("Baithak jaari rakho", "Resume your sitting")}, {countedAttempts(current)}/{current.target}
      </ButtonLink>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink-soft">
        {t("Jawaab tab khulega jab ", "The answer opens after ")}
        <strong className="font-semibold text-ink">{work?.display ?? t("apne kaam", "your work")}</strong>
        {t(
          ` par ${ATTEMPT_TARGET.short} koshishein ho jaayein.`,
          `: ${ATTEMPT_TARGET.short} attempts, said aloud.`,
        )}
      </p>
      <ButtonLink href="/sitting?mode=short" className="w-full">
        {t("Kaam par baitho", "Sit down to work")}
      </ButtonLink>
      <div className="grid grid-cols-2 gap-2">
        <ButtonLink href="/sitting?mode=full" variant="quiet" className="px-3!">
          {t(`Lamba, ${SITTING_MINUTES.full} min`, `Longer, ${SITTING_MINUTES.full} min`)}
        </ButtonLink>
        <ButtonLink href="/sitting?mode=demo" variant="quiet" className="px-3!">
          {SITTING_MINUTES.demo} min demo
        </ButtonLink>
      </div>
    </div>
  );
}

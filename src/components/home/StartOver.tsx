"use client";
import { useState } from "react";
import { Button, LINK } from "@/components/ui/Button";
import { resetAll, useT } from "@/lib/store";

export function StartOver() {
  const [asking, setAsking] = useState(false);
  const t = useT();
  if (!asking)
    return (
      <button type="button" onClick={() => setAsking(true)} className={`${LINK} self-start`}>
        {t("Sab shuru se", "Start over")}
      </button>
    );
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl bg-panel p-4">
      <p>
        {t(
          "Kahani aur saari baithkein is device se mit jaayengi.",
          "This erases the story and every sitting saved on this device.",
        )}
      </p>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={resetAll}>
          {t("Mita do", "Erase")}
        </Button>
        <Button variant="quiet" className="flex-1" onClick={() => setAsking(false)}>
          {t("Rehne do", "Keep it")}
        </Button>
      </div>
    </div>
  );
}

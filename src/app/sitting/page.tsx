import type { Metadata } from "next";
import { Suspense } from "react";
import { Frame, SittingRoom } from "@/components/sitting/SittingRoom";

export const metadata: Metadata = { title: "Kaam | Baithak" };

export default function SittingPage() {
  return (
    <Suspense fallback={<Frame />}>
      <SittingRoom />
    </Suspense>
  );
}

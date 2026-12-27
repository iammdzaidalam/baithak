import type { Metadata } from "next";
import { StoryScreen } from "@/components/story/StoryScreen";

export const metadata: Metadata = { title: "Kahani | Baithak" };

export default function StoryPage() {
  return <StoryScreen />;
}

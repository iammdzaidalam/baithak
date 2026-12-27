import meta from "../../content/story/story.json";
import ep1 from "../../content/story/ep1.json";
import ep2a from "../../content/story/ep2a.json";
import ep2b from "../../content/story/ep2b.json";
import ep3a from "../../content/story/ep3a.json";
import ep3b from "../../content/story/ep3b.json";
import ep4a from "../../content/story/ep4a.json";
import ep4b from "../../content/story/ep4b.json";
import ep5a from "../../content/story/ep5a.json";
import ep5b from "../../content/story/ep5b.json";
import type { Episode, StoryMeta } from "./types";

const EPISODES: Episode[] = [ep1, ep2a, ep2b, ep3a, ep3b, ep4a, ep4b, ep5a, ep5b];

// Reading speed when there is no recording.
export const CHARS_PER_SECOND = 14;

export function getStoryMeta(): StoryMeta {
  return meta;
}

export function getEpisode(id: string): Episode | undefined {
  return EPISODES.find((e) => e.id === id);
}

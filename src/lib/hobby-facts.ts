import type { CollectionEntry } from "astro:content";
import { SPECIES as AQUARIUM_SPECIES } from "@/lib/hobbies/aquarium-species";
import { SPECIES as HERP_SPECIES } from "@/lib/hobbies/herping-species";
import { SPECIES as TIDEPOOL_SPECIES } from "@/lib/hobbies/tidepool-species";
import { BEACHES as TIDEPOOL_BEACHES } from "@/lib/hobbies/tidepool-beaches";
import fishingWaters from "@/lib/hobbies/fishing-waters.json";
import howHigh from "@/lib/hobbies/how-high.json";
import everest from "@/lib/everest/photos.json";
import whatWasThat from "@/lib/hobbies/what-was-that.json";
import leafOrBug from "@/lib/hobbies/leaf-or-bug.json";
import hikes from "@/lib/hobbies/hiking-walks.json";

type Hobby = CollectionEntry<"hobbies">;

/**
 * The one line of facts under a hobby page's title ("40 critters to find").
 * Counts come from each toy's own data, so adding a species updates the line.
 */
export function hobbyFacts(entry: Hobby): string | undefined {
  const { interactive, dayList } = entry.data;
  switch (interactive) {
    case "tidepool":
      return `${TIDEPOOL_SPECIES.length} critters to find · ${TIDEPOOL_BEACHES.length} beaches`;
    case "aquarium":
      return `${AQUARIUM_SPECIES.length} species to stock`;
    case "fishing": {
      const { waters } = fishingWaters;
      const states = new Set(waters.map((water) => water.state)).size;
      return `${waters.length} waters · ${states} states`;
    }
    case "birding":
      return "Selfie · nothing uploads";
    case "roadcruise":
      return `${HERP_SPECIES.length} species to spot`;
    case "pixel-hike":
      return `${hikes.walks.length} of my hikes to walk`;
    case "out-of-place":
      return "New set every day · 10 more a day";
    case "how-high":
      return howHigh.moreReady
        ? "New spot every day · 10 more a day"
        : "New spot every day";
    case "downstream":
      return "New drop every day · 10 more a day";
    case "good-neighbors":
      return "New country every day · as many more as you like";
    case "state-lines":
      return "New state every day · as many more as you like";
    case "top-ten":
      return "New list every day · as many more as you like";
    case "getting-warmer":
      return "New country every day · as many more as you like";
    case "on-the-spot":
      return "Five new places every day · as many more as you like";
    case "what-was-that":
      return `${whatWasThat.rounds.length} bad photos · 10 a game`;
    case "leaf-or-bug":
      return `${leafOrBug.rounds.length} close-ups · 10 a game`;
    case "sea-to-everest":
      return `${everest.photos.length} photos · 29,032 ft up`;
  }
  if (dayList) return "New list every day · 10 more a day";
  return undefined;
}

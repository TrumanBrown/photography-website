import aquarium from "./aquarium";
import birding from "./birding";
import crab from "./crab";
import downstream from "./downstream";
import downstreamDuck from "./downstream-duck";
import earthDay from "./earth-day";
import earthDayB from "./earth-day-b";
import type { Scene } from "./engine";
import fishing from "./fishing";
import globe from "./globe";
import herping from "./herping";
import hiking from "./hiking";
import howHigh from "./how-high";
import howHighB from "./how-high-b";
import outOfPlace from "./out-of-place";
import outOfPlaceB from "./out-of-place-b";
import { type Dots, median, split } from "./stage";

/**
 * Each hobby's opening scene, by slug. Nothing here touches the page, so the
 * scene worker (worker.ts) uses it too.
 */
export const SCENES: Record<string, Scene> = {
  "narrow-nature": globe,
  downstream,
  "downstream-b": downstreamDuck,
  "aquarium-keeping": aquarium,
  "tide-pooling": crab,
  fishing,
  birding,
  herping,
  hiking,
  "how-high": howHigh,
  "how-high-b": howHighB,
  "earth-day": earthDay,
  "earth-day-b": earthDayB,
  "out-of-place": outOfPlace,
  "out-of-place-b": outOfPlaceB,
};

export interface Staged {
  dots: Dots;
  parts: Record<string, Dots>;
  prep: unknown;
}

const staged = new WeakMap<Dots, Map<Scene, Staged>>();

/**
 * A plate's dots split into the scene's parts, and with `props`, the scene's
 * props drawn to match. Done once per plate; a plate's dots are already
 * particular to the theme.
 */
export function ready(
  scene: Scene,
  dots: Dots,
  dark: boolean,
  props = true,
): Staged {
  let byScene = staged.get(dots);
  if (!byScene) staged.set(dots, (byScene = new Map()));
  let entry = byScene.get(scene);
  if (!entry) {
    entry = { dots, parts: split(dots, scene.parts ?? []), prep: undefined };
    byScene.set(scene, entry);
  }
  if (props && entry.prep === undefined && scene.prepare)
    entry.prep = scene.prepare(dots, median(dots.r), dark);
  return entry;
}

/** Good neighbors: the borders game (borders-game.ts) with the world's countries. */
import { initBorders } from "./borders-game";
import { COUNTRIES, type Data, type PackedShape } from "./good-neighbors-core";
import built from "./good-neighbors.json";

const files = import.meta.glob<{ default: PackedShape }>(
  "./good-neighbors-shapes/*.json",
);

export const initGoodNeighbors = (root: HTMLElement): Promise<void> =>
  initBorders(root, {
    game: COUNTRIES,
    data: built as unknown as Data,
    shapeOf: async (id) =>
      (await files[`./good-neighbors-shapes/${id}.json`]()).default,
  });

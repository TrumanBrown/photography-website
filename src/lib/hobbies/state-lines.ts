/** State lines: the borders game (borders-game.ts) with the US states. */
import { initBorders } from "./borders-game";
import { STATES, type Data, type PackedShape } from "./good-neighbors-core";
import built from "./state-lines.json";

const files = import.meta.glob<{ default: PackedShape }>(
  "./state-lines-shapes/*.json",
);

export const initStateLines = (root: HTMLElement): Promise<void> =>
  initBorders(root, {
    game: STATES,
    data: built as unknown as Data,
    shapeOf: async (id) =>
      (await files[`./state-lines-shapes/${id}.json`]()).default,
  });

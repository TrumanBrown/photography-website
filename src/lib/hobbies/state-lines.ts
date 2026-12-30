/** State lines: the borders game (borders-game.ts) with the US states. */
import { initBorders } from "./borders-game";
import { STATES, type Data, type PackedShape } from "./good-neighbors-core";
import type { PackedCities, PackedElsewhere } from "./state-cities";
import built from "./state-lines.json";

const files = import.meta.glob<{ default: PackedShape }>(
  "./state-lines-shapes/*.json",
);

const towns = import.meta.glob<{ default: unknown }>(
  "./state-lines-cities/*.json",
);
const cities = async (name: string) =>
  (await towns[`./state-lines-cities/${name}.json`]()).default;

export const initStateLines = (root: HTMLElement): Promise<void> =>
  initBorders(root, {
    game: STATES,
    data: built as unknown as Data,
    shapeOf: async (id) =>
      (await files[`./state-lines-shapes/${id}.json`]()).default,
    citiesOf: async (id) => {
      const [here, far] = await Promise.all([cities(id), cities("us")]);
      return [here as PackedCities, far as PackedElsewhere];
    },
  });

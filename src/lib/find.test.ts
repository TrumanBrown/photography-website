import { describe, expect, it } from "vitest";
import {
  createFinder,
  didYouMean,
  find,
  headingFor,
  moreOf,
  rowsOf,
  singular,
  speciesOf,
  splitCaption,
  type FindIndex,
} from "./find";
import { KINDS, kindsOfTree, kindsOfWords } from "./kinds";
import trees from "./species-tree.json";

const kindAt = (key: string) => KINDS.findIndex((kind) => kind.key === key);
const treeOf = (name: string) =>
  (trees as Record<string, string>)[name].split("/").map(Number);

/** The kinds the build gives a caption (src/pages/photographs/photos.json.ts). */
function kindsOf(caption: string): string[] {
  const name = /\(([A-Z][^()]+)\)/.exec(caption)?.[1];
  return name
    ? kindsOfTree(treeOf(name))
    : kindsOfWords(splitCaption(caption).what, singular);
}

const SESSIONS: [
  slug: string,
  label: string,
  place: string,
  captions: string[],
][] = [
  [
    "bijagua",
    "Bijagua, Costa Rica",
    "Bijagua, Costa Rica",
    [
      "Snowcap (Microchera albocoronata), Bijagua",
      "Two keel-billed toucans (Ramphastos sulfuratus), Bijagua",
      "Costa Rican coralsnake (Micrurus mosquitensis), Bijagua",
      "Freshwater crab (Pseudothelphusidae), Bijagua",
      "Harlequin treefrog (Dendropsophus ebraccatus), Bijagua",
    ],
  ],
  [
    "cascades",
    "Cascades, Washington",
    "Cascade Range, Washington",
    [
      "Ensatina (Ensatina eschscholtzii), Cascades",
      "Rough-skinned newt (Taricha granulosa), Cascades",
      "A brown salamander, Cascades",
      "A tarn below Gunn Peak, Cascades",
      "A winged insect, Cascades",
    ],
  ],
  [
    "puget-sound",
    "Puget Sound, Washington",
    "Puget Sound, Washington",
    [
      "Red rock crab (Cancer productus), Puget Sound",
      "Great blue heron eating a crab, Puget Sound",
      "Ground crab spider (Xysticus), Puget Sound",
      "Yellow inflatable duck floating beside a pier, Puget Sound",
      "Two geese, Puget Sound",
      "Two Puget Sound garter snakes (Thamnophis sirtalis pickeringii), Puget Sound",
      "Puget Sound garter snake (Thamnophis sirtalis pickeringii), Puget Sound",
      "Common garter snake (Thamnophis sirtalis), Puget Sound",
      "Three black oystercatchers (Haematopus bachmani), Puget Sound",
    ],
  ],
  [
    "andalsnes",
    "Åndalsnes, Norway",
    "Romsdal, Norway",
    ["Seven goats, Åndalsnes"],
  ],
  [
    "joshua-tree",
    "Joshua Tree, California",
    "Joshua Tree, California",
    [
      "Boulders around a bare tree, Joshua Tree",
      "Milde's tarantula-hawk wasp (Pepsis mildei), Joshua Tree",
      "Snow on Mount Baker, Joshua Tree",
    ],
  ],
];

const index: FindIndex = {
  kinds: KINDS.map((kind) => [kind.name, kind.words, kind.also ?? []]),
  sessions: SESSIONS.map(([slug, label, place]) => ({
    slug,
    label,
    when: "August 2026",
    place,
    date: "2026-08-20",
  })),
  photos: SESSIONS.flatMap(([, , , captions], s) =>
    captions.map((caption, i) => ({
      s,
      n: i + 1,
      file: `${i}.jpg`,
      caption,
      w: 3,
      h: 2,
      k: kindsOf(caption).map(kindAt),
      src: [],
      full: "",
    })),
  ),
};
const finder = createFinder(index);
const captions = (query: string) =>
  find(finder, query).photos.map((photo) => photo.caption.split(/ \(|, /)[0]);
const named = (query: string) =>
  [...find(finder, query).sessions].map((s) => SESSIONS[s][0]);

describe("finding an animal", () => {
  it("finds the ones whose name doesn't say what they are", () => {
    expect(captions("salamander")).toEqual([
      "Ensatina",
      "Rough-skinned newt",
      "A brown salamander",
    ]);
    expect(captions("birds")).toEqual([
      "Snowcap",
      "Two keel-billed toucans",
      "Great blue heron eating a crab",
      "Two geese",
      "Three black oystercatchers",
    ]);
  });

  it("leaves out an animal that only mentions the one searched for", () => {
    expect(captions("crab")).toEqual(["Freshwater crab", "Red rock crab"]);
    expect(captions("crab spider")).toEqual(["Ground crab spider"]);
    expect(captions("tarantula")).toEqual([]);
    expect(captions("tarantula-hawk wasp")).toEqual([
      "Milde's tarantula-hawk wasp",
    ]);
  });

  it("takes plurals, half a word, other spellings and a scientific name", () => {
    for (const query of ["toucans", "touc", "Ramphastos", "TOUCAN"])
      expect(captions(query), query).toEqual(["Two keel-billed toucans"]);
    expect(captions("tree frog")).toEqual(["Harlequin treefrog"]);
    expect(captions("treefrog")).toEqual(["Harlequin treefrog"]);
    expect(captions("mt baker")).toEqual(["Snow on Mount Baker"]);
  });

  it("calls the page by the kind, and lists what's in it", () => {
    expect(find(finder, "salamander").kind).toBe("Salamanders");
    expect(find(finder, "tree frogs").kind).toBe("Tree frogs");
    expect(find(finder, "gunn").kind).toBeUndefined();
    expect(find(finder, "bird").species).toContainEqual({
      name: "Keel-billed toucan",
      count: 1,
    });
  });
});

describe("every photo of an animal", () => {
  const more = (caption: string) => moreOf(finder, caption)?.text;

  it("counts the species, not its neighbours from the same place", () => {
    expect(captions("Puget Sound garter snake")).toEqual([
      "Two Puget Sound garter snakes",
      "Puget Sound garter snake",
    ]);
    expect(
      more("Puget Sound garter snake (Thamnophis sirtalis pickeringii), X"),
    ).toBe("See all 2 photographs of it");
  });

  it("says the kind when that's all the caption knows", () => {
    expect(more("Crab (Armases americanum), X")).toBe("See all 2 crabs");
  });

  it("has nothing to offer for a single photo or a plain caption", () => {
    expect(more("Snowcap (Microchera albocoronata), X")).toBeUndefined();
    expect(more("A brown salamander, X")).toBeUndefined();
  });
});

describe("finding a place", () => {
  it("names its sessions, not the photos in them", () => {
    expect(named("costa rica")).toEqual(["bijagua"]);
    expect(captions("costa rica")).toEqual([]);
    expect(named("washington")).toEqual(["cascades", "puget-sound"]);
  });

  it("narrows an animal to a place", () => {
    expect(captions("crab costa rica")).toEqual(["Freshwater crab"]);
    expect(captions("crabs in washington")).toEqual(["Red rock crab"]);
  });

  it("doesn't need a Norwegian keyboard", () => {
    expect(named("andalsnes")).toEqual(["andalsnes"]);
    expect(named("Åndalsnes")).toEqual(["andalsnes"]);
  });
});

describe("finding nothing", () => {
  it("offers the word it was close to", () => {
    expect(captions("salamandar")).toEqual([]);
    expect(didYouMean(finder, "salamandar")).toBe("salamander");
    expect(didYouMean(finder, "tuocan")).toBe("toucan");
    expect(didYouMean(finder, "xylophone")).toBe("");
  });

  it("waits for a word worth looking for", () => {
    for (const query of ["", "  ", "a", "the", "?!"])
      expect(find(finder, query).words, query).toEqual([]);
  });
});

describe("kinds of animals", () => {
  it("doesn't take a statue or a balloon for the animal", () => {
    expect(kindsOf("Striped animal statue, Lijiang")).toEqual([]);
    expect(kindsOf("Yellow inflatable duck floating, Shanghai")).toEqual([]);
  });

  it("reads the animal and not what's round it", () => {
    expect(kindsOf("A gull with its mouth open, Nagqu")).toEqual([
      "gull",
      "bird",
    ]);
    expect(kindsOf("A purple sea star, Olympic")).toEqual(["sea-star"]);
    expect(kindsOf("Four sea lions crowded together, Westport")).toEqual([
      "mammal",
    ]);
    expect(kindsOf("Stars above treetops at night, Westport")).toEqual([]);
  });

  it("splits the branches everyday words split", () => {
    expect(kindsOfTree(treeOf("Papilio multicaudata"))).not.toContain("moth");
    expect(kindsOfTree(treeOf("Automeris exigua"))).toContain("moth");
    expect(kindsOfTree(treeOf("Lepidoptera"))).toEqual(["insect"]);
    expect(kindsOfTree(treeOf("Bothrops asper"))).toEqual([
      "viper",
      "snake",
      "reptile",
    ]);
    expect(kindsOfTree(treeOf("Cygnus atratus"))).toEqual([
      "waterfowl",
      "bird",
    ]);
  });

  it("only nests a kind in one that exists", () => {
    const keys = new Set(KINDS.map((kind) => kind.key));
    for (const kind of KINDS) if (kind.in) expect(keys).toContain(kind.in);
  });
});

describe("what's printed", () => {
  it("gives a place its capitals and accents", () => {
    expect(headingFor(finder, "crab  costa rica")).toBe("Crab Costa Rica");
    expect(headingFor(finder, "andalsnes")).toBe("Åndalsnes");
  });

  it("doesn't take an ordinary word for a place", () => {
    expect(headingFor(finder, "red-eyed tree frog")).toBe("Red-eyed tree frog");
    expect(headingFor(finder, "joshua tree")).toBe("Joshua Tree");
    expect(headingFor(finder, "mt baker")).toBe("Mt Baker");
  });

  it("names one of a species", () => {
    expect(
      speciesOf("Two keel-billed toucans (Ramphastos sulfuratus), X"),
    ).toBe("Keel-billed toucan");
    expect(
      speciesOf("Fitzinger's robber frog (Craugastor fitzingeri), X"),
    ).toBe("Fitzinger's robber frog");
    expect(speciesOf("A lizard, X")).toBe("");
  });

  it("fills rows and pads the last one", () => {
    const wide = { w: 3, h: 2 };
    const rows = rowsOf([wide, wide, wide, wide], 3.1);
    expect(rows.map((row) => row.photos.length)).toEqual([3, 1]);
    expect(rows[1].pad).toBeCloseTo(1.6);
    const tall = { w: 2, h: 3 };
    expect(
      rowsOf([tall, tall, tall], 2, 2).map((row) => row.photos.length),
    ).toEqual([2, 1]);
  });
});

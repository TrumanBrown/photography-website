/**
 * The everyday kinds an animal belongs to, so searching "salamander" on the
 * archive finds the ensatinas and newts too, whose captions never say the word.
 *
 * A captioned species is placed by its branch of iNaturalist's tree
 * (species-tree.json, species-tree.ts): `taxa` are the branches a kind covers
 * and `not` the ones inside them it leaves out. An animal with only a plain
 * caption ("Two geese, Stockholm") is placed by its noun instead (`plain`).
 */

export interface Kind {
  key: string;
  /** The heading when someone searches for it. */
  name: string;
  /** iNaturalist taxon ids. */
  taxa: number[];
  not?: number[];
  /** Only what's below `taxa`, for a caption that stops at the branch itself. */
  below?: boolean;
  /** Singular words that mean this kind and nothing else. */
  words: string[];
  /** Words that also find it but mean other things too ("tree", "star"). */
  also?: string[];
  /** Nouns of plain captions in this kind, besides `words`. */
  plain?: string[];
  /** The wider kind a plain caption's animal is in as well. */
  in?: string;
}

const SERPENTES = 85553;
const BUTTERFLIES = 47224;
const GEESE_AND_SWANS = [6913, 7086, 7006];

/** Narrower kinds before the wider ones they're in. */
export const KINDS: Kind[] = [
  // Birds
  {
    key: "hummingbird",
    name: "Hummingbirds",
    taxa: [5562],
    words: ["hummingbird"],
    in: "bird",
  },
  {
    key: "toucan",
    name: "Toucans",
    taxa: [18485],
    words: ["toucan"],
    in: "bird",
  },
  { key: "owl", name: "Owls", taxa: [19350], words: ["owl"], in: "raptor" },
  {
    key: "raptor",
    name: "Birds of prey",
    taxa: [71261, 67570, 19350, 559244],
    words: ["raptor"],
    also: ["prey"],
    plain: ["hawk", "eagle", "falcon", "vulture", "osprey"],
    in: "bird",
  },
  {
    key: "woodpecker",
    name: "Woodpeckers",
    taxa: [17599],
    words: ["woodpecker"],
    in: "bird",
  },
  {
    key: "duck",
    name: "Ducks",
    taxa: [6912],
    not: GEESE_AND_SWANS,
    words: ["duck"],
    in: "waterfowl",
  },
  {
    key: "waterfowl",
    name: "Waterfowl",
    taxa: [6912],
    words: ["waterfowl"],
    plain: ["goose", "swan"],
    in: "bird",
  },
  {
    key: "heron",
    name: "Herons",
    taxa: [4929],
    words: ["heron"],
    plain: ["egret"],
    in: "bird",
  },
  {
    key: "gull",
    name: "Gulls",
    taxa: [4342],
    words: ["gull", "seagull"],
    in: "bird",
  },
  {
    key: "parrot",
    name: "Parrots",
    taxa: [18874],
    words: ["parrot"],
    plain: ["parakeet", "macaw"],
    in: "bird",
  },
  {
    key: "songbird",
    name: "Songbirds",
    taxa: [7251],
    words: ["songbird"],
    in: "bird",
  },
  {
    key: "bird",
    name: "Birds",
    taxa: [3],
    words: ["bird"],
    plain: [
      "pigeon",
      "shorebird",
      "waterbird",
      "cormorant",
      "pelican",
      "penguin",
      "puffin",
    ],
  },
  // Mammals
  {
    key: "monkey",
    name: "Monkeys",
    taxa: [43367],
    words: ["monkey", "primate"],
    in: "mammal",
  },
  { key: "bat", name: "Bats", taxa: [40268], words: ["bat"], in: "mammal" },
  {
    key: "squirrel",
    name: "Squirrels",
    taxa: [45933],
    words: ["squirrel"],
    plain: ["chipmunk", "marmot"],
    in: "rodent",
  },
  {
    key: "rodent",
    name: "Rodents",
    taxa: [43698],
    words: ["rodent"],
    plain: ["mouse", "rat", "vole"],
    in: "mammal",
  },
  { key: "seal", name: "Seals", taxa: [41687], words: ["seal"], in: "mammal" },
  {
    key: "sloth",
    name: "Sloths",
    taxa: [1317251],
    words: ["sloth"],
    in: "mammal",
  },
  {
    key: "deer",
    name: "Deer",
    taxa: [42158],
    words: ["deer"],
    plain: ["elk"],
    in: "mammal",
  },
  {
    key: "mammal",
    name: "Mammals",
    taxa: [40151],
    words: ["mammal"],
    plain: [
      "otter",
      "sea lion",
      "goat",
      "cow",
      "cattle",
      "sheep",
      "yak",
      "horse",
      "dog",
      "cat",
      "fox",
      "bear",
      "whale",
      "dolphin",
    ],
  },
  // Reptiles
  {
    key: "viper",
    name: "Vipers",
    taxa: [30667],
    words: ["viper"],
    in: "snake",
  },
  {
    key: "snake",
    name: "Snakes",
    taxa: [SERPENTES],
    words: ["snake"],
    in: "reptile",
  },
  {
    key: "gecko",
    name: "Geckos",
    taxa: [371057],
    words: ["gecko"],
    in: "lizard",
  },
  {
    key: "lizard",
    name: "Lizards",
    taxa: [26172],
    not: [SERPENTES],
    words: ["lizard"],
    plain: ["iguana", "basilisk", "anole", "skink"],
    in: "reptile",
  },
  {
    key: "turtle",
    name: "Turtles",
    taxa: [39532],
    words: ["turtle"],
    in: "reptile",
  },
  {
    key: "crocodilian",
    name: "Crocodilians",
    taxa: [26039],
    words: ["crocodilian"],
    plain: ["crocodile", "caiman", "alligator"],
    in: "reptile",
  },
  { key: "reptile", name: "Reptiles", taxa: [26036], words: ["reptile"] },
  // Amphibians
  {
    key: "newt",
    name: "Newts",
    taxa: [27701],
    words: ["newt"],
    in: "salamander",
  },
  {
    key: "salamander",
    name: "Salamanders",
    taxa: [26718],
    words: ["salamander"],
    in: "amphibian",
  },
  { key: "toad", name: "Toads", taxa: [21359], words: ["toad"], in: "frog" },
  {
    key: "tree-frog",
    name: "Tree frogs",
    taxa: [1658175, 554974],
    words: ["treefrog"],
    also: ["tree"],
    in: "frog",
  },
  {
    key: "glass-frog",
    name: "Glass frogs",
    taxa: [21218],
    words: ["glassfrog"],
    also: ["glass"],
    in: "frog",
  },
  {
    key: "dart-frog",
    name: "Poison dart frogs",
    taxa: [20980],
    words: [],
    also: ["poison", "dart"],
    in: "frog",
  },
  {
    key: "frog",
    name: "Frogs",
    taxa: [20979],
    words: ["frog"],
    in: "amphibian",
  },
  { key: "amphibian", name: "Amphibians", taxa: [20978], words: ["amphibian"] },
  // Fish
  { key: "fish", name: "Fish", taxa: [47178, 47273], words: ["fish"] },
  // Insects
  {
    key: "beetle",
    name: "Beetles",
    taxa: [47208],
    words: ["beetle"],
    in: "insect",
  },
  {
    key: "butterfly",
    name: "Butterflies",
    taxa: [BUTTERFLIES],
    words: ["butterfly"],
    in: "insect",
  },
  {
    key: "moth",
    name: "Moths",
    taxa: [47157],
    not: [BUTTERFLIES],
    below: true,
    words: ["moth"],
    in: "insect",
  },
  {
    key: "dragonfly",
    name: "Dragonflies",
    taxa: [47927],
    words: ["dragonfly"],
    in: "insect",
  },
  {
    key: "damselfly",
    name: "Damselflies",
    taxa: [47928],
    words: ["damselfly"],
    in: "insect",
  },
  {
    key: "katydid",
    name: "Katydids",
    taxa: [48124],
    words: ["katydid"],
    in: "insect",
  },
  {
    key: "grasshopper",
    name: "Grasshoppers",
    taxa: [67688],
    words: ["grasshopper"],
    in: "insect",
  },
  {
    key: "mantis",
    name: "Mantises",
    taxa: [48112],
    words: ["mantis", "mantid"],
    in: "insect",
  },
  {
    key: "stick-insect",
    name: "Stick insects",
    taxa: [47198],
    words: ["walkingstick"],
    also: ["stick"],
    in: "insect",
  },
  { key: "bee", name: "Bees", taxa: [630955], words: ["bee"], in: "insect" },
  { key: "ant", name: "Ants", taxa: [47336], words: ["ant"], in: "insect" },
  { key: "fly", name: "Flies", taxa: [47822], words: ["fly"], in: "insect" },
  {
    key: "insect",
    name: "Insects",
    taxa: [47158],
    words: ["insect", "bug"],
    plain: [
      "wasp",
      "cricket",
      "caterpillar",
      "cockroach",
      "cicada",
      "termite",
      "earwig",
    ],
  },
  // Spiders and their relatives
  {
    key: "tarantula",
    name: "Tarantulas",
    taxa: [47424],
    words: ["tarantula"],
    in: "spider",
  },
  {
    key: "spider",
    name: "Spiders",
    taxa: [47118],
    words: ["spider"],
    in: "arachnid",
  },
  {
    key: "scorpion",
    name: "Scorpions",
    taxa: [48894],
    words: ["scorpion"],
    in: "arachnid",
  },
  {
    key: "arachnid",
    name: "Arachnids",
    taxa: [47119],
    words: ["arachnid"],
    plain: ["harvestman", "mite", "tick"],
  },
  { key: "millipede", name: "Millipedes", taxa: [47735], words: ["millipede"] },
  { key: "centipede", name: "Centipedes", taxa: [49556], words: ["centipede"] },
  // Shore and sea
  {
    key: "hermit-crab",
    name: "Hermit crabs",
    taxa: [47398],
    words: [],
    also: ["hermit"],
    in: "crab",
  },
  {
    key: "crab",
    name: "Crabs",
    taxa: [121639, 47398, 47805],
    words: ["crab"],
    in: "crustacean",
  },
  {
    key: "crustacean",
    name: "Crustaceans",
    taxa: [85493],
    words: ["crustacean"],
    plain: ["shrimp", "barnacle", "isopod", "lobster"],
  },
  {
    key: "nudibranch",
    name: "Nudibranchs",
    taxa: [47113],
    words: ["nudibranch"],
    in: "mollusk",
  },
  {
    key: "mollusk",
    name: "Mollusks",
    taxa: [47115],
    words: ["mollusk", "mollusc"],
    plain: [
      "snail",
      "slug",
      "octopus",
      "squid",
      "bivalve",
      "clam",
      "mussel",
      "limpet",
      "chiton",
    ],
  },
  { key: "anemone", name: "Anemones", taxa: [47797], words: ["anemone"] },
  {
    key: "jellyfish",
    name: "Jellyfish",
    taxa: [48921, 48332, 68095],
    words: ["jellyfish", "jelly"],
  },
  {
    key: "sea-star",
    name: "Sea stars",
    taxa: [47668],
    words: ["starfish"],
    also: ["sea", "star"],
    plain: ["sea star"],
  },
  // Not animals
  {
    key: "mushroom",
    name: "Mushrooms",
    taxa: [47170],
    words: ["mushroom", "fungus", "fungi"],
  },
  { key: "plant", name: "Plants", taxa: [47126], words: ["plant"] },
];

const BY_KEY = new Map(KINDS.map((kind) => [kind.key, kind]));

/** Every noun a plain caption can name, to the kind it's in. */
const BY_NOUN = new Map<string, Kind>();
for (const kind of KINDS)
  for (const noun of [...kind.words, ...(kind.plain ?? [])])
    if (!BY_NOUN.has(noun)) BY_NOUN.set(noun, kind);

/** Pictures and models of animals aren't animals. */
const MADE =
  /\b(inflatable|statue|statues|sculpture|sculptures|mural|murals|painting|paintings|carved|carving|toy|sign|figurine|shaped)\b/i;

/** Where the thing a caption names ends and what it's doing or where it sits begins. */
const HEAD_ENDS =
  /\s(?:on|in|with|over|among|beside|under|above|below|beneath|at|by|near|around|between|beyond|behind|along|across|against|inside|from|through|and|of|to|for|as|up|down|\w+ing)\s/i;

/** The kinds a species is in, by its branch: ids from the root down to itself. */
export function kindsOfTree(tree: readonly number[]): string[] {
  const branch = new Set(tree);
  const self = tree[tree.length - 1];
  return KINDS.filter(
    (kind) =>
      kind.taxa.some((id) => branch.has(id) && !(kind.below && id === self)) &&
      !kind.not?.some((id) => branch.has(id)),
  ).map((kind) => kind.key);
}

/**
 * The kinds a plain caption's animal is in, from its last noun: "A gull with
 * its mouth open" is a gull and a bird. `singular` turns a word into the form
 * the lists above use (find.ts).
 */
export function kindsOfWords(
  what: string,
  singular: (word: string) => string,
): string[] {
  if (MADE.test(what)) return [];
  const head = `${what} `.split(HEAD_ENDS, 1)[0].toLowerCase();
  const words = head.split(/[^a-z]+/).filter(Boolean);
  // "A snake looped", "Four sea lions crowded together"
  while (words.length > 1 && /(?:ed|ly|together)$/.test(words.at(-1)!))
    words.pop();
  const last = singular(words.at(-1) ?? "");
  const kinds: string[] = [];
  let kind = BY_NOUN.get(`${words.at(-2)} ${last}`) ?? BY_NOUN.get(last);
  while (kind) {
    kinds.push(kind.key);
    kind = kind.in ? BY_KEY.get(kind.in) : undefined;
  }
  return kinds;
}

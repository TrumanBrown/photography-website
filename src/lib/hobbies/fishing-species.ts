/**
 * Fish species for the Fishing hobby map (Minnesota + Washington).
 *
 * The single source of truth for fish. Each has its own pixel drawing by the
 * same id (fishing-sprites.ts, cut by scripts/fish-sprites.py), used on the map,
 * in a water's list and beside a photo of the catch.
 *
 * Each note is one fact, an ID tip or a behaviour, checked against Wikipedia
 * in November 2026 (the muskie's nickname against the Minnesota DNR).
 * species-facts.test.ts holds them to the site's copy rules
 * (.github/instructions/site-copy.instructions.md).
 */

export interface FishSpecies {
  id: string;
  common: string;
  /** One fact, shown when the fish is tapped on the map. */
  note: string;
}

export const FISH: FishSpecies[] = [
  // ---- perch family (walleye/sauger) ----
  { id: 'walleye', common: 'Walleye',
    note: "Minnesota's state fish, with big glassy eyes that let it feed in low light." },
  { id: 'sauger', common: 'Sauger',
    note: "Spots on its dorsal fin and no white patch on the bottom of its tail tell it from a walleye." },
  { id: 'yellow-perch', common: 'Yellow perch',
    note: "Six to eight dark bars run down its yellow sides, and walleye and largemouth bass rely on it for food." },

  // ---- bass ----
  { id: 'smallmouth-bass', common: 'Smallmouth bass',
    note: "Old fishing books called it pound for pound the gamest fish that swims, and it does fight hard for its size." },
  { id: 'largemouth-bass', common: 'Largemouth bass',
    note: "Its upper jaw reaches back past the eye, the easiest way to tell it from a smallmouth." },
  { id: 'white-bass', common: 'White bass',
    note: "Thin dark stripes run along its silvery sides, and in spring it heads up tributary streams to spawn." },
  { id: 'rock-bass', common: 'Rock bass',
    note: "Nicknamed goggle-eye for its red eyes, it often hangs around rocky shorelines and under docks." },

  // ---- pike family ----
  { id: 'northern-pike', common: 'Northern pike',
    note: "It has pale spots on a dark body, the opposite of a muskie's dark marks on a light body." },
  { id: 'muskellunge', common: 'Muskellunge',
    note: "Called the fish of 10,000 casts, since you can fish for one all day and never see it." },

  // ---- panfish ----
  { id: 'bluegill', common: 'Bluegill',
    note: "Males scoop out nests side by side in the shallows, as many as 50 together, and chase off anything that comes near." },
  { id: 'black-crappie', common: 'Black crappie',
    note: "Count the spines on its dorsal fin: seven or eight means a black crappie, and five or six a white one." },

  // ---- trout / char ----
  { id: 'lake-trout', common: 'Lake trout',
    note: "The biggest of the char, it has pale spots all over and a deeply forked tail." },
  { id: 'brown-trout', common: 'Brown trout',
    note: "Its black and red spots, often ringed with pale halos, stop short of the tail." },
  { id: 'rainbow-trout', common: 'Rainbow trout',
    note: "A broad reddish stripe runs from its gills to its tail, brightest on breeding males." },
  { id: 'brook-trout', common: 'Brook trout',
    note: "Wormlike markings on its back and orange fins edged in white and black make it easy to pick out." },
  { id: 'cutthroat-trout', common: 'Cutthroat trout',
    note: "Check under its lower jaw for the red slash that gives the cutthroat its name." },
  { id: 'bull-trout', common: 'Bull trout',
    note: "Unlike a brook trout, it has no spots on its dorsal fin, and it's listed as threatened, so let it go." },
  { id: 'steelhead', common: 'Steelhead',
    note: "A rainbow trout that heads out to the ocean, then comes back up the river to spawn." },
  { id: 'mountain-whitefish', common: 'Mountain whitefish',
    note: "Look for a small mouth tucked under the snout, and in fall big schools of them gather to spawn." },

  // ---- salmon ----
  { id: 'chinook-salmon', common: 'Chinook salmon',
    note: "Also called king salmon, it's the biggest Pacific salmon, with a black gum line that sets it apart." },
  { id: 'coho-salmon', common: 'Coho salmon',
    note: "Known as silver salmon, it has bright silver sides at sea and spots only on the upper half of its tail." },
  { id: 'chum-salmon', common: 'Chum salmon',
    note: "Near spawning, purple blotchy streaks show up toward the tail, and males grow a hooked snout and big teeth." },
  { id: 'sockeye-salmon', common: 'Sockeye salmon',
    note: "Sockeye turn bright red with green heads to spawn, and their young spend a year or two in a lake before going to sea." },
  { id: 'pink-salmon', common: 'Pink salmon',
    note: "In Puget Sound rivers they run in odd years, since every pink salmon lives exactly two years." },
  { id: 'kokanee', common: 'Kokanee',
    note: "A sockeye that never goes to sea, it spends its whole life in fresh water and still turns red to spawn." },

  // ---- big / rough fish ----
  { id: 'lake-sturgeon', common: 'Lake sturgeon',
    note: "Lake sturgeon can grow past 7 feet, and some are thought to live 150 years." },
  { id: 'white-sturgeon', common: 'White sturgeon',
    note: "It spends most of its life in the estuaries of big rivers, then swims up into fresh water to spawn." },
  { id: 'channel-catfish', common: 'Channel catfish',
    note: "Taste buds cover its whole body, which helps it find food in dark or muddy water." },
  { id: 'flathead-catfish', common: 'Flathead catfish',
    note: "A broad flat head and a lower jaw that juts past the upper one tell it apart from other catfish." },
  { id: 'burbot', common: 'Burbot',
    note: "The only freshwater member of the cod order, it spawns in mid to late winter, often under the ice." },
  { id: 'northern-pikeminnow', common: 'Northern pikeminnow',
    note: "Young salmon make up a big part of its diet in the Columbia and Snake rivers, so anglers there get paid per fish." },
  { id: 'lingcod', common: 'Lingcod',
    note: "About one in five lingcod has blue-green flesh, and nobody's quite sure why." },
];

export const FISH_BY_ID: Record<string, FishSpecies> = Object.fromEntries(
  FISH.map((f) => [f.id, f]),
);

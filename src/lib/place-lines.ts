/**
 * The line under the title on each place page (/places/<slug>/), by hand. It
 * used to be every session's location joined together, which read like a
 * database ("Shanghai, Nagqu, Tibet, Tibet, Shannan and Shigatse, Tibet").
 * A place with no line here shows only its counts, so a new one needs nothing
 * until there's something to say about it. No session counts: the page prints
 * those itself.
 */
export const PLACE_LINES: Record<string, string> = {
  "central-oregon": "Lava Butte and Smith Rock, in September 2025.",
  china:
    "Shanghai, Zhangjiajie, Tiger Leaping Gorge and Tibet, all in April and May 2026.",
  "costa-rica":
    "One trip, August 28 to September 5, 2026: Arenal, Bijagua, Monteverde, Tortuguero and the Pacific coast.",
  hawaii:
    "All from Kauai, in October 2025: the Napali Coast, the north and south shores and the Koloa forest.",
  iceland:
    "Reykjavik, Bláskógabyggð and the Skógafoss waterfall, in August 2025.",
  norway: "Åndalsnes, Geiranger and the Trollstigen road, in August 2025.",
  oregon:
    "Crater Lake, Mount Hood, Portland and Gods Thumb on the coast, all in the fall of 2025.",
  spain:
    "Tenerife, December 6 to 9, 2026: Teide, Masca Gorge, the Anaga forest and the north coast.",
  washington:
    "Where I live, so about a third of my photos are from here: tide pools on Puget Sound, the Cascades and the shrub-steppe out east.",
};

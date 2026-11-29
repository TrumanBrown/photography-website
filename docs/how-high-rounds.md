# How high: the rounds (data report)

Built 2026-11-28 by `scripts/build-how-high.mjs` from the spots in
`scripts/how-high-spots.json`, which `scripts/how-high-spots.mjs` found.

## Counts

- Daily rotation: 15 spots from 2026-11-28, so 15 days before a repeat. The first 15 are the launch set, unchanged.
- More spots: 6, never used by the daily rotation, so 0 days of ten before a keen player meets a repeat.
- 21 spots in 10 countries; 7 daily and 0 More spots in the US. 115 species, each with one band and one photo everywhere it's used.

| Height (daily)      | Spots |
| ------------------- | ----- |
| below sea level     | 1     |
| 0 to 99 ft          | 2     |
| 100 to 1,999 ft     | 1     |
| 2,000 to 4,999 ft   | 2     |
| 5,000 to 7,999 ft   | 3     |
| 8,000 to 10,999 ft  | 2     |
| 11,000 to 13,999 ft | 3     |
| 14,000 ft and up    | 1     |

| Height (More)       | Spots |
| ------------------- | ----- |
| below sea level     | 0     |
| 0 to 99 ft          | 1     |
| 100 to 1,999 ft     | 3     |
| 2,000 to 4,999 ft   | 1     |
| 5,000 to 7,999 ft   | 1     |
| 8,000 to 10,999 ft  | 0     |
| 11,000 to 13,999 ft | 0     |
| 14,000 ft and up    | 0     |

## Sources

- Spots: Wikidata (CC0) places with a published height (P2044) and an English Wikipedia article: towns and villages, lakes and reservoirs, mountain passes, summits, gardens, observatories, hot springs, huts and ruins.
- Heights: AWS Terrain Tiles (terrarium, zoom 14 at the spot, zoom 13 for the land, zoom 10 for species records).
- Animals: iNaturalist research-grade records, through its API (histogram, species counts, observations).
- Photos: iNaturalist's open-data bucket, CC0, CC BY or CC BY-SA.
- Feet figures: Wikidata claims in feet, US Wikipedia infoboxes that agree with Wikidata within 5 m, and three by hand: Mount Rainier 14,410 ft (National Park Service), Pikes Peak 14,115 ft (Forest Service), Telescope Peak 11,049 ft (National Park Service).

## What the automatic checks turned down

The finder started from 128,352 Wikidata places, kept 24,790 in busy iNaturalist cells whose tiles roughly agreed with their published height, and looked for a high point round 4,600 of them. The builder then turned down 186 spots:

- published height more than 50 m from the tiles: 178
- the high point's published height and the tiles disagree by more than 120 m: 5
- fewer than six animals with two records in the busiest month: 2
- fewer than four of the six bands point near the answer: 1

Every check runs on every build, for every round but the launch set: the published height within 50 m of the tiles, a published 0 refused where the tiles say more than 15 m, the high point within 120 m of the tiles, at least six animals, at least four of the six bands within half their width (and 350 m) of the answer, the spot within 120 m of the middle 80% of the six's own records round it, no species whose shown name carries a word of the spot's name or region, no two spots within 5 km, and the two sets sharing no spot. The tests check the built sets again.

## Photos

130 photos looked at by eye and passed; 61 turned down in all, with why, in `src/lib/hobbies/how-high-photos.json`. Each photo was seen on a numbered contact sheet (30 to a sheet) and its four corners at the medium copy's own size, where a name or a web address sits, with Tesseract OCR on its top and bottom fifths as a pointer.

## Known weak spots

- The targets aren't met. The daily set is the launch fortnight (15 of 120) and More spots has 6 of 400, because iNaturalist's daily cap for this address closed its observation searches to all three builders at 19:30 (taxa still answer). More spots is hidden until its pool reaches 400. The builder resumes from the cache: about 1,086 queued spots have passed the free checks, and at the rate so far (6 of the 9 that got as far as iNaturalist made a round) that's enough for the 505 new rounds the targets need, at roughly 4,000 to 5,000 iNaturalist requests: about half a day's cap, with no other builder on the address.
- New species are measured on one random page of 200 records (the launch set's took two), and a new spot measures at most four species beyond those already in the table, so new rounds lean on species already measured. A species keeps one band everywhere, so a launch species' band comes from its two-page sample.
- US feet figures come from a Wikidata claim in feet, or the English Wikipedia infobox when it agrees with Wikidata within 5 m. Mount Blue Sky reads 14,266 ft from Wikipedia; published surveys put it anywhere from 14,264 to 14,271 ft. Half Dome reads 8,846 ft (Wikipedia, NAVD88). Only Mount Rainier (14,410 ft), Pikes Peak (14,115 ft) and Telescope Peak (11,049 ft) were set by hand from the agency's page.
- Canberra's answer is Wikidata's 1,900 ft, 82 ft above the tiles at its point (the check allows 50 m, 164 ft).
- Regions come from Wikidata's current claims: Bogotá reads "Cundinamarca Department, Colombia", Hong Kong "China", and places in the West Bank read "Palestine". Worth a look before any of those ship.
- None of the six new rounds is below sea level or above 14,000 ft; the set reaches both only through the launch rounds (Furnace Creek, Pikes Peak). The queue has Jericho (−900 ft), Tiberias, the Salton Sea towns and high Andes and Himalaya spots waiting.
- OCR is only a pointer: at a confidence low enough to catch faint watermarks it reads texture as words in about half the photos, so every photo's four corners were looked at by eye instead.
- GBIF's copy of the same records was tried for the bands and rejected: its search order isn't random (a yellow-bellied marmot's first 600 records put its band 500 to 1,000 m low), and its map service refused a dataset filter.

## Audit sample

Only 6 new rounds were built before iNaturalist's cap closed, so the sample is all of them, each with its sources. When the builder finishes, run `node scripts-local/hh-report.mjs` again for a seeded sample of forty.

#### More 1: Melbourne (Victoria, Australia)

- Answer 100 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3141); [Wikidata item](https://www.wikidata.org/wiki/Q3141). Tiles at the spot 89 ft. The six's own records there: 39 to 180 ft (200 records).
- Spot -37.81417, 144.96306; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-37.81417&lng=144.96306&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Doncaster Hill, 390 ft: [source](https://www.wikidata.org/wiki/Q5295502). Land 11 miles either side, west to east.
- Pied currawong (_Strepera graculina_): half its sightings 95 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/8423), [photo](https://www.inaturalist.org/photos/289217058) (CC BY, Grady Duffy).
- Australian painted lady (_Vanessa kershawi_): half its sightings 174 to 1,253 ft. [Taxon](https://www.inaturalist.org/taxa/197077), [photo](https://www.inaturalist.org/photos/48725602) (CC BY, Jacqui Geux).
- Red wattlebird (_Anthochaera carunculata_): half its sightings 59 to 820 ft. [Taxon](https://www.inaturalist.org/taxa/12622), [photo](https://www.inaturalist.org/photos/306369713) (CC BY, Svend Hansen).
- Australian wood duck (_Chenonetta jubata_): half its sightings 72 to 646 ft. [Taxon](https://www.inaturalist.org/taxa/7176), [photo](https://www.inaturalist.org/photos/90083208) (CC0, no rights reserved).
- Magpie-lark (_Grallina cyanoleuca_): half its sightings 39 to 571 ft. [Taxon](https://www.inaturalist.org/taxa/8583), [photo](https://www.inaturalist.org/photos/327577276) (CC BY, Thomas Jaeger).
- Pacific black duck (_Anas superciliosa_): half its sightings 36 to 413 ft. [Taxon](https://www.inaturalist.org/taxa/6987), [photo](https://www.inaturalist.org/photos/84477371) (CC BY, Tim).

#### More 2: Cairns (Queensland, Australia)

- Answer 20 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q189133); [Wikidata item](https://www.wikidata.org/wiki/Q189133). Tiles at the spot 23 ft. The six's own records there: 7 to 30 ft (200 records).
- Spot -16.92556, 145.77528; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-16.92556&lng=145.77528&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Walshs Pyramid, 3,020 ft: [source](https://www.wikidata.org/wiki/Q7963854). Land 17 miles either side, north to south.
- Peaceful dove (_Geopelia placida_): half its sightings 46 to 564 ft. [Taxon](https://www.inaturalist.org/taxa/3603), [photo](https://www.inaturalist.org/photos/380468191) (CC BY, patrickkavanagh).
- Nankeen night heron (_Nycticorax caledonicus_): half its sightings 23 to 266 ft. [Taxon](https://www.inaturalist.org/taxa/4988), [photo](https://www.inaturalist.org/photos/709429897) (CC0, no rights reserved).
- Sacred kingfisher (_Todiramphus sanctus_): half its sightings 23 to 259 ft. [Taxon](https://www.inaturalist.org/taxa/2464), [photo](https://www.inaturalist.org/photos/465363188) (CC BY, Saryu Mae 前 朝琉).
- Australian ibis (_Threskiornis molucca_): half its sightings 26 to 233 ft. [Taxon](https://www.inaturalist.org/taxa/3740), [photo](https://www.inaturalist.org/photos/101675446) (CC BY, Tim).
- Bush stone-curlew (_Burhinus grallarius_): half its sightings 36 to 230 ft. [Taxon](https://www.inaturalist.org/taxa/4925), [photo](https://www.inaturalist.org/photos/456736135) (CC BY, prossington).
- Australian pelican (_Pelecanus conspicillatus_): half its sightings 10 to 167 ft. [Taxon](https://www.inaturalist.org/taxa/4326), [photo](https://www.inaturalist.org/photos/263627725) (CC BY-SA, Toby Hudson).

#### More 3: Canberra (Australian Capital Territory, Australia)

- Answer 1,900 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3114); [Wikidata item](https://www.wikidata.org/wiki/Q3114). Tiles at the spot 1,818 ft. The six's own records there: 1,837 to 1,893 ft (200 records).
- Spot -35.29306, 149.12694; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-35.29306&lng=149.12694&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Gibraltar Peak (Canberra), 3,410 ft: [source](https://www.wikidata.org/wiki/Q8537027). Land 18 miles either side, southwest to northeast.
- Crimson rosella (_Platycercus elegans_): half its sightings 266 to 1,903 ft. [Taxon](https://www.inaturalist.org/taxa/18921), [photo](https://www.inaturalist.org/photos/159068173) (CC BY, patrickkavanagh).
- Pied currawong (_Strepera graculina_): half its sightings 95 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/8423), [photo](https://www.inaturalist.org/photos/289217058) (CC BY, Grady Duffy).
- White-winged chough (_Corcorax melanorhamphos_): half its sightings 305 to 1,371 ft. [Taxon](https://www.inaturalist.org/taxa/8658), [photo](https://www.inaturalist.org/photos/338960259) (CC BY, ttsquid).
- Bogong moth (_Agrotis infusa_): half its sightings 118 to 1,047 ft. [Taxon](https://www.inaturalist.org/taxa/200008), [photo](https://www.inaturalist.org/photos/229178) (CC BY, Donald Hobern).
- Sulphur-crested cockatoo (_Cacatua galerita_): half its sightings 79 to 774 ft. [Taxon](https://www.inaturalist.org/taxa/116834), [photo](https://www.inaturalist.org/photos/248913955) (CC BY-SA, Hyme852052).
- Australian wood duck (_Chenonetta jubata_): half its sightings 72 to 646 ft. [Taxon](https://www.inaturalist.org/taxa/7176), [photo](https://www.inaturalist.org/photos/90083208) (CC0, no rights reserved).

#### More 4: Mexico City (Mexico)

- Answer 7,350 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1489); [Wikidata item](https://www.wikidata.org/wiki/Q1489). Tiles at the spot 7,359 ft. The six's own records there: 7,352 to 7,398 ft (183 records).
- Spot 19.35377, -99.13589; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=19.35377&lng=-99.13589&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Ajusco, 12,910 ft: [source](https://www.wikidata.org/wiki/Q3505665). Land 15 miles either side, southwest to northeast.
- Rufous-backed robin (_Turdus rufopalliatus_): half its sightings 174 to 6,115 ft. [Taxon](https://www.inaturalist.org/taxa/12714), [photo](https://www.inaturalist.org/photos/1633772) (CC BY-SA, Gonzalo Zepeda Martínez).
- Inca dove (_Columbina inca_): half its sightings 220 to 5,958 ft. [Taxon](https://www.inaturalist.org/taxa/3544), [photo](https://www.inaturalist.org/photos/2921925) (CC BY-SA, Gonzalo Zepeda Martínez).
- Bronzed cowbird (_Molothrus aeneus_): half its sightings 62 to 5,164 ft. [Taxon](https://www.inaturalist.org/taxa/10369), [photo](https://www.inaturalist.org/photos/34629908) (CC BY, Adrianh M. Orozco).
- Cinnamon-rumped seedeater (_Sporophila torqueola_): half its sightings 2,129 to 6,506 ft. [Taxon](https://www.inaturalist.org/taxa/893705), [photo](https://www.inaturalist.org/photos/32072303) (CC BY, Francisco Farriols Sarabia).
- Mexican duck (_Anas diazi_): half its sightings 3,681 to 7,133 ft. [Taxon](https://www.inaturalist.org/taxa/827372), [photo](https://www.inaturalist.org/photos/714270685) (CC0, no rights reserved).
- Berylline hummingbird (_Saucerottia beryllina_): half its sightings 4,117 to 7,425 ft. [Taxon](https://www.inaturalist.org/taxa/1289657), [photo](https://www.inaturalist.org/photos/13159160) (CC BY-SA, Amado Demesa).

#### More 5: Graz (Styria, Austria)

- Answer 1,160 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q13298); [Wikidata item](https://www.wikidata.org/wiki/Q13298). Tiles at the spot 1,148 ft. The six's own records there: 1,224 to 1,240 ft (200 records).
- Spot 47.07083, 15.43861; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.07083&lng=15.43861&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Schöckl, 4,740 ft: [source](https://www.wikidata.org/wiki/Q1750156). Land 11 miles either side, south to north.
- Heart and dart (_Agrotis exclamationis_): half its sightings 197 to 1,371 ft. [Taxon](https://www.inaturalist.org/taxa/132887), [photo](https://www.inaturalist.org/photos/313957994) (CC BY, SteveM4560).
- European tree frog (_Hyla arborea_): half its sightings 308 to 1,191 ft. [Taxon](https://www.inaturalist.org/taxa/424147), [photo](https://www.inaturalist.org/photos/498069278) (CC BY, Matteo Bellucci).
- Lesser stag beetle (_Dorcus parallelipipedus_): half its sightings 154 to 906 ft. [Taxon](https://www.inaturalist.org/taxa/123920), [photo](https://www.inaturalist.org/photos/500022866) (CC BY, Michal Maňas).
- Box tree moth (_Cydalima perspectalis_): half its sightings 118 to 830 ft. [Taxon](https://www.inaturalist.org/taxa/325295), [photo](https://www.inaturalist.org/photos/235190177) (CC BY, nbasargin).
- Brown marmorated stink bug (_Halyomorpha halys_): half its sightings 256 to 909 ft. [Taxon](https://www.inaturalist.org/taxa/81923), [photo](https://www.inaturalist.org/photos/325725647) (CC BY, Kimberly).
- Brown chafer (_Serica brunnea_): half its sightings 62 to 531 ft. [Taxon](https://www.inaturalist.org/taxa/358356), [photo](https://www.inaturalist.org/photos/543509636) (CC BY, Cameron Wilkins).

#### More 6: Mount Dandenong (Dandenong Ranges National Park, Australia)

- Answer 2,040 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q16895478); [Wikidata item](https://www.wikidata.org/wiki/Q16895478). Tiles at the spot 2,054 ft. The six's own records there: 623 to 1,906 ft (120 records).
- Spot -37.82716, 145.35282; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-37.82716&lng=145.35282&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Donna Buang, 4,100 ft: [source](https://www.wikidata.org/wiki/Q6920465). Land 23 miles either side, southwest to northeast.
- Crimson rosella (_Platycercus elegans_): half its sightings 266 to 1,903 ft. [Taxon](https://www.inaturalist.org/taxa/18921), [photo](https://www.inaturalist.org/photos/159068173) (CC BY, patrickkavanagh).
- Pied currawong (_Strepera graculina_): half its sightings 95 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/8423), [photo](https://www.inaturalist.org/photos/289217058) (CC BY, Grady Duffy).
- Australian king parrot (_Alisterus scapularis_): half its sightings 171 to 1,509 ft. [Taxon](https://www.inaturalist.org/taxa/19196), [photo](https://www.inaturalist.org/photos/159013875) (CC BY-SA, Andy).
- Eastern yellow robin (_Eopsaltria australis_): half its sightings 105 to 1,371 ft. [Taxon](https://www.inaturalist.org/taxa/14153), [photo](https://www.inaturalist.org/photos/49040451) (CC BY, Andrew Allen).
- Grey fantail (_Rhipidura albiscapa_): half its sightings 79 to 1,188 ft. [Taxon](https://www.inaturalist.org/taxa/144737), [photo](https://www.inaturalist.org/photos/430574481) (CC BY, Elspeth Swan).
- Laughing kookaburra (_Dacelo novaeguineae_): half its sightings 98 to 912 ft. [Taxon](https://www.inaturalist.org/taxa/2413), [photo](https://www.inaturalist.org/photos/575470703) (CC BY-SA, Emanuele Santarelli).

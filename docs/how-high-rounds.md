# How high: the rounds (data report)

Built 2026-11-29 by `scripts/build-how-high.mjs` from the spots in
`scripts/how-high-spots.json`, which `scripts/how-high-spots.mjs` found.

## Counts

- Daily rotation: 15 spots from 2026-11-28, so 15 days before a repeat. The first 15 are the launch set, unchanged.
- More spots: 49, never used by the daily rotation, so 4 days of ten before a keen player meets a repeat.
- 64 spots in 13 countries; 7 daily and 25 More spots in the US. 287 species, each with one band and one photo everywhere it's used.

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
| 0 to 99 ft          | 11    |
| 100 to 1,999 ft     | 10    |
| 2,000 to 4,999 ft   | 13    |
| 5,000 to 7,999 ft   | 11    |
| 8,000 to 10,999 ft  | 2     |
| 11,000 to 13,999 ft | 2     |
| 14,000 ft and up    | 0     |

## Sources

- Spots: Wikidata (CC0) places with a published height (P2044) and an English Wikipedia article: towns and villages, lakes and reservoirs, mountain passes, summits, gardens, observatories, hot springs, huts and ruins.
- Heights: AWS Terrain Tiles (terrarium, zoom 14 at the spot, zoom 13 for the land, zoom 10 for species records).
- Animals: iNaturalist research-grade records. The launch set and the first six More spots came through its API; the 43 new More spots came from iNaturalist's own open-data release (the 2026-11-27 copy in DuckDB): one scan for every record within 2 km of each queued spot, and a random 200 of each species' records worldwide for its band. Names and lead photos still came from the API, thirty taxa a request.
- Photos: iNaturalist's open-data bucket, CC0, CC BY or CC BY-SA.
- Feet figures: Wikidata claims in feet, US Wikipedia infoboxes that agree with Wikidata within 5 m, and three by hand: Mount Rainier 14,410 ft (National Park Service), Pikes Peak 14,115 ft (Forest Service), Telescope Peak 11,049 ft (National Park Service).

## What the automatic checks turned down

The finder started from 128,352 Wikidata places, kept 24,790 in busy iNaturalist cells whose tiles roughly agreed with their published height, and looked for a high point round 4,600 of them. The builder then turned down 706 spots:

- fewer than six animals with two records in the busiest month: 239
- fewer than four of the six bands point near the answer: 236
- published height more than 50 m from the tiles: 178
- the six's own records sit well above or below the spot: 36
- no records within 2 km in the local copy: 6
- no usable photo: 6
- the high point's published height and the tiles disagree by more than 120 m: 5

Every check runs on every build, for every round but the launch set: the published height within 50 m of the tiles, a published 0 refused where the tiles say more than 15 m, the high point within 120 m of the tiles, at least six animals, at least four of the six bands within half their width (and 350 m) of the answer, the spot within 120 m of the middle 80% of the six's own records round it, no species whose shown name carries a word of the spot's name or region, no two spots within 5 km, and the two sets sharing no spot. The tests check the built sets again.

## Photos

1242 photos looked at by eye and passed; 669 turned down in all, with why, in `src/lib/hobbies/how-high-photos.json`. Each photo was seen on a numbered contact sheet (30 to a sheet for the launch set, 12 to a sheet at 500 px for the new ones) and its four corners at the medium copy's own size, where a name or a web address sits, with Tesseract OCR on its top and bottom fifths as a pointer.

## Known weak spots

- The targets aren't met. The daily set is still the launch fortnight (15 of 120) and More spots has 49 of 400. The local build on 2026-11-29 made 565 More spots in about 25 minutes with about 880 requests to iNaturalist and Wikidata together (no 429s), but each new spot brings about four new species whose photos need a look by eye, and only 251 spots had six photos that passed by the 75-minute cap (1,242 passed and 669 turned down so far, with 155 more fetched and not yet looked at). Of those 251, only 3 are above 10,000 ft, and the test wants more than 8% of a set of 50 or more up there, so 49 are committed and the other 202 wait in the cache (`local/more-checked-251.json`). High spots mostly fail for too few animals: the open-data copy holds only records with an open photo, and 103 high spots that failed locally were tried again through the API with the same result for most. No daily spots were picked from the pool yet, for the same reason: a daily share needs high rounds too.
- Open photos are weak for insects and birds: galls, leaf mines, caterpillars and hands stand in for many insects, and many bird photos are specks. About 40% of the open photos looked at were turned down, which is what limits the pool now, more than iNaturalist's API.
- New species are measured on one random page of 200 records (the launch set's took two), and a new spot measures at most four species beyond those already in the table, so new rounds lean on species already measured. A species keeps one band everywhere, so a launch species' band comes from its two-page sample.
- US feet figures come from a Wikidata claim in feet, or the English Wikipedia infobox when it agrees with Wikidata within 5 m. Mount Blue Sky reads 14,266 ft from Wikipedia; published surveys put it anywhere from 14,264 to 14,271 ft. Half Dome reads 8,846 ft (Wikipedia, NAVD88). Only Mount Rainier (14,410 ft), Pikes Peak (14,115 ft) and Telescope Peak (11,049 ft) were set by hand from the agency's page.
- Canberra's answer is Wikidata's 1,900 ft, 82 ft above the tiles at its point (the check allows 50 m, 164 ft).
- Regions come from Wikidata's current claims: Bogotá reads "Cundinamarca Department, Colombia", Hong Kong "China", and places in the West Bank read "Palestine". Worth a look before any of those ship.
- None of the six new rounds is below sea level or above 14,000 ft; the set reaches both only through the launch rounds (Furnace Creek, Pikes Peak). The queue has Jericho (−900 ft), Tiberias, the Salton Sea towns and high Andes and Himalaya spots waiting.
- OCR is only a pointer: at a confidence low enough to catch faint watermarks it reads texture as words in about half the photos, so every photo's four corners were looked at by eye instead.
- GBIF's copy of the same records was tried for the bands and rejected: its search order isn't random (a yellow-bellied marmot's first 600 records put its band 500 to 1,000 m low), and its map service refused a dataset filter.

## Audit sample

Forty rounds drawn at random (seed 20261128) from the new daily rounds and More spots, each with its sources.

#### More 1: Berkeley (California)

- Answer 171 ft (published in feet): [source](https://en.wikipedia.org/wiki/Berkeley%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q484678). Tiles at the spot 187 ft. The six's own records there: 157 to 384 ft (541 records).
- Spot 37.87028, -122.26806; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.87028&lng=-122.26806&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Grizzly Peak, 1,758 ft: [source](https://www.wikidata.org/wiki/Q5609806). Land 5 miles either side, southwest to northeast.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Dark-eyed junco (_Junco hyemalis_): half its sightings 194 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/10094), [photo](https://www.inaturalist.org/photos/1578798) (CC BY, Laura Clark).
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas).
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark).
- American crow (_Corvus brachyrhynchos_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/8021), [photo](https://www.inaturalist.org/photos/1554528) (CC BY, Laura Clark).
- Noble false widow (_Steatoda nobilis_): half its sightings 89 to 384 ft. [Taxon](https://www.inaturalist.org/taxa/366894), [photo](https://www.inaturalist.org/photos/10880398) (CC BY, Bob Miller).

#### More 2: Palo Alto (California)

- Answer 30 ft (published in feet): [source](https://www.wikidata.org/wiki/Q47265); [Wikidata item](https://www.wikidata.org/wiki/Q47265). Tiles at the spot 62 ft. The six's own records there: 36 to 79 ft (229 records).
- Spot 37.44444, -122.16; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.44444&lng=-122.16&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Black Mountain, 2,812 ft: [source](https://www.wikidata.org/wiki/Q4921338). Land 11 miles either side, north to south.
- Acorn woodpecker (_Melanerpes formicivorus_): half its sightings 430 to 4,836 ft. [Taxon](https://www.inaturalist.org/taxa/18209), [photo](https://www.inaturalist.org/photos/3085) (CC BY, Dmitry Mozzherin).
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard).
- Dark-eyed junco (_Junco hyemalis_): half its sightings 194 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/10094), [photo](https://www.inaturalist.org/photos/1578798) (CC BY, Laura Clark).
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson).
- Large milkweed bug (_Oncopeltus fasciatus_): half its sightings 177 to 863 ft. [Taxon](https://www.inaturalist.org/taxa/55556), [photo](https://www.inaturalist.org/photos/5873797) (CC BY, Katja Schulz).
- Eastern gray squirrel (_Sciurus carolinensis_): half its sightings 118 to 663 ft. [Taxon](https://www.inaturalist.org/taxa/46017), [photo](https://www.inaturalist.org/photos/22144449) (CC BY-SA, Diliff).

#### More 3: Huntington Beach (California)

- Answer 39 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5917); [Wikidata item](https://www.wikidata.org/wiki/Q5917). Tiles at the spot 43 ft. The six's own records there: 0 to 23 ft (337 records).
- Spot 33.69278, -117.99972; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.69278&lng=-117.99972&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Signal Peak, 1,168 ft: [source](https://www.wikidata.org/wiki/Q7512690). Land 15 miles either side, northwest to southeast.
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark).
- Townsend's warbler (_Setophaga townsendi_): half its sightings 102 to 4,770 ft. [Taxon](https://www.inaturalist.org/taxa/145255), [photo](https://www.inaturalist.org/photos/79147739) (CC BY, Juli Mallett).
- Pin-tailed whydah (_Vidua macroura_): half its sightings 112 to 2,894 ft. [Taxon](https://www.inaturalist.org/taxa/14011), [photo](https://www.inaturalist.org/photos/129793503) (CC BY, James M. Maley).
- Northern yellow warbler (_Setophaga aestiva_): half its sightings 121 to 1,512 ft. [Taxon](https://www.inaturalist.org/taxa/1188207), [photo](https://www.inaturalist.org/photos/36483172) (CC BY, Ana Ka'ahanui).
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark).
- Gulf fritillary (_Dione vanillae_): half its sightings 46 to 663 ft. [Taxon](https://www.inaturalist.org/taxa/49150), [photo](https://www.inaturalist.org/photos/1985546) (CC BY, Laura Clark).

#### More 5: La Jolla (California)

- Answer 100 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q840668); [Wikidata item](https://www.wikidata.org/wiki/Q840668). Tiles at the spot 89 ft. The six's own records there: 3 to 36 ft (1769 records).
- Spot 32.84, -117.27694; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.84&lng=-117.27694&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cowles Mountain, 1,593 ft: [source](https://en.wikipedia.org/wiki/Cowles_Mountain). Land 17 miles either side, west to east.
- Western gull (_Larus occidentalis_): half its sightings 0 to 30 ft. [Taxon](https://www.inaturalist.org/taxa/4345), [photo](https://www.inaturalist.org/photos/596948) (CC BY, Justin).
- Brandt's cormorant (_Urile penicillatus_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/1289607), [photo](https://www.inaturalist.org/photos/13020829) (CC0, Andy Kleinhesselink).
- Spotted dorid (_Triopha maculata_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/47110), [photo](https://www.inaturalist.org/photos/66753) (CC BY, Ken-ichi Ueda).
- Brown pelican (_Pelecanus occidentalis_): half its sightings 0 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/4328), [photo](https://www.inaturalist.org/photos/420145) (CC BY, Jon Sullivan).
- Heermann's gull (_Larus heermanni_): half its sightings 3 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/4353), [photo](https://www.inaturalist.org/photos/81357593) (CC BY, David Batchelor).
- Harbor seal (_Phoca vitulina_): half its sightings 0 to 13 ft. [Taxon](https://www.inaturalist.org/taxa/41708), [photo](https://www.inaturalist.org/photos/11376260) (CC0, Alan Kneidel).

#### More 6: Coronado (California)

- Answer 16 ft (published in feet): [source](https://en.wikipedia.org/wiki/Coronado%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q828753). Tiles at the spot 3 ft. The six's own records there: 0 to 13 ft (108 records).
- Spot 32.67806, -117.1725; December; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.67806&lng=-117.1725&radius=2&month=12&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Miguel Mountain, 2,569 ft: [source](https://en.wikipedia.org/wiki/San_Miguel_Mountain). Land 16 miles either side, west to east.
- Black phoebe (_Sayornis nigricans_): half its sightings 92 to 2,316 ft. [Taxon](https://www.inaturalist.org/taxa/17013), [photo](https://www.inaturalist.org/photos/18408540) (CC0, Andy Kleinhesselink).
- Western gull (_Larus occidentalis_): half its sightings 0 to 30 ft. [Taxon](https://www.inaturalist.org/taxa/4345), [photo](https://www.inaturalist.org/photos/596948) (CC BY, Justin).
- Wavy turban (_Megastraea undosa_): half its sightings 3 to 33 ft. [Taxon](https://www.inaturalist.org/taxa/121180), [photo](https://www.inaturalist.org/photos/359908282) (CC BY-SA, Shellnut).
- Surf scoter (_Melanitta perspicillata_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/7036), [photo](https://www.inaturalist.org/photos/102932108) (CC BY, Daniel Levitis).
- Marbled godwit (_Limosa fedoa_): half its sightings 3 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/3954), [photo](https://www.inaturalist.org/photos/47775922) (CC0, Anne Parsons).
- Black turnstone (_Arenaria melanocephala_): half its sightings 0 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/3941), [photo](https://www.inaturalist.org/photos/51330167) (CC BY, Dan Johnson).

#### More 7: El Cajon (California)

- Answer 433 ft (published in feet): [source](https://www.wikidata.org/wiki/Q369947); [Wikidata item](https://www.wikidata.org/wiki/Q369947). Tiles at the spot 433 ft. The six's own records there: 430 to 469 ft (31 records).
- Spot 32.79833, -116.96; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.79833&lng=-116.96&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Viejas Mountain, 4,189 ft: [source](https://www.wikidata.org/wiki/Q7928264). Land 17 miles either side, west to east.
- White-lined sphinx (_Hyles lineata_): half its sightings 512 to 3,944 ft. [Taxon](https://www.inaturalist.org/taxa/49348), [photo](https://www.inaturalist.org/photos/280598) (CC BY, John Hibbard).
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark).
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard).
- Southern alligator lizard (_Elgaria multicarinata_): half its sightings 171 to 1,096 ft. [Taxon](https://www.inaturalist.org/taxa/32055), [photo](https://www.inaturalist.org/photos/6926027) (CC BY, Alex Abair).
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas).
- American crow (_Corvus brachyrhynchos_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/8021), [photo](https://www.inaturalist.org/photos/1554528) (CC BY, Laura Clark).

#### More 8: Coslada (Community of Madrid, Spain)

- Answer 2,040 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q164197); [Wikidata item](https://www.wikidata.org/wiki/Q164197). Tiles at the spot 2,064 ft. The six's own records there: 2,031 to 2,192 ft (50 records).
- Spot 40.42611, -3.565; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.42611&lng=-3.565&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro Almodóvar, 2,390 ft: [source](https://www.wikidata.org/wiki/Q24003581). Land 5 miles either side, southwest to northeast.
- Heliotaurus ruficollis (_Heliotaurus ruficollis_): half its sightings 203 to 2,014 ft. [Taxon](https://www.inaturalist.org/taxa/355985), [photo](https://www.inaturalist.org/photos/282235405) (CC0, Paulo Caseirito).
- Cercopis intermedia (_Cercopis intermedia_): half its sightings 220 to 1,703 ft. [Taxon](https://www.inaturalist.org/taxa/323017), [photo](https://www.inaturalist.org/photos/102767211) (CC0, no rights reserved, uploaded by Simon Oliver).
- Natterjack toad (_Epidalea calamita_): half its sightings 95 to 1,522 ft. [Taxon](https://www.inaturalist.org/taxa/65450), [photo](https://www.inaturalist.org/photos/123674537) (CC BY, euqirneto).
- Painted lady (_Vanessa cardui_): half its sightings 171 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/48548), [photo](https://www.inaturalist.org/photos/225355906) (CC BY, L.J. Lamera).
- Libelloides ictericus (_Libelloides ictericus_): half its sightings 154 to 1,490 ft. [Taxon](https://www.inaturalist.org/taxa/451251), [photo](https://www.inaturalist.org/photos/657435402) (CC BY, Sheelagh Halsey).
- Gorse orbweaver (_Agalenatea redii_): half its sightings 213 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/121779), [photo](https://www.inaturalist.org/photos/38578441) (CC BY-SA, Kudaibergen Amirekul).

#### More 9: Valencia (Valencian Community, Spain)

- Answer 50 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q8818); [Wikidata item](https://www.wikidata.org/wiki/Q8818). Tiles at the spot 75 ft. The six's own records there: 69 to 95 ft (582 records).
- Spot 39.47, -0.37639; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.47&lng=-0.37639&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mola de Segart, 1,850 ft: [source](https://www.wikidata.org/wiki/Q11937202). Land 17 miles either side, north to south.
- Orange-winged dropwing (_Trithemis kirbyi_): half its sightings 367 to 3,140 ft. [Taxon](https://www.inaturalist.org/taxa/114485), [photo](https://www.inaturalist.org/photos/55112031) (CC BY, Sunčana Bradley).
- Vestal (_Rhodometra sacraria_): half its sightings 151 to 1,742 ft. [Taxon](https://www.inaturalist.org/taxa/116380), [photo](https://www.inaturalist.org/photos/2580861) (CC BY-SA, Hectonichus).
- Sesame leafroller (_Antigastra catalaunalis_): half its sightings 85 to 1,421 ft. [Taxon](https://www.inaturalist.org/taxa/52041), [photo](https://www.inaturalist.org/photos/559799371) (CC BY, Cenaida).
- Epaulet skimmer (_Orthetrum chrysostigma_): half its sightings 154 to 1,394 ft. [Taxon](https://www.inaturalist.org/taxa/107953), [photo](https://www.inaturalist.org/photos/12506204) (CC BY, Andre Hosper).
- Hawaiian beet webworm moth (_Spoladea recurvalis_): half its sightings 59 to 1,155 ft. [Taxon](https://www.inaturalist.org/taxa/52043), [photo](https://www.inaturalist.org/photos/5350445) (CC BY, Laura Gaudette).
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa).

#### More 10: Gempen (Canton of Solothurn, Switzerland)

- Answer 2,220 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q66542); [Wikidata item](https://www.wikidata.org/wiki/Q66542). Tiles at the spot 2,231 ft. The six's own records there: 2,228 to 2,352 ft (16 records).
- Spot 47.47639, 7.65972; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.47639&lng=7.65972&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Vogelberg, 3,950 ft: [source](https://www.wikidata.org/wiki/Q7939381). Land 9 miles either side, north to south.
- Red pine longhorn beetle (_Stictoleptura rubra_): half its sightings 164 to 1,860 ft. [Taxon](https://www.inaturalist.org/taxa/53258), [photo](https://www.inaturalist.org/photos/85516918) (CC BY, Cilla Moerman).
- Sooty copper (_Lycaena tityrus_): half its sightings 305 to 1,982 ft. [Taxon](https://www.inaturalist.org/taxa/154654), [photo](https://www.inaturalist.org/photos/230617131) (CC BY, Peter Brastow).
- Dark bush-cricket (_Pholidoptera griseoaptera_): half its sightings 236 to 1,378 ft. [Taxon](https://www.inaturalist.org/taxa/55359), [photo](https://www.inaturalist.org/photos/24405451) (CC BY, Barry Walter).
- Chrysolina varians (_Chrysolina varians_): half its sightings 289 to 1,325 ft. [Taxon](https://www.inaturalist.org/taxa/322390), [photo](https://www.inaturalist.org/photos/693312423) (CC BY, ajott).
- Meadow brown (_Maniola jurtina_): half its sightings 184 to 1,096 ft. [Taxon](https://www.inaturalist.org/taxa/55653), [photo](https://www.inaturalist.org/photos/11949015) (CC BY, Frank Sengpiel).
- European rose chafer (_Cetonia aurata_): half its sightings 269 to 1,086 ft. [Taxon](https://www.inaturalist.org/taxa/52402), [photo](https://www.inaturalist.org/photos/4959774) (CC BY, Jason Grant).

#### More 11: Lafayette (Colorado)

- Answer 5,210 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q9019841); [Wikidata item](https://www.wikidata.org/wiki/Q9019841). Tiles at the spot 5,269 ft. The six's own records there: 5,269 to 5,335 ft (102 records).
- Spot 39.99492, -105.09974; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.99492&lng=-105.09974&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Bear Peak, 8,459 ft: [source](https://www.wikidata.org/wiki/Q4876523). Land 13 miles either side, west to east.
- Black-chinned hummingbird (_Archilochus alexandri_): half its sightings 830 to 4,984 ft. [Taxon](https://www.inaturalist.org/taxa/6433), [photo](https://www.inaturalist.org/photos/14407912) (CC BY, Laura Clark).
- Red-femured milkweed borer (_Tetraopes femoratus_): half its sightings 1,398 to 5,043 ft. [Taxon](https://www.inaturalist.org/taxa/209338), [photo](https://www.inaturalist.org/photos/570312781) (CC BY, Catherine C. Galley).
- Swainson's hawk (_Buteo swainsoni_): half its sightings 591 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/5196), [photo](https://www.inaturalist.org/photos/10767538) (CC BY, Charles Swift).
- Band-winged meadowhawk (_Sympetrum semicinctum_): half its sightings 636 to 4,150 ft. [Taxon](https://www.inaturalist.org/taxa/113526), [photo](https://www.inaturalist.org/photos/49986039) (CC BY, Ben Armstrong).
- Woodhouse's toad (_Anaxyrus woodhousii_): half its sightings 1,263 to 4,728 ft. [Taxon](https://www.inaturalist.org/taxa/64989), [photo](https://www.inaturalist.org/photos/11915662) (CC BY, Katja Schulz).
- Four-spotted moth (_Tyta luctuosa_): half its sightings 351 to 1,719 ft. [Taxon](https://www.inaturalist.org/taxa/335065), [photo](https://www.inaturalist.org/photos/40843451) (CC BY, Charles Swift).

#### More 12: Fort Collins (Colorado)

- Answer 4,997 ft (published in feet): [source](https://en.wikipedia.org/wiki/Fort_Collins%2C_Colorado); [Wikidata item](https://www.wikidata.org/wiki/Q490732). Tiles at the spot 5,010 ft. The six's own records there: 4,990 to 5,010 ft (187 records).
- Spot 40.56667, -105.08333; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.56667&lng=-105.08333&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Horsetooth Mountain, 7,259 ft: [source](https://www.wikidata.org/wiki/Q8518702). Land 8 miles either side, west to east.
- Woodhouse's toad (_Anaxyrus woodhousii_): half its sightings 1,263 to 4,728 ft. [Taxon](https://www.inaturalist.org/taxa/64989), [photo](https://www.inaturalist.org/photos/11915662) (CC BY, Katja Schulz).
- Hunt's bumble bee (_Bombus huntii_): half its sightings 2,808 to 6,240 ft. [Taxon](https://www.inaturalist.org/taxa/154043), [photo](https://www.inaturalist.org/photos/584353637) (CC BY, Trevor Reeves).
- Two-tailed swallowtail (_Papilio multicaudata_): half its sightings 4,262 to 7,037 ft. [Taxon](https://www.inaturalist.org/taxa/68263), [photo](https://www.inaturalist.org/photos/139662065) (CC0, Robbie Hannawacker).
- Taxiles skipper (_Lon taxiles_): half its sightings 5,541 to 7,927 ft. [Taxon](https://www.inaturalist.org/taxa/1081330), [photo](https://www.inaturalist.org/photos/144013307) (CC0, Robbie Hannawacker).
- Punctured tiger beetle (_Cicindelidia punctulata_): half its sightings 256 to 1,969 ft. [Taxon](https://www.inaturalist.org/taxa/1643817), [photo](https://www.inaturalist.org/photos/97638213) (CC BY, Catherine C. Galley).
- Four-spotted moth (_Tyta luctuosa_): half its sightings 351 to 1,719 ft. [Taxon](https://www.inaturalist.org/taxa/335065), [photo](https://www.inaturalist.org/photos/40843451) (CC BY, Charles Swift).

#### More 13: Denver (Colorado)

- Answer 5,280 ft (published in feet): [source](https://en.wikipedia.org/wiki/Denver); [Wikidata item](https://www.wikidata.org/wiki/Q16554). Tiles at the spot 5,279 ft. The six's own records there: 5,207 to 5,384 ft (33 records).
- Spot 39.73917, -104.98472; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.73917&lng=-104.98472&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Morrison, 7,881 ft: [source](https://www.wikidata.org/wiki/Q14684999). Land 16 miles either side, west to east.
- Great spreadwing (_Archilestes grandis_): half its sightings 778 to 4,774 ft. [Taxon](https://www.inaturalist.org/taxa/94513), [photo](https://www.inaturalist.org/photos/1146951) (CC BY, Ken-ichi Ueda).
- Hunt's bumble bee (_Bombus huntii_): half its sightings 2,808 to 6,240 ft. [Taxon](https://www.inaturalist.org/taxa/154043), [photo](https://www.inaturalist.org/photos/584353637) (CC BY, Trevor Reeves).
- Western kingbird (_Tyrannus verticalis_): half its sightings 459 to 3,701 ft. [Taxon](https://www.inaturalist.org/taxa/16791), [photo](https://www.inaturalist.org/photos/123007) (CC BY-SA, Bill Bouton).
- Two-tailed swallowtail (_Papilio multicaudata_): half its sightings 4,262 to 7,037 ft. [Taxon](https://www.inaturalist.org/taxa/68263), [photo](https://www.inaturalist.org/photos/139662065) (CC0, Robbie Hannawacker).
- Black-tailed prairie dog (_Cynomys ludovicianus_): half its sightings 2,874 to 5,299 ft. [Taxon](https://www.inaturalist.org/taxa/46179), [photo](https://www.inaturalist.org/photos/7688931) (CC BY-SA, Meghan Cassidy).
- Plains forktail (_Ischnura damula_): half its sightings 4,524 to 6,775 ft. [Taxon](https://www.inaturalist.org/taxa/103483), [photo](https://www.inaturalist.org/photos/421085963) (CC0, Robbie Hannawacker).

#### More 14: Romagnese (Lombardy, Italy)

- Answer 2,070 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q40965); [Wikidata item](https://www.wikidata.org/wiki/Q40965). Tiles at the spot 2,192 ft. The six's own records there: 2,005 to 2,930 ft (16 records).
- Spot 44.83333, 9.33333; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=44.83333&lng=9.33333&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Monte Lesima, 5,660 ft: [source](https://www.wikidata.org/wiki/Q1106893). Land 13 miles either side, south to north.
- Duke of burgundy (_Hamearis lucina_): half its sightings 797 to 3,225 ft. [Taxon](https://www.inaturalist.org/taxa/133154), [photo](https://www.inaturalist.org/photos/368510773) (CC0, Thierry Arbault).
- Silver-washed fritillary (_Argynnis paphia_): half its sightings 446 to 2,785 ft. [Taxon](https://www.inaturalist.org/taxa/123628), [photo](https://www.inaturalist.org/photos/11949231) (CC BY, Frank Sengpiel).
- Marbled white (_Melanargia galathea_): half its sightings 351 to 2,343 ft. [Taxon](https://www.inaturalist.org/taxa/130398), [photo](https://www.inaturalist.org/photos/520808) (CC BY, Jon Mortin).
- Spotted longhorn beetle (_Rutpela maculata_): half its sightings 308 to 1,988 ft. [Taxon](https://www.inaturalist.org/taxa/62321), [photo](https://www.inaturalist.org/photos/42675233) (CC BY, Barry Walter).
- Black-striped longhorn beetle (_Stenurella melanura_): half its sightings 269 to 1,581 ft. [Taxon](https://www.inaturalist.org/taxa/52436), [photo](https://www.inaturalist.org/photos/49769314) (CC BY, Barry Walter).
- Copper chafer (_Protaetia cuprea_): half its sightings 335 to 1,220 ft. [Taxon](https://www.inaturalist.org/taxa/360024), [photo](https://www.inaturalist.org/photos/203458612) (CC BY, saydelah).

#### More 15: Vitry-sur-Seine (Île-de-France, France)

- Answer 150 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q72248); [Wikidata item](https://www.wikidata.org/wiki/Q72248). Tiles at the spot 138 ft. The six's own records there: 118 to 312 ft (12 records).
- Spot 48.7875, 2.39278; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=48.7875&lng=2.39278&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Valérien, 530 ft: [source](https://www.wikidata.org/wiki/Q529385). Land 12 miles either side, northwest to southeast.
- Spotted firebug (_Corizus hyoscyami_): half its sightings 118 to 1,089 ft. [Taxon](https://www.inaturalist.org/taxa/51707), [photo](https://www.inaturalist.org/photos/29218129) (CC BY, Barry Walter).
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark).
- Central European bicolored ant (_Lasius emarginatus_): half its sightings 253 to 1,096 ft. [Taxon](https://www.inaturalist.org/taxa/341143), [photo](https://www.inaturalist.org/photos/6239721) (CC BY, Mattia Menchetti).
- Eurasian magpie (_Pica pica_): half its sightings 98 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/891696), [photo](https://www.inaturalist.org/photos/28292251) (CC BY, Kai Löhr).
- Goldenrod crab spider (_Misumena vatia_): half its sightings 226 to 873 ft. [Taxon](https://www.inaturalist.org/taxa/55746), [photo](https://www.inaturalist.org/photos/7969385) (CC BY, Morgan Jackson).
- European starling (_Sturnus vulgaris_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/14850), [photo](https://www.inaturalist.org/photos/1188108) (CC BY, Jon Sullivan).

#### More 16: Montpellier (Occitania, France)

- Answer 50 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q6441); [Wikidata item](https://www.wikidata.org/wiki/Q6441). Tiles at the spot 184 ft. The six's own records there: 72 to 184 ft (89 records).
- Spot 43.61092, 3.87723; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=43.61092&lng=3.87723&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Pic Saint-Loup, 2,160 ft: [source](https://www.wikidata.org/wiki/Q1307926). Land 14 miles either side, north to south.
- Chalk burnet (_Zygaena fausta_): half its sightings 571 to 2,743 ft. [Taxon](https://www.inaturalist.org/taxa/62189), [photo](https://www.inaturalist.org/photos/98438381) (CC BY, Eric Toro Delgado).
- Napoleon spider (_Synema globosum_): half its sightings 161 to 1,178 ft. [Taxon](https://www.inaturalist.org/taxa/245656), [photo](https://www.inaturalist.org/photos/163865389) (CC BY, Ludivine Lamare).
- Moorish gecko (_Tarentola mauritanica_): half its sightings 56 to 771 ft. [Taxon](https://www.inaturalist.org/taxa/33602), [photo](https://www.inaturalist.org/photos/32227705) (CC BY, João Fortuna).
- Common redstart (_Phoenicurus phoenicurus_): half its sightings 276 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/12992), [photo](https://www.inaturalist.org/photos/97401240) (CC BY, Иван Шихалев).
- European starling (_Sturnus vulgaris_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/14850), [photo](https://www.inaturalist.org/photos/1188108) (CC BY, Jon Sullivan).
- Yellow-legged gull (_Larus michahellis_): half its sightings 10 to 151 ft. [Taxon](https://www.inaturalist.org/taxa/59202), [photo](https://www.inaturalist.org/photos/12831) (CC BY-SA, JÃ¶rg Hempel).

#### More 17: Lac d'Allos (Mercantour National Park, France)

- Answer 7,320 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q2570609); [Wikidata item](https://www.wikidata.org/wiki/Q2570609). Tiles at the spot 7,283 ft. The six's own records there: 6,969 to 7,510 ft (63 records).
- Spot 44.23333, 6.70833; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=44.23333&lng=6.70833&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cimet, 9,910 ft: [source](https://www.wikidata.org/wiki/Q2972440). Land 5 miles either side, north to south.
- Purple-edged copper (_Lycaena hippothoe_): half its sightings 522 to 5,692 ft. [Taxon](https://www.inaturalist.org/taxa/62380), [photo](https://www.inaturalist.org/photos/216898672) (CC BY, Jais Knudsen).
- Mazarine blue (_Cyaniris semiargus_): half its sightings 515 to 3,776 ft. [Taxon](https://www.inaturalist.org/taxa/62439), [photo](https://www.inaturalist.org/photos/9680962) (CC BY-SA, purperlibel).
- Mountain burnet (_Zygaena exulans_): half its sightings 6,247 to 8,278 ft. [Taxon](https://www.inaturalist.org/taxa/362862), [photo](https://www.inaturalist.org/photos/81632296) (CC BY-SA, xulescu_g).
- Northern chamois (_Rupicapra rupicapra_): half its sightings 4,409 to 6,421 ft. [Taxon](https://www.inaturalist.org/taxa/42347), [photo](https://www.inaturalist.org/photos/456684191) (CC BY-SA, Giles Laurent).
- Alpine marmot (_Marmota marmota_): half its sightings 5,705 to 7,411 ft. [Taxon](https://www.inaturalist.org/taxa/46082), [photo](https://www.inaturalist.org/photos/145685666) (CC0, Pieter Huybrechts).
- Large ringlet (_Erebia euryale_): half its sightings 4,682 to 6,270 ft. [Taxon](https://www.inaturalist.org/taxa/354352), [photo](https://www.inaturalist.org/photos/217041025) (CC BY-SA, RAUL DAL SANTO).

#### More 19: Centerville (Utah)

- Answer 4,380 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q483235); [Wikidata item](https://www.wikidata.org/wiki/Q483235). Tiles at the spot 4,272 ft. The six's own records there: 4,239 to 5,075 ft (13 records).
- Spot 40.92694, -111.88; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.92694&lng=-111.88&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Wire, 7,146 ft: [source](https://www.wikidata.org/wiki/Q8525796). Land 14 miles either side, north to south.
- Red-femured milkweed borer (_Tetraopes femoratus_): half its sightings 1,398 to 5,043 ft. [Taxon](https://www.inaturalist.org/taxa/209338), [photo](https://www.inaturalist.org/photos/570312781) (CC BY, Catherine C. Galley).
- Hunt's bumble bee (_Bombus huntii_): half its sightings 2,808 to 6,240 ft. [Taxon](https://www.inaturalist.org/taxa/154043), [photo](https://www.inaturalist.org/photos/584353637) (CC BY, Trevor Reeves).
- Desert tarantula (_Aphonopelma iodius_): half its sightings 1,198 to 4,370 ft. [Taxon](https://www.inaturalist.org/taxa/180759), [photo](https://www.inaturalist.org/photos/3118420) (CC BY, Chris A. Hamilton, Brent E. Hendrixson, Jason E. Bond).
- Western whiptail (_Aspidoscelis tigris_): half its sightings 1,175 to 4,131 ft. [Taxon](https://www.inaturalist.org/taxa/38671), [photo](https://www.inaturalist.org/photos/4055151) (CC BY, John Hibbard).
- Jagged ambush bug (_Phymata americana_): half its sightings 285 to 1,378 ft. [Taxon](https://www.inaturalist.org/taxa/119533), [photo](https://www.inaturalist.org/photos/10230975) (CC BY, Dan MacNeal).
- European mantis (_Mantis religiosa_): half its sightings 325 to 1,358 ft. [Taxon](https://www.inaturalist.org/taxa/53905), [photo](https://www.inaturalist.org/photos/2266254) (CC BY, John Hibbard).

#### More 20: Draper (Utah)

- Answer 4,500 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q482888); [Wikidata item](https://www.wikidata.org/wiki/Q482888). Tiles at the spot 4,462 ft. The six's own records there: 4,465 to 4,521 ft (23 records).
- Spot 40.51472, -111.87306; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.51472&lng=-111.87306&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Timpanogos, 11,753 ft: [source](https://en.wikipedia.org/wiki/Mount_Timpanogos). Land 17 miles either side, northwest to southeast.
- Lesser goldfinch (_Spinus psaltria_): half its sightings 295 to 4,524 ft. [Taxon](https://www.inaturalist.org/taxa/145308), [photo](https://www.inaturalist.org/photos/21340688) (CC BY, Laura Clark).
- Brewer's blackbird (_Euphagus cyanocephalus_): half its sightings 112 to 3,753 ft. [Taxon](https://www.inaturalist.org/taxa/10325), [photo](https://www.inaturalist.org/photos/36730816) (CC0, Anne Parsons).
- Woodhouse's toad (_Anaxyrus woodhousii_): half its sightings 1,263 to 4,728 ft. [Taxon](https://www.inaturalist.org/taxa/64989), [photo](https://www.inaturalist.org/photos/11915662) (CC BY, Katja Schulz).
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark).
- Cottonwood stag beetle (_Lucanus mazama_): half its sightings 4,990 to 6,467 ft. [Taxon](https://www.inaturalist.org/taxa/60817), [photo](https://www.inaturalist.org/photos/420191125) (CC BY, Michelle W. （鍾偉瑋）).
- Red-tailed hawk (_Buteo jamaicensis_): half its sightings 144 to 1,280 ft. [Taxon](https://www.inaturalist.org/taxa/5212), [photo](https://www.inaturalist.org/photos/1504754) (CC BY, Bill Keim).

#### More 21: Cottonwood Heights (Utah)

- Answer 4,823 ft (published in feet): [source](https://en.wikipedia.org/wiki/Cottonwood_Heights%2C_Utah); [Wikidata item](https://www.wikidata.org/wiki/Q482523). Tiles at the spot 4,783 ft. The six's own records there: 4,534 to 4,800 ft (24 records).
- Spot 40.61722, -111.82028; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.61722&lng=-111.82028&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Pfeifferhorn, 11,331 ft: [source](https://www.wikidata.org/wiki/Q7179791). Land 10 miles either side, northwest to southeast.
- Black-headed grosbeak (_Pheucticus melanocephalus_): half its sightings 331 to 5,548 ft. [Taxon](https://www.inaturalist.org/taxa/10274), [photo](https://www.inaturalist.org/photos/836832) (CC BY-SA, Bill Bouton).
- Black-chinned hummingbird (_Archilochus alexandri_): half its sightings 830 to 4,984 ft. [Taxon](https://www.inaturalist.org/taxa/6433), [photo](https://www.inaturalist.org/photos/14407912) (CC BY, Laura Clark).
- White-lined sphinx (_Hyles lineata_): half its sightings 512 to 3,944 ft. [Taxon](https://www.inaturalist.org/taxa/49348), [photo](https://www.inaturalist.org/photos/280598) (CC BY, John Hibbard).
- LeConte's giant lady beetle (_Anatis lecontei_): half its sightings 5,433 to 7,982 ft. [Taxon](https://www.inaturalist.org/taxa/213543), [photo](https://www.inaturalist.org/photos/527313685) (CC0, no rights reserved).
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark).
- Cliff swallow (_Petrochelidon pyrrhonota_): half its sightings 200 to 1,591 ft. [Taxon](https://www.inaturalist.org/taxa/11858), [photo](https://www.inaturalist.org/photos/27372454) (CC BY, Dean Hester).

#### More 22: Provo (Utah)

- Answer 4,551 ft (published in feet): [source](https://en.wikipedia.org/wiki/Provo%2C_Utah); [Wikidata item](https://www.wikidata.org/wiki/Q23443). Tiles at the spot 4,551 ft. The six's own records there: 4,537 to 4,652 ft (39 records).
- Spot 40.23389, -111.65861; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.23389&lng=-111.65861&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Timpanogos, 11,753 ft: [source](https://en.wikipedia.org/wiki/Mount_Timpanogos). Land 13 miles either side, south to north.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Western terrestrial garter snake (_Thamnophis elegans_): half its sightings 1,276 to 5,643 ft. [Taxon](https://www.inaturalist.org/taxa/28398), [photo](https://www.inaturalist.org/photos/48379) (CC0, no rights reserved).
- Great spreadwing (_Archilestes grandis_): half its sightings 778 to 4,774 ft. [Taxon](https://www.inaturalist.org/taxa/94513), [photo](https://www.inaturalist.org/photos/1146951) (CC BY, Ken-ichi Ueda).
- Western black widow (_Latrodectus hesperus_): half its sightings 630 to 4,236 ft. [Taxon](https://www.inaturalist.org/taxa/47382), [photo](https://www.inaturalist.org/photos/121) (CC BY, Ken-ichi Ueda).
- Great-tailed grackle (_Quiscalus mexicanus_): half its sightings 52 to 2,359 ft. [Taxon](https://www.inaturalist.org/taxa/9607), [photo](https://www.inaturalist.org/photos/216292658) (CC BY, Anthony Batista).
- European mantis (_Mantis religiosa_): half its sightings 325 to 1,358 ft. [Taxon](https://www.inaturalist.org/taxa/53905), [photo](https://www.inaturalist.org/photos/2266254) (CC BY, John Hibbard).

#### More 24: Kelowna (British Columbia, Canada)

- Answer 1,130 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q232226); [Wikidata item](https://www.wikidata.org/wiki/Q232226). Tiles at the spot 1,201 ft. The six's own records there: 1,211 to 1,260 ft (111 records).
- Spot 49.8801, -119.4436; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=49.8801&lng=-119.4436&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Okanagan Mountain, 5,170 ft: [source](https://www.wikidata.org/wiki/Q8530169). Land 16 miles either side, southwest to northeast.
- Pygmy nuthatch (_Sitta pygmaea_): half its sightings 1,562 to 7,385 ft. [Taxon](https://www.inaturalist.org/taxa/14816), [photo](https://www.inaturalist.org/photos/439572696) (CC BY, JD Flores).
- Evening grosbeak (_Hesperiphona vespertina_): half its sightings 440 to 3,379 ft. [Taxon](https://www.inaturalist.org/taxa/1650411), [photo](https://www.inaturalist.org/photos/113664281) (CC BY, Charles Swift).
- Western conifer seed bug (_Leptoglossus occidentalis_): half its sightings 194 to 1,306 ft. [Taxon](https://www.inaturalist.org/taxa/67771), [photo](https://www.inaturalist.org/photos/344303585) (CC BY, Holger Krisp).
- American robin (_Turdus migratorius_): half its sightings 230 to 1,129 ft. [Taxon](https://www.inaturalist.org/taxa/12727), [photo](https://www.inaturalist.org/photos/1548878) (CC BY, Laura Clark).
- Black-capped chickadee (_Poecile atricapillus_): half its sightings 223 to 1,050 ft. [Taxon](https://www.inaturalist.org/taxa/144815), [photo](https://www.inaturalist.org/photos/48086434) (CC BY, Bill Levine).
- Painted turtle (_Chrysemys picta_): half its sightings 246 to 919 ft. [Taxon](https://www.inaturalist.org/taxa/39771), [photo](https://www.inaturalist.org/photos/2751453) (CC BY, Jessica Newbern).

#### More 25: Markham (Ontario, Canada)

- Answer 660 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q44016); [Wikidata item](https://www.wikidata.org/wiki/Q44016). Tiles at the spot 646 ft. The six's own records there: 686 to 689 ft (243 records).
- Spot 43.8833, -79.25; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=43.8833&lng=-79.25&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Oak Ridges Moraine, 1,330 ft: [source](https://www.wikidata.org/wiki/Q3323706). Land 26 miles either side, southwest to northeast.
- Northern yellow warbler (_Setophaga aestiva_): half its sightings 121 to 1,512 ft. [Taxon](https://www.inaturalist.org/taxa/1188207), [photo](https://www.inaturalist.org/photos/36483172) (CC BY, Ana Ka'ahanui).
- Yellow-rumped warbler (_Setophaga coronata_): half its sightings 105 to 1,224 ft. [Taxon](https://www.inaturalist.org/taxa/145245), [photo](https://www.inaturalist.org/photos/442752262) (CC BY, Dan Vickers).
- Blackburnian warbler (_Setophaga fusca_): half its sightings 266 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/145237), [photo](https://www.inaturalist.org/photos/135287597) (CC BY, Matt Felperin).
- American robin (_Turdus migratorius_): half its sightings 230 to 1,129 ft. [Taxon](https://www.inaturalist.org/taxa/12727), [photo](https://www.inaturalist.org/photos/1548878) (CC BY, Laura Clark).
- Bay-breasted warbler (_Setophaga castanea_): half its sightings 135 to 869 ft. [Taxon](https://www.inaturalist.org/taxa/145236), [photo](https://www.inaturalist.org/photos/55659626) (CC BY, Aitor).
- Painted turtle (_Chrysemys picta_): half its sightings 246 to 919 ft. [Taxon](https://www.inaturalist.org/taxa/39771), [photo](https://www.inaturalist.org/photos/2751453) (CC BY, Jessica Newbern).

#### More 26: Grand Canyon Village (Grand Canyon National Park, Arizona)

- Answer 6,860 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q182273); [Wikidata item](https://www.wikidata.org/wiki/Q182273). Tiles at the spot 6,903 ft. The six's own records there: 6,647 to 6,982 ft (254 records).
- Spot 36.05333, -112.13944; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.05333&lng=-112.13944&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Alsap Butte, 7,497 ft: [source](https://www.wikidata.org/wiki/Q49008664). Land 20 miles either side, southwest to northeast.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger).
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Rock squirrel (_Otospermophilus variegatus_): half its sightings 2,152 to 5,636 ft. [Taxon](https://www.inaturalist.org/taxa/180008), [photo](https://www.inaturalist.org/photos/26845744) (CC BY, Clifton Ladd, C.W.B.).
- Woodhouse's scrub-jay (_Aphelocoma woodhouseii_): half its sightings 4,518 to 6,791 ft. [Taxon](https://www.inaturalist.org/taxa/506117), [photo](https://www.inaturalist.org/photos/104044017) (CC BY, Bob Walker).
- Plateau fence lizard (_Sceloporus tristichus_): half its sightings 5,180 to 7,021 ft. [Taxon](https://www.inaturalist.org/taxa/116143), [photo](https://www.inaturalist.org/photos/104041215) (CC BY, Bob Walker).
- Cliff chipmunk (_Neotamias dorsalis_): half its sightings 5,489 to 7,047 ft. [Taxon](https://www.inaturalist.org/taxa/197809), [photo](https://www.inaturalist.org/photos/180668409) (CC BY, Sam Wilber).

#### More 29: Amado (Arizona)

- Answer 3,097 ft (published in feet): [source](https://en.wikipedia.org/wiki/Amado%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q452092). Tiles at the spot 3,117 ft. The six's own records there: 3,081 to 3,097 ft (20 records).
- Spot 31.70472, -111.06528; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=31.70472&lng=-111.06528&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Wrightson, 9,456 ft: [source](https://en.wikipedia.org/wiki/Mount_Wrightson). Land 15 miles either side, west to east.
- Bronzed cowbird (_Molothrus aeneus_): half its sightings 62 to 5,164 ft. [Taxon](https://www.inaturalist.org/taxa/10369), [photo](https://www.inaturalist.org/photos/34629908) (CC BY, Adrianh M. Orozco).
- Western kingbird (_Tyrannus verticalis_): half its sightings 459 to 3,701 ft. [Taxon](https://www.inaturalist.org/taxa/16791), [photo](https://www.inaturalist.org/photos/123007) (CC BY-SA, Bill Bouton).
- Baird's sandpiper (_Calidris bairdii_): half its sightings 89 to 2,841 ft. [Taxon](https://www.inaturalist.org/taxa/3851), [photo](https://www.inaturalist.org/photos/270871767) (CC BY, Suanne Pyle).
- Empress leilia (_Asterocampa leilia_): half its sightings 1,125 to 3,675 ft. [Taxon](https://www.inaturalist.org/taxa/148793), [photo](https://www.inaturalist.org/photos/298800191) (CC BY, Mauricio Calderón Cadena).
- Roseate spoonbill (_Platalea ajaja_): half its sightings 16 to 85 ft. [Taxon](https://www.inaturalist.org/taxa/62529), [photo](https://www.inaturalist.org/photos/1301153) (CC BY, Bill Keim).
- Western sandpiper (_Calidris mauri_): half its sightings 3 to 66 ft. [Taxon](https://www.inaturalist.org/taxa/3855), [photo](https://www.inaturalist.org/photos/31309965) (CC BY, Bill Levine).

#### More 30: Flowing Wells (Arizona)

- Answer 2,270 ft (published in feet): [source](https://en.wikipedia.org/wiki/Flowing_Wells%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q1430353). Tiles at the spot 2,274 ft. The six's own records there: 2,267 to 2,267 ft (174 records).
- Spot 32.29389, -111.00917; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.29389&lng=-111.00917&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Thimble Peak, 5,323 ft: [source](https://www.wikidata.org/wiki/Q7784201). Land 17 miles either side, west to east.
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark).
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark).
- American coot (_Fulica americana_): half its sightings 43 to 2,503 ft. [Taxon](https://www.inaturalist.org/taxa/473), [photo](https://www.inaturalist.org/photos/690792) (CC BY, Ken-ichi Ueda).
- Desert spiny lizard (_Sceloporus magister_): half its sightings 1,811 to 3,812 ft. [Taxon](https://www.inaturalist.org/taxa/1673443), [photo](https://www.inaturalist.org/photos/680045662) (CC BY, Cristhian Mace).
- Familiar bluet (_Enallagma civile_): half its sightings 377 to 1,250 ft. [Taxon](https://www.inaturalist.org/taxa/99897), [photo](https://www.inaturalist.org/photos/509074) (CC BY, Marlo Perdicas).
- American rubyspot (_Hetaerina americana_): half its sightings 623 to 1,325 ft. [Taxon](https://www.inaturalist.org/taxa/51761), [photo](https://www.inaturalist.org/photos/2085967) (CC BY, Laura Clark).

#### More 31: Tucson (Arizona)

- Answer 2,389 ft (published in feet): [source](https://en.wikipedia.org/wiki/Tucson%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q18575). Tiles at the spot 2,490 ft. The six's own records there: 2,487 to 2,493 ft (241 records).
- Spot 32.22167, -110.92639; March; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.22167&lng=-110.92639&radius=2&month=3&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Thimble Peak, 5,323 ft: [source](https://www.wikidata.org/wiki/Q7784201). Land 14 miles either side, southwest to northeast.
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark).
- Rock squirrel (_Otospermophilus variegatus_): half its sightings 2,152 to 5,636 ft. [Taxon](https://www.inaturalist.org/taxa/180008), [photo](https://www.inaturalist.org/photos/26845744) (CC BY, Clifton Ladd, C.W.B.).
- American coot (_Fulica americana_): half its sightings 43 to 2,503 ft. [Taxon](https://www.inaturalist.org/taxa/473), [photo](https://www.inaturalist.org/photos/690792) (CC BY, Ken-ichi Ueda).
- Desert spiny lizard (_Sceloporus magister_): half its sightings 1,811 to 3,812 ft. [Taxon](https://www.inaturalist.org/taxa/1673443), [photo](https://www.inaturalist.org/photos/680045662) (CC BY, Cristhian Mace).
- American wigeon (_Mareca americana_): half its sightings 23 to 1,686 ft. [Taxon](https://www.inaturalist.org/taxa/485176), [photo](https://www.inaturalist.org/photos/3240797) (CC BY, Laura Clark).
- Ring-necked duck (_Aythya collaris_): half its sightings 98 to 1,302 ft. [Taxon](https://www.inaturalist.org/taxa/7044), [photo](https://www.inaturalist.org/photos/108773955) (CC BY, Daniel Levitis).

#### More 32: Patagonia (Arizona)

- Answer 4,058 ft (published in feet): [source](https://en.wikipedia.org/wiki/Patagonia%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q1024689). Tiles at the spot 4,068 ft. The six's own records there: 4,042 to 4,045 ft (412 records).
- Spot 31.54167, -110.75333; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=31.54167&lng=-110.75333&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Wrightson, 9,456 ft: [source](https://en.wikipedia.org/wiki/Mount_Wrightson). Land 14 miles either side, northwest to southeast.
- Inca dove (_Columbina inca_): half its sightings 220 to 5,958 ft. [Taxon](https://www.inaturalist.org/taxa/3544), [photo](https://www.inaturalist.org/photos/2921925) (CC BY-SA, Gonzalo Zepeda Martínez).
- Black-chinned hummingbird (_Archilochus alexandri_): half its sightings 830 to 4,984 ft. [Taxon](https://www.inaturalist.org/taxa/6433), [photo](https://www.inaturalist.org/photos/14407912) (CC BY, Laura Clark).
- Broad-billed hummingbird (_Cynanthus latirostris_): half its sightings 2,467 to 6,608 ft. [Taxon](https://www.inaturalist.org/taxa/6141), [photo](https://www.inaturalist.org/photos/8167031) (CC BY-SA, Fyn Kynd).
- Gambel's quail (_Callipepla gambelii_): half its sightings 1,404 to 4,058 ft. [Taxon](https://www.inaturalist.org/taxa/1406), [photo](https://www.inaturalist.org/photos/52384322) (CC BY, Dan Killam).
- Golden-headed scallopwing (_Staphylus ceos_): half its sightings 3,632 to 4,957 ft. [Taxon](https://www.inaturalist.org/taxa/132077), [photo](https://www.inaturalist.org/photos/709947111) (CC BY, Adrienne van den Beemt).
- Arizona checkerspot (_Microtia perse_): half its sightings 3,317 to 4,560 ft. [Taxon](https://www.inaturalist.org/taxa/1640178), [photo](https://www.inaturalist.org/photos/11213042) (CC BY, Katja Schulz).

#### More 33: Melbourne (Victoria, Australia)

- Answer 100 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3141); [Wikidata item](https://www.wikidata.org/wiki/Q3141). Tiles at the spot 89 ft. The six's own records there: 39 to 180 ft (200 records).
- Spot -37.81417, 144.96306; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-37.81417&lng=144.96306&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Doncaster Hill, 390 ft: [source](https://www.wikidata.org/wiki/Q5295502). Land 11 miles either side, west to east.
- Pied currawong (_Strepera graculina_): half its sightings 95 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/8423), [photo](https://www.inaturalist.org/photos/289217058) (CC BY, Grady Duffy).
- Australian painted lady (_Vanessa kershawi_): half its sightings 174 to 1,253 ft. [Taxon](https://www.inaturalist.org/taxa/197077), [photo](https://www.inaturalist.org/photos/48725602) (CC BY, Jacqui Geux).
- Red wattlebird (_Anthochaera carunculata_): half its sightings 59 to 820 ft. [Taxon](https://www.inaturalist.org/taxa/12622), [photo](https://www.inaturalist.org/photos/306369713) (CC BY, Svend Hansen).
- Australian wood duck (_Chenonetta jubata_): half its sightings 72 to 646 ft. [Taxon](https://www.inaturalist.org/taxa/7176), [photo](https://www.inaturalist.org/photos/90083208) (CC0, no rights reserved).
- Magpie-lark (_Grallina cyanoleuca_): half its sightings 39 to 571 ft. [Taxon](https://www.inaturalist.org/taxa/8583), [photo](https://www.inaturalist.org/photos/327577276) (CC BY, Thomas Jaeger).
- Pacific black duck (_Anas superciliosa_): half its sightings 36 to 413 ft. [Taxon](https://www.inaturalist.org/taxa/6987), [photo](https://www.inaturalist.org/photos/84477371) (CC BY, Tim).

#### More 34: Cairns (Queensland, Australia)

- Answer 20 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q189133); [Wikidata item](https://www.wikidata.org/wiki/Q189133). Tiles at the spot 23 ft. The six's own records there: 7 to 30 ft (200 records).
- Spot -16.92556, 145.77528; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-16.92556&lng=145.77528&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Walshs Pyramid, 3,020 ft: [source](https://www.wikidata.org/wiki/Q7963854). Land 17 miles either side, north to south.
- Peaceful dove (_Geopelia placida_): half its sightings 46 to 564 ft. [Taxon](https://www.inaturalist.org/taxa/3603), [photo](https://www.inaturalist.org/photos/380468191) (CC BY, patrickkavanagh).
- Nankeen night heron (_Nycticorax caledonicus_): half its sightings 23 to 266 ft. [Taxon](https://www.inaturalist.org/taxa/4988), [photo](https://www.inaturalist.org/photos/709429897) (CC0, no rights reserved).
- Sacred kingfisher (_Todiramphus sanctus_): half its sightings 23 to 259 ft. [Taxon](https://www.inaturalist.org/taxa/2464), [photo](https://www.inaturalist.org/photos/465363188) (CC BY, Saryu Mae 前 朝琉).
- Australian ibis (_Threskiornis molucca_): half its sightings 26 to 233 ft. [Taxon](https://www.inaturalist.org/taxa/3740), [photo](https://www.inaturalist.org/photos/101675446) (CC BY, Tim).
- Bush stone-curlew (_Burhinus grallarius_): half its sightings 36 to 230 ft. [Taxon](https://www.inaturalist.org/taxa/4925), [photo](https://www.inaturalist.org/photos/456736135) (CC BY, prossington).
- Australian pelican (_Pelecanus conspicillatus_): half its sightings 10 to 167 ft. [Taxon](https://www.inaturalist.org/taxa/4326), [photo](https://www.inaturalist.org/photos/263627725) (CC BY-SA, Toby Hudson).

#### More 36: Newcastle (New South Wales, Australia)

- Answer 30 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q57278); [Wikidata item](https://www.wikidata.org/wiki/Q57278). Tiles at the spot 26 ft. The six's own records there: 13 to 43 ft (34 records).
- Spot -32.91667, 151.75; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-32.91667&lng=151.75&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Sandy Knob, 1,300 ft: [source](https://www.wikidata.org/wiki/Q21965712). Land 28 miles either side, west to east.
- Poecilasthena thalassias (_Poecilasthena thalassias_): half its sightings 95 to 1,339 ft. [Taxon](https://www.inaturalist.org/taxa/553756), [photo](https://www.inaturalist.org/photos/9184183) (CC BY, Donald Hobern).
- Small transverse ladybird beetle (_Coccinella transversalis_): half its sightings 89 to 1,280 ft. [Taxon](https://www.inaturalist.org/taxa/349064), [photo](https://www.inaturalist.org/photos/57835726) (CC BY, Matthew Lincoln).
- Small white (_Pieris rapae_): half its sightings 105 to 846 ft. [Taxon](https://www.inaturalist.org/taxa/55626), [photo](https://www.inaturalist.org/photos/510152) (CC BY, Jon Sullivan).
- Lesser grass blue (_Zizina otis_): half its sightings 72 to 771 ft. [Taxon](https://www.inaturalist.org/taxa/125537), [photo](https://www.inaturalist.org/photos/54599992) (CC BY-SA, Soumya Patra).
- Magpie-lark (_Grallina cyanoleuca_): half its sightings 39 to 571 ft. [Taxon](https://www.inaturalist.org/taxa/8583), [photo](https://www.inaturalist.org/photos/327577276) (CC BY, Thomas Jaeger).
- White-faced heron (_Egretta novaehollandiae_): half its sightings 20 to 226 ft. [Taxon](https://www.inaturalist.org/taxa/4936), [photo](https://www.inaturalist.org/photos/76029556) (CC BY-SA, Graham Winterflood).

#### More 37: Tijuana (Baja California, Mexico)

- Answer 70 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q124739); [Wikidata item](https://www.wikidata.org/wiki/Q124739). Tiles at the spot 79 ft. The six's own records there: 39 to 75 ft (20 records).
- Spot 32.53645, -117.03715; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.53645&lng=-117.03715&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Otay Mountain, 3,491 ft: [source](https://www.wikidata.org/wiki/Q20537228). Land 14 miles either side, west to east.
- Western aphideater (_Eupeodes fumipennis_): half its sightings 112 to 1,332 ft. [Taxon](https://www.inaturalist.org/taxa/493594), [photo](https://www.inaturalist.org/photos/92995744) (CC BY, giantcicada).
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard).
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas).
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz).
- Salt marsh moth (_Estigmene acrea_): half its sightings 105 to 771 ft. [Taxon](https://www.inaturalist.org/taxa/121612), [photo](https://www.inaturalist.org/photos/4330001) (CC BY, Laura Gaudette).
- Milk snail (_Otala lactea_): half its sightings 66 to 653 ft. [Taxon](https://www.inaturalist.org/taxa/202861), [photo](https://www.inaturalist.org/photos/8859658) (CC BY, Brook).

#### More 38: Aguascalientes City (Aguascalientes, Mexico)

- Answer 6,190 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q200805); [Wikidata item](https://www.wikidata.org/wiki/Q200805). Tiles at the spot 6,132 ft. The six's own records there: 6,115 to 6,188 ft (61 records).
- Spot 21.88083, -102.29611; March; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=21.88083&lng=-102.29611&radius=2&month=3&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro Redondo, 6,840 ft: [source](https://www.wikidata.org/wiki/Q27788219). Land 20 miles either side, south to north.
- Red-bellied squirrel (_Sciurus aureogaster_): half its sightings 148 to 6,545 ft. [Taxon](https://www.inaturalist.org/taxa/46009), [photo](https://www.inaturalist.org/photos/302222474) (CC BY, Orlando J. Espinosa-Chávez).
- Inca dove (_Columbina inca_): half its sightings 220 to 5,958 ft. [Taxon](https://www.inaturalist.org/taxa/3544), [photo](https://www.inaturalist.org/photos/2921925) (CC BY-SA, Gonzalo Zepeda Martínez).
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark).
- Juno silverspot (_Dione juno_): half its sightings 1,923 to 6,476 ft. [Taxon](https://www.inaturalist.org/taxa/130451), [photo](https://www.inaturalist.org/photos/3711641) (CC BY, Laura Gaudette).
- Chicatana leafcutter ant (_Atta mexicana_): half its sightings 1,522 to 6,063 ft. [Taxon](https://www.inaturalist.org/taxa/300315), [photo](https://www.inaturalist.org/photos/243442484) (CC BY, Jake Nitta).
- Broad-billed hummingbird (_Cynanthus latirostris_): half its sightings 2,467 to 6,608 ft. [Taxon](https://www.inaturalist.org/taxa/6141), [photo](https://www.inaturalist.org/photos/8167031) (CC BY-SA, Fyn Kynd).

#### More 41: Mexico City (Mexico)

- Answer 7,350 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1489); [Wikidata item](https://www.wikidata.org/wiki/Q1489). Tiles at the spot 7,359 ft. The six's own records there: 7,352 to 7,398 ft (183 records).
- Spot 19.35377, -99.13589; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=19.35377&lng=-99.13589&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Ajusco, 12,910 ft: [source](https://www.wikidata.org/wiki/Q3505665). Land 15 miles either side, southwest to northeast.
- Rufous-backed robin (_Turdus rufopalliatus_): half its sightings 174 to 6,115 ft. [Taxon](https://www.inaturalist.org/taxa/12714), [photo](https://www.inaturalist.org/photos/1633772) (CC BY-SA, Gonzalo Zepeda Martínez).
- Inca dove (_Columbina inca_): half its sightings 220 to 5,958 ft. [Taxon](https://www.inaturalist.org/taxa/3544), [photo](https://www.inaturalist.org/photos/2921925) (CC BY-SA, Gonzalo Zepeda Martínez).
- Bronzed cowbird (_Molothrus aeneus_): half its sightings 62 to 5,164 ft. [Taxon](https://www.inaturalist.org/taxa/10369), [photo](https://www.inaturalist.org/photos/34629908) (CC BY, Adrianh M. Orozco).
- Cinnamon-rumped seedeater (_Sporophila torqueola_): half its sightings 2,129 to 6,506 ft. [Taxon](https://www.inaturalist.org/taxa/893705), [photo](https://www.inaturalist.org/photos/32072303) (CC BY, Francisco Farriols Sarabia).
- Mexican duck (_Anas diazi_): half its sightings 3,681 to 7,133 ft. [Taxon](https://www.inaturalist.org/taxa/827372), [photo](https://www.inaturalist.org/photos/714270685) (CC0, no rights reserved).
- Berylline hummingbird (_Saucerottia beryllina_): half its sightings 4,117 to 7,425 ft. [Taxon](https://www.inaturalist.org/taxa/1289657), [photo](https://www.inaturalist.org/photos/13159160) (CC BY-SA, Amado Demesa).

#### More 42: Tepexpan (State of Mexico, Mexico)

- Answer 7,390 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q783395); [Wikidata item](https://www.wikidata.org/wiki/Q783395). Tiles at the spot 7,411 ft. The six's own records there: 7,408 to 7,418 ft (17 records).
- Spot 19.6132, -98.9357; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=19.6132&lng=-98.9357&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro del Chiquihuite, 8,960 ft: [source](https://www.wikidata.org/wiki/Q5763414). Land 16 miles either side, southwest to northeast.
- Inca dove (_Columbina inca_): half its sightings 220 to 5,958 ft. [Taxon](https://www.inaturalist.org/taxa/3544), [photo](https://www.inaturalist.org/photos/2921925) (CC BY-SA, Gonzalo Zepeda Martínez).
- Bronzed cowbird (_Molothrus aeneus_): half its sightings 62 to 5,164 ft. [Taxon](https://www.inaturalist.org/taxa/10369), [photo](https://www.inaturalist.org/photos/34629908) (CC BY, Adrianh M. Orozco).
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark).
- Broad-billed hummingbird (_Cynanthus latirostris_): half its sightings 2,467 to 6,608 ft. [Taxon](https://www.inaturalist.org/taxa/6141), [photo](https://www.inaturalist.org/photos/8167031) (CC BY-SA, Fyn Kynd).
- Two-tailed swallowtail (_Papilio multicaudata_): half its sightings 4,262 to 7,037 ft. [Taxon](https://www.inaturalist.org/taxa/68263), [photo](https://www.inaturalist.org/photos/139662065) (CC0, Robbie Hannawacker).
- Graphic spiny lizard (_Sceloporus grammicus_): half its sightings 6,726 to 8,222 ft. [Taxon](https://www.inaturalist.org/taxa/36262), [photo](https://www.inaturalist.org/photos/2630112) (CC BY, Ken-ichi Ueda).

#### More 43: San Cristóbal de Las Casas (Chiapas, Mexico)

- Answer 6,960 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q524894); [Wikidata item](https://www.wikidata.org/wiki/Q524894). Tiles at the spot 6,985 ft. The six's own records there: 6,939 to 7,192 ft (128 records).
- Spot 16.73702, -92.63756; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=16.73702&lng=-92.63756&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro Subida El Caracol, 8,600 ft: [source](https://www.wikidata.org/wiki/Q31450321). Land 7 miles either side, northwest to southeast.
- Rufous-collared sparrow (_Zonotrichia capensis_): half its sightings 443 to 7,789 ft. [Taxon](https://www.inaturalist.org/taxa/9183), [photo](https://www.inaturalist.org/photos/112061150) (CC BY, Esteban Poveda).
- Red-bellied squirrel (_Sciurus aureogaster_): half its sightings 148 to 6,545 ft. [Taxon](https://www.inaturalist.org/taxa/46009), [photo](https://www.inaturalist.org/photos/302222474) (CC BY, Orlando J. Espinosa-Chávez).
- Townsend's warbler (_Setophaga townsendi_): half its sightings 102 to 4,770 ft. [Taxon](https://www.inaturalist.org/taxa/145255), [photo](https://www.inaturalist.org/photos/79147739) (CC BY, Juli Mallett).
- White-eared hummingbird (_Basilinna leucotis_): half its sightings 6,168 to 8,468 ft. [Taxon](https://www.inaturalist.org/taxa/1289674), [photo](https://www.inaturalist.org/photos/345425363) (CC BY, Grete Pasch).
- Orizaba spotted orbweaver (_Neoscona orizabensis_): half its sightings 7,221 to 8,757 ft. [Taxon](https://www.inaturalist.org/taxa/297900), [photo](https://www.inaturalist.org/photos/184431238) (CC BY, Lilian Molina).
- Euphoria basalis (_Euphoria basalis_): half its sightings 6,388 to 7,572 ft. [Taxon](https://www.inaturalist.org/taxa/301557), [photo](https://www.inaturalist.org/photos/140049128) (CC BY, Juan Carlos Fonseca Mata).

#### More 44: Rodeo (New Mexico)

- Answer 4,124 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5547928); [Wikidata item](https://www.wikidata.org/wiki/Q5547928). Tiles at the spot 4,127 ft. The six's own records there: 4,117 to 4,131 ft (43 records).
- Spot 31.8369, -109.032; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=31.8369&lng=-109.032&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Chiricahua Peak, 9,773 ft: [source](https://www.wikidata.org/wiki/Q5101895). Land 18 miles either side, west to east.
- Blue grosbeak (_Passerina caerulea_): half its sightings 115 to 4,403 ft. [Taxon](https://www.inaturalist.org/taxa/73155), [photo](https://www.inaturalist.org/photos/3447377) (CC BY, Laura Clark).
- Black-tailed jackrabbit (_Lepus californicus_): half its sightings 400 to 4,154 ft. [Taxon](https://www.inaturalist.org/taxa/43130), [photo](https://www.inaturalist.org/photos/16476741) (CC BY, Bill Levine).
- Western kingbird (_Tyrannus verticalis_): half its sightings 459 to 3,701 ft. [Taxon](https://www.inaturalist.org/taxa/16791), [photo](https://www.inaturalist.org/photos/123007) (CC BY-SA, Bill Bouton).
- Black-throated sparrow (_Amphispiza bilineata_): half its sightings 1,624 to 4,341 ft. [Taxon](https://www.inaturalist.org/taxa/9943), [photo](https://www.inaturalist.org/photos/243930371) (CC BY, Frank Sengpiel).
- Great Plains toad (_Anaxyrus cognatus_): half its sightings 1,726 to 4,295 ft. [Taxon](https://www.inaturalist.org/taxa/64973), [photo](https://www.inaturalist.org/photos/293175683) (CC BY, Catherine C. Galley).
- Mojave rattlesnake (_Crotalus scutulatus_): half its sightings 2,759 to 4,856 ft. [Taxon](https://www.inaturalist.org/taxa/30719), [photo](https://www.inaturalist.org/photos/172941347) (CC BY, nmoorhatch).

#### More 45: Rio Rancho (New Mexico)

- Answer 5,280 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q33555); [Wikidata item](https://www.wikidata.org/wiki/Q33555). Tiles at the spot 5,276 ft. The six's own records there: 5,115 to 5,322 ft (19 records).
- Spot 35.23338, -106.66447; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=35.23338&lng=-106.66447&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Vulcan, 6,033 ft: [source](https://www.wikidata.org/wiki/Q7943471). Land 11 miles either side, southwest to northeast.
- Bushtit (_Psaltriparus minimus_): half its sightings 95 to 4,980 ft. [Taxon](https://www.inaturalist.org/taxa/7266), [photo](https://www.inaturalist.org/photos/23527028) (CC0, Anne Parsons).
- Common side-blotched lizard (_Uta stansburiana_): half its sightings 814 to 3,881 ft. [Taxon](https://www.inaturalist.org/taxa/36094), [photo](https://www.inaturalist.org/photos/484395442) (CC BY, William Walker).
- Gambel's quail (_Callipepla gambelii_): half its sightings 1,404 to 4,058 ft. [Taxon](https://www.inaturalist.org/taxa/1406), [photo](https://www.inaturalist.org/photos/52384322) (CC BY, Dan Killam).
- Southwestern fence lizard (_Sceloporus cowlesi_): half its sightings 4,564 to 6,995 ft. [Taxon](https://www.inaturalist.org/taxa/116137), [photo](https://www.inaturalist.org/photos/70533038) (CC0, Jodhan Fine).
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark).
- Geolycosa rafaelana (_Geolycosa rafaelana_): half its sightings 4,423 to 6,138 ft. [Taxon](https://www.inaturalist.org/taxa/702406), [photo](https://www.inaturalist.org/photos/715671729) (CC BY, Tom Kennedy).

#### More 46: Cloudcroft Observatory (Lincoln National Forest, New Mexico)

- Answer 9,030 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1102634); [Wikidata item](https://www.wikidata.org/wiki/Q1102634). Tiles at the spot 9,026 ft. The six's own records there: 8,445 to 8,953 ft (36 records).
- Spot 32.9795, -105.7336; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.9795&lng=-105.7336&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cathey Peak, 9,645 ft: [source](https://www.wikidata.org/wiki/Q5053019). Land 15 miles either side, south to north.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger).
- Pine white (_Neophasia menapia_): half its sightings 801 to 6,152 ft. [Taxon](https://www.inaturalist.org/taxa/81734), [photo](https://www.inaturalist.org/photos/88134578) (CC0, Leonel Richard).
- Douglas-fir tussock moth (_Orgyia pseudotsugata_): half its sightings 2,530 to 7,523 ft. [Taxon](https://www.inaturalist.org/taxa/48907), [photo](https://www.inaturalist.org/photos/4879743) (CC BY, Ken-ichi Ueda).
- Northwestern fritillary (_Argynnis hesperis_): half its sightings 4,291 to 8,386 ft. [Taxon](https://www.inaturalist.org/taxa/1456568), [photo](https://www.inaturalist.org/photos/143056720) (CC0, Robbie Hannawacker).
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers).
- Four-spotted skipperling (_Piruna polingii_): half its sightings 7,169 to 8,455 ft. [Taxon](https://www.inaturalist.org/taxa/179300), [photo](https://www.inaturalist.org/photos/236800600) (CC BY, Wendy McCrady).

#### More 47: La Paz (La Paz Department, Bolivia)

- Answer 11,940 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1491); [Wikidata item](https://www.wikidata.org/wiki/Q1491). Tiles at the spot 11,978 ft. The six's own records there: 11,640 to 12,241 ft (183 records).
- Spot -16.49583, -68.13333; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-16.49583&lng=-68.13333&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Jathi Qullu, 17,790 ft: [source](https://www.wikidata.org/wiki/Q18359089). Land 16 miles either side, west to east.
- Orange-tipped bumble bee (_Bombus opifex_): half its sightings 4,961 to 11,627 ft. [Taxon](https://www.inaturalist.org/taxa/523868), [photo](https://www.inaturalist.org/photos/34633413) (CC0, no rights reserved, uploaded by Alfredo F. Fuentes Claros).
- Chiguanco thrush (_Turdus chiguanco_): half its sightings 3,652 to 9,449 ft. [Taxon](https://www.inaturalist.org/taxa/12780), [photo](https://www.inaturalist.org/photos/174613038) (CC BY, Esteban Poveda).
- Bare-faced ground dove (_Metriopelia ceciliae_): half its sightings 8,281 to 12,582 ft. [Taxon](https://www.inaturalist.org/taxa/3316), [photo](https://www.inaturalist.org/photos/238416490) (CC BY, Leonel Roget).
- Black siskin (_Spinus atratus_): half its sightings 11,099 to 13,399 ft. [Taxon](https://www.inaturalist.org/taxa/145319), [photo](https://www.inaturalist.org/photos/594787850) (CC0, Naturalist Tours).
- Eristalis bogotensis (_Eristalis bogotensis_): half its sightings 9,357 to 11,542 ft. [Taxon](https://www.inaturalist.org/taxa/955159), [photo](https://www.inaturalist.org/photos/32019741) (CC BY, sandy-espinozaf).
- Peruvian Sierra-finch (_Phrygilus punensis_): half its sightings 11,611 to 13,458 ft. [Taxon](https://www.inaturalist.org/taxa/10085), [photo](https://www.inaturalist.org/photos/365597974) (CC BY, capacoscar).

#### More 48: Cusco (Cusco Department, Peru)

- Answer 11,150 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q5582862); [Wikidata item](https://www.wikidata.org/wiki/Q5582862). Tiles at the spot 11,158 ft. The six's own records there: 11,181 to 11,867 ft (68 records).
- Spot -13.51694, -71.97861; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-13.51694&lng=-71.97861&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Sinqa, 14,510 ft: [source](https://www.wikidata.org/wiki/Q16900217). Land 6 miles either side, northwest to southeast.
- Cinereous conebill (_Conirostrum cinereum_): half its sightings 1,969 to 10,453 ft. [Taxon](https://www.inaturalist.org/taxa/10012), [photo](https://www.inaturalist.org/photos/414265790) (CC BY, Esteban Poveda).
- Rufous-collared sparrow (_Zonotrichia capensis_): half its sightings 443 to 7,789 ft. [Taxon](https://www.inaturalist.org/taxa/9183), [photo](https://www.inaturalist.org/photos/112061150) (CC BY, Esteban Poveda).
- Band-tailed seedeater (_Catamenia analis_): half its sightings 2,979 to 9,902 ft. [Taxon](https://www.inaturalist.org/taxa/10541), [photo](https://www.inaturalist.org/photos/620741937) (CC BY, capacoscar).
- Chiguanco thrush (_Turdus chiguanco_): half its sightings 3,652 to 9,449 ft. [Taxon](https://www.inaturalist.org/taxa/12780), [photo](https://www.inaturalist.org/photos/174613038) (CC BY, Esteban Poveda).
- Peruvian Sierra-finch (_Phrygilus punensis_): half its sightings 11,611 to 13,458 ft. [Taxon](https://www.inaturalist.org/taxa/10085), [photo](https://www.inaturalist.org/photos/365597974) (CC BY, capacoscar).
- Andean silverspot (_Dione glycera_): half its sightings 8,340 to 10,085 ft. [Taxon](https://www.inaturalist.org/taxa/341450), [photo](https://www.inaturalist.org/photos/28756912) (CC BY-SA, Oscar Marín).

# How high: the rounds (data report)

Built 2026-11-29 by `scripts/build-how-high.mjs` from the spots in
`scripts/how-high-spots.json`, which `scripts/how-high-spots.mjs` found.

## Counts

- Daily rotation: 120 spots from 2026-11-28, so 120 days before a repeat, 11 of them above 10,000 ft. The first 15 are the launch set, unchanged but for photos and high point labels.
- More spots: 356, 29 of them above 10,000 ft, never used by the daily rotation, so 35 days of ten before a keen player meets a repeat. It stays hidden until it holds 400.
- 476 spots in 36 countries. 59 daily and 254 More spots in the US. 1178 species, each with one band and one photo everywhere it's used.

| Height (daily)      | Spots |
| ------------------- | ----- |
| below sea level     | 1     |
| 0 to 99 ft          | 27    |
| 100 to 1,999 ft     | 24    |
| 2,000 to 4,999 ft   | 23    |
| 5,000 to 7,999 ft   | 21    |
| 8,000 to 10,999 ft  | 15    |
| 11,000 to 13,999 ft | 8     |
| 14,000 ft and up    | 1     |

| Height (More)       | Spots |
| ------------------- | ----- |
| below sea level     | 0     |
| 0 to 99 ft          | 72    |
| 100 to 1,999 ft     | 107   |
| 2,000 to 4,999 ft   | 62    |
| 5,000 to 7,999 ft   | 62    |
| 8,000 to 10,999 ft  | 35    |
| 11,000 to 13,999 ft | 16    |
| 14,000 ft and up    | 2     |

## Sources

- Spots: Wikidata (CC0) places with a published height (P2044) and an English Wikipedia article: towns and villages, lakes and reservoirs, mountain passes, summits, gardens, observatories, hot springs, huts and ruins.
- Heights: AWS Terrain Tiles (terrarium, zoom 14 at the spot, zoom 13 for the land, zoom 10 for species records).
- Animals: iNaturalist research-grade records. The launch set and the first six More spots came through its API, the rest from iNaturalist's own open-data release (the 2026-11-27 copy in DuckDB): one scan for every record within 2 km of each queued spot, and a random 200 of each species' records worldwide for its band. Names and lead photos still came from the API, thirty taxa a request.
- Regions: Wikidata's current claims, checked against Natural Earth's states and provinces (1:10m) at the pin.
- Photos: iNaturalist's open-data bucket, CC0, CC BY or CC BY-SA.
- Feet figures: Wikidata claims in feet, US Wikipedia infoboxes that agree with Wikidata within 5 m, and three by hand: Mount Rainier 14,410 ft (National Park Service), Pikes Peak 14,115 ft (Forest Service), Telescope Peak 11,049 ft (National Park Service).

## What the automatic checks turned down

The finder started from 128,374 Wikidata places, kept 25,117 in busy iNaturalist cells whose tiles roughly agreed with their published height, and looked for a high point round 4,941 of them. The builder then turned down 915 spots:

- fewer than four of the six bands point near the answer: 333
- fewer than six animals with two records in the busiest month: 319
- published height more than 50 m from the tiles: 212
- the six's own records sit well above or below the spot: 40
- no records within 2 km in the local copy: 6
- the high point's published height and the tiles disagree by more than 120 m: 5

Every check runs on every build, for every round but the launch set: the published height within 50 m of the tiles, a published 0 refused where the tiles say more than 15 m, the high point within 120 m of the tiles, at least six animals, at least four of the six bands within half their width (and 350 m) of the answer, the spot within 120 m of the middle 80% of the six's own records round it, no species whose shown name carries a word of the spot's name or region, no two spots within 5 km, the two sets sharing no spot, the region's country where the pin is (within 3 km on a border) and its state not one Natural Earth puts only in another country, and the high point label on the highest land the line draws (within 100 ft, or the nearest named summit within 2 km of the top, or no label). The tests check the built sets again.

## Photos

1397 photos looked at by eye and passed, and 830 turned down in all (with why) in `src/lib/hobbies/how-high-photos.json`. Each photo was seen on a numbered contact sheet and its four corners, where a name or a web address sits: the first 1,324 passed thirty to a sheet, with the corners at the medium copy's own size and Tesseract OCR on the top and bottom fifths as a pointer, and the rest twelve to a sheet near full size, with the corners at the large copy's own size. Where a species' first photo failed, its next few candidates went on one sheet and the best was picked by eye.

## Known weak spots

- More spots holds 356 of the 400 it needs before it shows (`moreReady`), 29 of them above 10,000 ft. The test wants more than 8% of every set of 50 or more above 10,000 ft, so each high round makes room for about twelve low ones, and 400 needs 33. 153 more rounds are built and wait: Lawn Lake (10,991 ft) on a trout photo that isn't in a hand, 116 on a replacement for a photo turned down, and 36 on photos nobody has looked at yet. On 2026-11-29 the builder tried 131 more places above 10,000 ft and 14 passed every check. Wikidata's busy summits, range tops, huts and thin passes, towns and lakes almost all failed the bands check or had too few animals (6 of 114 passed, and looking 40 animals deep instead of 24 rescued none of 56 summits turned down for their bands). Famous high places looked up by hand did far better, 8 of 17: Chinchero, Málaga Pass and Humantay Lake near Cusco, Laguna de Limpiopungu under Cotopaxi, Chasm Lake, Lawn Lake and Boreas Pass in Colorado and the Gaylor Lakes above Tioga Pass.
- Answers sit within the builder's 50 m of the tiles at the pin, but 34 daily answers are more than 50 ft from the tiles there and 8 more than 120 ft (the 2026-11-29 audit: Punta Marguareis, Grazalema, Brian Head, Centennial, Montpellier, Mount Rushmore, Boerne, Romagnese). Only Grazalema and Punta Marguareis fall outside the 150 ft full-score window. A city's published height (Tokyo's 20 ft, Lahaina's 3 ft) often describes a different point than the pin.
- Bands for migratory birds lean low where winter feeder records outnumber breeding ones: dark-eyed junco, pine siskin and black-headed grosbeak. The yellow-billed pintail at Lake Tragadero (11,350 ft) has a band of 30 to 2,140 ft, true to its records but a heavy decoy.
- Twenty rounds have no high point label: their line rises past the listed summit to land with no named summit within 2 km of its top (Machu Picchu, Monteverde, Grand Canyon Village, Canberra, Conococha Lake, Monserrate and fourteen more). The land they draw is unchanged.
- Abra Pampa and Dochula Pass have no named summit on Wikidata within 40 km whose height the tiles agree with, so their line runs towards one within 80 km (Cerro Morado, Tserim Kang) and draws 41 miles either side, more than any other round (the next is 29).
- Six of the hand-picked high spots have no English Wikipedia article (Chinchero, Málaga Pass, Humantay Lake, Laguna de Limpiopungu, Chasm Lake and the Gaylor Lakes), so their name, position and published height come from Wikidata alone, checked against the tiles like every spot. Laguna de Limpiopungu reads Pichincha Province, where Natural Earth puts the pin, though the lagoon is known as part of Cotopaxi National Park.
- Names with "Pass" or "Col" stay, by Truman's call: a pass says mountain, not how high. So do species names with "mountain" or "alpine" in them.
- The daily set's new rounds add no spot below sea level and none above 13,290 ft. It reaches both ends only through the launch rounds (Furnace Creek, Pikes Peak).
- Regions are checked against Natural Earth's states and provinces at the pin. Border summits are where Wikidata's claims go wrong (Fellhorn read "Vorarlberg, Germany"). Eleven more such spots wait in the queue and are left out until fixed.
- US feet figures come from a Wikidata claim in feet, or the English Wikipedia infobox when it agrees with Wikidata within 5 m. Only Mount Rainier (14,410 ft), Pikes Peak (14,115 ft) and Telescope Peak (11,049 ft) were set by hand from the agency's page.
- OCR is only a pointer: at a confidence low enough to catch faint watermarks it reads texture as words in about half the photos, so every photo's four corners were looked at by eye instead.

## Audit sample

Forty rounds drawn at random (seed 20261129) from the 182 More spots added since 40c4f7a, each with its sources.

#### More 4: Live Oak (California)

- Answer 102 ft (published in feet): [source](https://www.wikidata.org/wiki/Q81644); [Wikidata item](https://www.wikidata.org/wiki/Q81644). Tiles at the spot 102 ft. The six's own records there: 30 to 138 ft (78 records).
- Spot 36.98111, -121.98028; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.98111&lng=-121.98028&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Loma Prieta, 3,786 ft: [source](https://en.wikipedia.org/wiki/Loma_Prieta). Land 14 miles either side, southwest to northeast.
- Black-headed grosbeak (_Pheucticus melanocephalus_): half its sightings 331 to 5,548 ft. [Taxon](https://www.inaturalist.org/taxa/10274), [photo](https://www.inaturalist.org/photos/836832) (CC BY-SA, Bill Bouton), 13 records here that month.
- Pacific spiketail (_Zoraena dorsalis_): half its sightings 502 to 4,554 ft. [Taxon](https://www.inaturalist.org/taxa/1578646), [photo](https://www.inaturalist.org/photos/1267948) (CC BY, John Hibbard), 9 records here that month.
- Western bluebird (_Sialia mexicana_): half its sightings 197 to 2,756 ft. [Taxon](https://www.inaturalist.org/taxa/12937), [photo](https://www.inaturalist.org/photos/38307578) (CC BY, Daniel Levitis), 25 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 9 records here that month.
- Brown-headed cowbird (_Molothrus ater_): half its sightings 207 to 1,089 ft. [Taxon](https://www.inaturalist.org/taxa/10373), [photo](https://www.inaturalist.org/photos/656878277) (CC BY, cello caruso-turiello), 11 records here that month.
- Umber skipper (_Lon melane_): half its sightings 66 to 679 ft. [Taxon](https://www.inaturalist.org/taxa/1081332), [photo](https://www.inaturalist.org/photos/1685024) (CC BY, John Hibbard), 11 records here that month.

#### More 12: Málaga (Andalusia, Spain)

- Answer 60 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q8851); [Wikidata item](https://www.wikidata.org/wiki/Q8851). Tiles at the spot 0 ft. The six's own records there: 0 to 102 ft (114 records).
- Spot 36.71667, -4.41667; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.71667&lng=-4.41667&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro del Moro, 3,190 ft: [source](https://www.wikidata.org/wiki/Q23983247). Land 15 miles either side, southwest to northeast.
- Orange-winged dropwing (_Trithemis kirbyi_): half its sightings 367 to 3,140 ft. [Taxon](https://www.inaturalist.org/taxa/114485), [photo](https://www.inaturalist.org/photos/55112031) (CC BY, Sunčana Bradley), 22 records here that month.
- Epaulet skimmer (_Orthetrum chrysostigma_): half its sightings 154 to 1,394 ft. [Taxon](https://www.inaturalist.org/taxa/107953), [photo](https://www.inaturalist.org/photos/12506204) (CC BY, Andre Hosper), 31 records here that month.
- Oriental hornet (_Vespa orientalis_): half its sightings 52 to 994 ft. [Taxon](https://www.inaturalist.org/taxa/83801), [photo](https://www.inaturalist.org/photos/18499296) (CC BY, Dr. Nasser Halaweh), 11 records here that month.
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark), 9 records here that month.
- Yellow-legged gull (_Larus michahellis_): half its sightings 10 to 151 ft. [Taxon](https://www.inaturalist.org/taxa/59202), [photo](https://www.inaturalist.org/photos/12831) (CC BY-SA, JÃ¶rg Hempel), 28 records here that month.
- Tripterygion tartessicum (_Tripterygion tartessicum_): half its sightings 7 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/446588), [photo](https://www.inaturalist.org/photos/690330380) (CC BY, Xavier Mas), 13 records here that month.

#### More 14: Le Mont-sur-Lausanne (Canton of Vaud, Switzerland)

- Answer 2,300 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q70221); [Wikidata item](https://www.wikidata.org/wiki/Q70221). Tiles at the spot 2,224 ft. The six's own records there: 2,195 to 2,572 ft (12 records).
- Spot 46.55, 6.63333; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=46.55&lng=6.63333&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Château d'Oche, 7,210 ft: [source](https://www.wikidata.org/wiki/Q2968301). Land 17 miles either side, north to south.
- Black arches (_Lymantria monacha_): half its sightings 285 to 2,343 ft. [Taxon](https://www.inaturalist.org/taxa/224214), [photo](https://www.inaturalist.org/photos/85836849) (CC BY, jlsnaddon), 2 records here that month.
- Jersey tiger (_Euplagia quadripunctaria_): half its sightings 249 to 1,624 ft. [Taxon](https://www.inaturalist.org/taxa/118936), [photo](https://www.inaturalist.org/photos/87474126) (CC0, Norrland), 2 records here that month.
- Golden-ringed dragonfly (_Cordulegaster boltonii_): half its sightings 276 to 1,585 ft. [Taxon](https://www.inaturalist.org/taxa/85057), [photo](https://www.inaturalist.org/photos/22504610) (CC BY, Barry Walter), 2 records here that month.
- Beautiful demoiselle (_Calopteryx virgo_): half its sightings 223 to 1,407 ft. [Taxon](https://www.inaturalist.org/taxa/61536), [photo](https://www.inaturalist.org/photos/10382314) (CC BY, Andre Hosper), 2 records here that month.
- Six-spot burnet (_Zygaena filipendulae_): half its sightings 108 to 1,138 ft. [Taxon](https://www.inaturalist.org/taxa/62083), [photo](https://www.inaturalist.org/photos/5287985) (CC BY-SA, JW.), 4 records here that month.
- Brown marmorated stink bug (_Halyomorpha halys_): half its sightings 256 to 909 ft. [Taxon](https://www.inaturalist.org/taxa/81923), [photo](https://www.inaturalist.org/photos/325725647) (CC BY, Kimberly), 2 records here that month.

#### More 23: Westminster (Colorado)

- Answer 5,380 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q948129); [Wikidata item](https://www.wikidata.org/wiki/Q948129). Tiles at the spot 5,377 ft. The six's own records there: 5,266 to 5,381 ft (15 records).
- Spot 39.83611, -105.03722; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.83611&lng=-105.03722&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Eldorado Mountain, 8,344 ft: [source](https://www.wikidata.org/wiki/Q5354108). Land 17 miles either side, west to east.
- Say's phoebe (_Sayornis saya_): half its sightings 423 to 4,626 ft. [Taxon](https://www.inaturalist.org/taxa/17009), [photo](https://www.inaturalist.org/photos/177575920) (CC BY, Bill Levine), 3 records here that month.
- Black-billed magpie (_Pica hudsonia_): half its sightings 2,178 to 6,109 ft. [Taxon](https://www.inaturalist.org/taxa/143853), [photo](https://www.inaturalist.org/photos/209864875) (CC BY, Bob Virag), 3 records here that month.
- Emma's dancer (_Argia emma_): half its sightings 456 to 3,967 ft. [Taxon](https://www.inaturalist.org/taxa/94542), [photo](https://www.inaturalist.org/photos/315132297) (CC BY-SA, Robert Webster), 2 records here that month.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 2 records here that month.
- Two-tailed swallowtail (_Papilio multicaudata_): half its sightings 4,262 to 7,037 ft. [Taxon](https://www.inaturalist.org/taxa/68263), [photo](https://www.inaturalist.org/photos/139662065) (CC0, Robbie Hannawacker), 3 records here that month.
- Civil rustic moth (_Caradrina montana_): half its sightings 853 to 3,304 ft. [Taxon](https://www.inaturalist.org/taxa/216095), [photo](https://www.inaturalist.org/photos/421683371) (CC0, Ben Keen), 2 records here that month.

#### More 38: Frankfurt (Hesse, Germany)

- Answer 370 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1794); [Wikidata item](https://www.wikidata.org/wiki/Q1794). Tiles at the spot 351 ft. The six's own records there: 322 to 367 ft (117 records).
- Spot 50.11056, 8.68222; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=50.11056&lng=8.68222&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Großer Feldberg, 2,880 ft: [source](https://www.wikidata.org/wiki/Q677873). Land 15 miles either side, northwest to southeast.
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark), 14 records here that month.
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa), 22 records here that month.
- Egyptian goose (_Alopochen aegyptiaca_): half its sightings 49 to 778 ft. [Taxon](https://www.inaturalist.org/taxa/72486), [photo](https://www.inaturalist.org/photos/13343366) (CC BY, Annika Lindqvist), 41 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 18 records here that month.
- Seven-spotted lady beetle (_Coccinella septempunctata_): half its sightings 98 to 745 ft. [Taxon](https://www.inaturalist.org/taxa/51702), [photo](https://www.inaturalist.org/photos/5873768) (CC BY, Katja Schulz), 7 records here that month.
- Grey heron (_Ardea cinerea_): half its sightings 30 to 581 ft. [Taxon](https://www.inaturalist.org/taxa/4954), [photo](https://www.inaturalist.org/photos/73516715) (CC BY, Frank Sengpiel), 15 records here that month.

#### More 40: Neu-Isenburg (Hesse, Germany)

- Answer 430 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q14920); [Wikidata item](https://www.wikidata.org/wiki/Q14920). Tiles at the spot 417 ft. The six's own records there: 410 to 449 ft (60 records).
- Spot 50.05576, 8.69708; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=50.05576&lng=8.69708&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Großer Feldberg, 2,880 ft: [source](https://www.wikidata.org/wiki/Q677873). Land 17 miles either side, northwest to southeast.
- German scorpionfly (_Panorpa germanica_): half its sightings 171 to 1,155 ft. [Taxon](https://www.inaturalist.org/taxa/326851), [photo](https://www.inaturalist.org/photos/24405407) (CC BY, Barry Walter), 10 records here that month.
- Canada goose (_Branta canadensis_): half its sightings 72 to 823 ft. [Taxon](https://www.inaturalist.org/taxa/7089), [photo](https://www.inaturalist.org/photos/1848145) (CC BY, Reinstein Woods Nature Preserve), 6 records here that month.
- European stag beetle (_Lucanus cervus_): half its sightings 285 to 974 ft. [Taxon](https://www.inaturalist.org/taxa/61749), [photo](https://www.inaturalist.org/photos/44792176) (CC BY, Liam Maguire), 6 records here that month.
- Black-headed cardinal beetle (_Pyrochroa coccinea_): half its sightings 210 to 823 ft. [Taxon](https://www.inaturalist.org/taxa/51680), [photo](https://www.inaturalist.org/photos/40320045) (CC BY, Barry Walter), 14 records here that month.
- Nettle weevil (_Phyllobius pomaceus_): half its sightings 161 to 623 ft. [Taxon](https://www.inaturalist.org/taxa/450664), [photo](https://www.inaturalist.org/photos/77178587) (CC BY, Arsen Vorobei), 12 records here that month.
- Mandarin duck (_Aix galericulata_): half its sightings 89 to 472 ft. [Taxon](https://www.inaturalist.org/taxa/7106), [photo](https://www.inaturalist.org/photos/171955255) (CC BY, Alexis Lours), 12 records here that month.

#### More 41: Offenbach am Main (Hesse, Germany)

- Answer 320 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3042); [Wikidata item](https://www.wikidata.org/wiki/Q3042). Tiles at the spot 361 ft. The six's own records there: 315 to 358 ft (87 records).
- Spot 50.1, 8.76667; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=50.1&lng=8.76667&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Altkönig, 2,620 ft: [source](https://www.wikidata.org/wiki/Q442204). Land 18 miles either side, northwest to southeast.
- Common froghopper (_Cercopis vulnerata_): half its sightings 246 to 1,414 ft. [Taxon](https://www.inaturalist.org/taxa/61862), [photo](https://www.inaturalist.org/photos/38005209) (CC0, Damiano Oldoni), 8 records here that month.
- Common winter damselfly (_Sympecma fusca_): half its sightings 253 to 1,119 ft. [Taxon](https://www.inaturalist.org/taxa/113497), [photo](https://www.inaturalist.org/photos/13970774) (CC BY, carnifex), 11 records here that month.
- Common blue damselfly (_Enallagma cyathigerum_): half its sightings 112 to 899 ft. [Taxon](https://www.inaturalist.org/taxa/99901), [photo](https://www.inaturalist.org/photos/11949302) (CC BY, Frank Sengpiel), 25 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 22 records here that month.
- Marmalade hover fly (_Episyrphus balteatus_): half its sightings 72 to 676 ft. [Taxon](https://www.inaturalist.org/taxa/52482), [photo](https://www.inaturalist.org/photos/43827195) (CC0, Iain Robson), 9 records here that month.
- Thick-legged flower beetle (_Oedemera nobilis_): half its sightings 82 to 518 ft. [Taxon](https://www.inaturalist.org/taxa/61844), [photo](https://www.inaturalist.org/photos/40135997) (CC0, Damiano Oldoni), 12 records here that month.

#### More 51: Tanque Verde (Arizona)

- Answer 2,671 ft (published in feet): [source](https://en.wikipedia.org/wiki/Tanque_Verde%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q1862070). Tiles at the spot 2,667 ft. The six's own records there: 2,690 to 2,726 ft (44 records).
- Spot 32.27111, -110.75139; November; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.27111&lng=-110.75139&radius=2&month=11&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Lemmon, 9,171 ft: [source](https://www.wikidata.org/wiki/Q59805). Land 14 miles either side, north to south.
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark), 8 records here that month.
- Broad-billed hummingbird (_Cynanthus latirostris_): half its sightings 2,467 to 6,608 ft. [Taxon](https://www.inaturalist.org/taxa/6141), [photo](https://www.inaturalist.org/photos/8167031) (CC BY-SA, Fyn Kynd), 5 records here that month.
- Ladder-backed woodpecker (_Dryobates scalaris_): half its sightings 968 to 4,997 ft. [Taxon](https://www.inaturalist.org/taxa/792986), [photo](https://www.inaturalist.org/photos/41234819) (CC BY, Bill Levine), 6 records here that month.
- Curve-billed thrasher (_Toxostoma curvirostre_): half its sightings 2,441 to 6,168 ft. [Taxon](https://www.inaturalist.org/taxa/14912), [photo](https://www.inaturalist.org/photos/305618444) (CC BY, Clifton Ladd, C.W.B.), 8 records here that month.
- Cactus wren (_Campylorhynchus brunneicapillus_): half its sightings 1,112 to 4,541 ft. [Taxon](https://www.inaturalist.org/taxa/7470), [photo](https://www.inaturalist.org/photos/16039225) (CC BY, Bill Levine), 6 records here that month.
- Western bluebird (_Sialia mexicana_): half its sightings 197 to 2,756 ft. [Taxon](https://www.inaturalist.org/taxa/12937), [photo](https://www.inaturalist.org/photos/38307578) (CC BY, Daniel Levitis), 11 records here that month.

#### More 65: Cochabamba (Cochabamba Department, Bolivia)

- Answer 8,390 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q183124); [Wikidata item](https://www.wikidata.org/wiki/Q183124). Tiles at the spot 8,474 ft. The six's own records there: 8,458 to 8,553 ft (84 records).
- Spot -17.39354, -66.15701; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-17.39354&lng=-66.15701&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Awila Wachana Punta, 15,490 ft: [source](https://www.wikidata.org/wiki/Q25104253). Land 18 miles either side, northwest to southeast.
- Rufous-collared sparrow (_Zonotrichia capensis_): half its sightings 443 to 7,789 ft. [Taxon](https://www.inaturalist.org/taxa/9183), [photo](https://www.inaturalist.org/photos/112061150) (CC BY, Esteban Poveda), 16 records here that month.
- Subtropical lady (_Vanessa carye_): half its sightings 148 to 7,044 ft. [Taxon](https://www.inaturalist.org/taxa/330438), [photo](https://www.inaturalist.org/photos/132654448) (CC BY, Benjamin Bender), 4 records here that month.
- Orange-tipped bumble bee (_Bombus opifex_): half its sightings 4,961 to 11,627 ft. [Taxon](https://www.inaturalist.org/taxa/523868), [photo](https://www.inaturalist.org/photos/34633413) (CC0, no rights reserved, uploaded by Alfredo F. Fuentes Claros), 2 records here that month.
- Eared dove (_Zenaida auriculata_): half its sightings 95 to 5,085 ft. [Taxon](https://www.inaturalist.org/taxa/3439), [photo](https://www.inaturalist.org/photos/214250279) (CC BY, Daniel Hincapie), 39 records here that month.
- White-bellied hummingbird (_Elliotomyia chionogaster_): half its sightings 3,366 to 7,730 ft. [Taxon](https://www.inaturalist.org/taxa/1289637), [photo](https://www.inaturalist.org/photos/456397361) (CC BY, Rosario Douglas), 10 records here that month.
- Saffron finch (_Sicalis flaveola_): half its sightings 89 to 2,871 ft. [Taxon](https://www.inaturalist.org/taxa/9864), [photo](https://www.inaturalist.org/photos/220765971) (CC BY-SA, Alejandro Bayer Tamayo), 13 records here that month.

#### More 69: Cuenca (Azuay Province, Ecuador)

- Answer 8,370 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q54886); [Wikidata item](https://www.wikidata.org/wiki/Q54886). Tiles at the spot 8,356 ft. The six's own records there: 8,291 to 8,320 ft (65 records).
- Spot -2.89741, -79.00448; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-2.89741&lng=-79.00448&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 15 miles either side, southwest to northeast.
- Rufous-collared sparrow (_Zonotrichia capensis_): half its sightings 443 to 7,789 ft. [Taxon](https://www.inaturalist.org/taxa/9183), [photo](https://www.inaturalist.org/photos/112061150) (CC BY, Esteban Poveda), 14 records here that month.
- Subtropical lady (_Vanessa carye_): half its sightings 148 to 7,044 ft. [Taxon](https://www.inaturalist.org/taxa/330438), [photo](https://www.inaturalist.org/photos/132654448) (CC BY, Benjamin Bender), 5 records here that month.
- Chiguanco thrush (_Turdus chiguanco_): half its sightings 3,652 to 9,449 ft. [Taxon](https://www.inaturalist.org/taxa/12780), [photo](https://www.inaturalist.org/photos/174613038) (CC BY, Esteban Poveda), 5 records here that month.
- Juno silverspot (_Dione juno_): half its sightings 1,923 to 6,476 ft. [Taxon](https://www.inaturalist.org/taxa/130451), [photo](https://www.inaturalist.org/photos/3711641) (CC BY, Laura Gaudette), 14 records here that month.
- Golden grosbeak (_Pheucticus chrysogaster_): half its sightings 4,360 to 8,406 ft. [Taxon](https://www.inaturalist.org/taxa/10270), [photo](https://www.inaturalist.org/photos/558891158) (CC BY, Dan Vickers), 3 records here that month.
- Sparkling violetear (_Colibri coruscans_): half its sightings 7,257 to 9,662 ft. [Taxon](https://www.inaturalist.org/taxa/6072), [photo](https://www.inaturalist.org/photos/414286183) (CC BY, Esteban Poveda), 24 records here that month.

#### More 79: Tacoma (Washington)

- Answer 200 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q199797); [Wikidata item](https://www.wikidata.org/wiki/Q199797). Tiles at the spot 305 ft. The six's own records there: 13 to 361 ft (44 records).
- Spot 47.2525, -122.4475; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.2525&lng=-122.4475&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Pinnacle Peak, 1,801 ft: [source](https://www.wikidata.org/wiki/Q49062167). Land 27 miles either side, west to east.
- Dark-eyed junco (_Junco hyemalis_): half its sightings 194 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/10094), [photo](https://www.inaturalist.org/photos/1578798) (CC BY, Laura Clark), 9 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 4 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 9 records here that month.
- European starling (_Sturnus vulgaris_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/14850), [photo](https://www.inaturalist.org/photos/1188108) (CC BY, Jon Sullivan), 4 records here that month.
- Eastern cottontail (_Sylvilagus floridanus_): half its sightings 115 to 702 ft. [Taxon](https://www.inaturalist.org/taxa/43111), [photo](https://www.inaturalist.org/photos/1955176) (CC BY, Laura Clark), 4 records here that month.
- Horned nudibranch (_Hermissenda crassicornis_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/495552), [photo](https://www.inaturalist.org/photos/413731808) (CC BY, giantcicada), 14 records here that month.

#### More 86: Seat Pleasant (Maryland)

- Answer 108 ft (published in feet): [source](https://en.wikipedia.org/wiki/Seat_Pleasant%2C_Maryland); [Wikidata item](https://www.wikidata.org/wiki/Q753716). Tiles at the spot 115 ft. The six's own records there: 128 to 144 ft (16 records).
- Spot 38.8953, -76.9022; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.8953&lng=-76.9022&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Saint Alban, 380 ft: [source](https://www.wikidata.org/wiki/Q31550862). Land 11 miles either side, west to east.
- Variegated fritillary (_Euptoieta claudia_): half its sightings 367 to 1,283 ft. [Taxon](https://www.inaturalist.org/taxa/68244), [photo](https://www.inaturalist.org/photos/2022334) (CC BY, Laura Clark), 4 records here that month.
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson), 2 records here that month.
- Black swallowtail (_Papilio polyxenes_): half its sightings 243 to 955 ft. [Taxon](https://www.inaturalist.org/taxa/58523), [photo](https://www.inaturalist.org/photos/3865869) (CC BY, Laura Clark), 3 records here that month.
- Huron skipper (_Atalopedes huron_): half its sightings 276 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/1455248), [photo](https://www.inaturalist.org/photos/5180005) (CC BY, Carrie Seltzer), 3 records here that month.
- Eastern tailed-blue (_Everes comyntas_): half its sightings 308 to 906 ft. [Taxon](https://www.inaturalist.org/taxa/58555), [photo](https://www.inaturalist.org/photos/3568342) (CC BY, Laura Clark), 2 records here that month.
- Northern paper wasp (_Polistes fuscatus_): half its sightings 308 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/52757), [photo](https://www.inaturalist.org/photos/1386034) (CC BY, Bill Keim), 2 records here that month.

#### More 89: Antigua Guatemala (Sacatepéquez Department, Guatemala)

- Answer 5,190 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q212773); [Wikidata item](https://www.wikidata.org/wiki/Q212773). Tiles at the spot 5,026 ft. The six's own records there: 5,026 to 5,574 ft (50 records).
- Spot 14.5575, -90.73333; November; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=14.5575&lng=-90.73333&radius=2&month=11&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Acatenango, 13,040 ft: [source](https://www.wikidata.org/wiki/Q338192). Land 12 miles either side, west to east.
- Inca dove (_Columbina inca_): half its sightings 220 to 5,958 ft. [Taxon](https://www.inaturalist.org/taxa/3544), [photo](https://www.inaturalist.org/photos/2921925) (CC BY-SA, Gonzalo Zepeda Martínez), 8 records here that month.
- Western tanager (_Piranga ludoviciana_): half its sightings 584 to 5,272 ft. [Taxon](https://www.inaturalist.org/taxa/9919), [photo](https://www.inaturalist.org/photos/128911726) (CC0, Julie Mount), 7 records here that month.
- Townsend's warbler (_Setophaga townsendi_): half its sightings 102 to 4,770 ft. [Taxon](https://www.inaturalist.org/taxa/145255), [photo](https://www.inaturalist.org/photos/79147739) (CC BY, Juli Mallett), 12 records here that month.
- Acorn woodpecker (_Melanerpes formicivorus_): half its sightings 430 to 4,836 ft. [Taxon](https://www.inaturalist.org/taxa/18209), [photo](https://www.inaturalist.org/photos/3085) (CC BY, Dmitry Mozzherin), 7 records here that month.
- Golden-fronted woodpecker (_Melanerpes aurifrons_): half its sightings 85 to 3,766 ft. [Taxon](https://www.inaturalist.org/taxa/18167), [photo](https://www.inaturalist.org/photos/13023672) (CC0, Mike Mullins), 10 records here that month.
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark), 6 records here that month.

#### More 90: Ashburn (Virginia)

- Answer 300 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q724884); [Wikidata item](https://www.wikidata.org/wiki/Q724884). Tiles at the spot 295 ft. The six's own records there: 253 to 292 ft (116 records).
- Spot 39.0436, -77.4875; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.0436&lng=-77.4875&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Hogback Mountain, 670 ft: [source](https://www.wikidata.org/wiki/Q5877149). Land 9 miles either side, northwest to southeast.
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas), 48 records here that month.
- Ruby-throated hummingbird (_Archilochus colubris_): half its sightings 197 to 892 ft. [Taxon](https://www.inaturalist.org/taxa/6432), [photo](https://www.inaturalist.org/photos/1803194) (CC BY, Laura Clark), 11 records here that month.
- Red-spotted admiral (_Limenitis arthemis_): half its sightings 384 to 1,070 ft. [Taxon](https://www.inaturalist.org/taxa/60607), [photo](https://www.inaturalist.org/photos/2130437) (CC BY, Laura Clark), 12 records here that month.
- Huron skipper (_Atalopedes huron_): half its sightings 276 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/1455248), [photo](https://www.inaturalist.org/photos/5180005) (CC BY, Carrie Seltzer), 22 records here that month.
- Common eastern bumble bee (_Bombus impatiens_): half its sightings 213 to 860 ft. [Taxon](https://www.inaturalist.org/taxa/118970), [photo](https://www.inaturalist.org/photos/4281239) (CC BY, Carrie Seltzer), 12 records here that month.
- Eastern carpenter bee (_Xylocopa virginica_): half its sightings 197 to 787 ft. [Taxon](https://www.inaturalist.org/taxa/51110), [photo](https://www.inaturalist.org/photos/33118717) (CC BY, Christopher Eliot), 11 records here that month.

#### More 98: Manchester (England, United Kingdom)

- Answer 120 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q18125); [Wikidata item](https://www.wikidata.org/wiki/Q18125). Tiles at the spot 131 ft. The six's own records there: 85 to 141 ft (65 records).
- Spot 53.47944, -2.24528; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=53.47944&lng=-2.24528&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Black Chew Head, 1,780 ft: [source](https://www.wikidata.org/wiki/Q4920526). Land 16 miles either side, west to east.
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa), 9 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 15 records here that month.
- Eurasian magpie (_Pica pica_): half its sightings 98 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/891696), [photo](https://www.inaturalist.org/photos/28292251) (CC BY, Kai Löhr), 8 records here that month.
- Red admiral (_Vanessa atalanta_): half its sightings 135 to 741 ft. [Taxon](https://www.inaturalist.org/taxa/49133), [photo](https://www.inaturalist.org/photos/53928483) (CC BY-SA, Gilles San Martin), 5 records here that month.
- Green shield bug (_Palomena prasina_): half its sightings 118 to 682 ft. [Taxon](https://www.inaturalist.org/taxa/62060), [photo](https://www.inaturalist.org/photos/24057859) (CC BY, Stephanie G. Williams), 6 records here that month.
- Cinnabar moth (_Tyria jacobaeae_): half its sightings 69 to 397 ft. [Taxon](https://www.inaturalist.org/taxa/51781), [photo](https://www.inaturalist.org/photos/30061012) (CC BY, Barry Walter), 22 records here that month.

#### More 123: Thorofare (New Jersey)

- Answer 20 ft (published in feet): [source](https://en.wikipedia.org/wiki/Thorofare%2C_New_Jersey); [Wikidata item](https://www.wikidata.org/wiki/Q7796611). Tiles at the spot 20 ft. The six's own records there: 7 to 23 ft (21 records).
- Spot 39.8422, -75.1964; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.8422&lng=-75.1964&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Ebright Azimuth, 448 ft: [source](https://en.wikipedia.org/wiki/Ebright_Azimuth). Land 20 miles either side, west to east.
- Wild turkey (_Meleagris gallopavo_): half its sightings 240 to 1,135 ft. [Taxon](https://www.inaturalist.org/taxa/906), [photo](https://www.inaturalist.org/photos/1241616) (CC BY, Bill Keim), 3 records here that month.
- Blue dasher (_Pachydiplax longipennis_): half its sightings 75 to 784 ft. [Taxon](https://www.inaturalist.org/taxa/59774), [photo](https://www.inaturalist.org/photos/1807075) (CC BY, Laura Clark), 3 records here that month.
- Red-spotted admiral (_Limenitis arthemis_): half its sightings 384 to 1,070 ft. [Taxon](https://www.inaturalist.org/taxa/60607), [photo](https://www.inaturalist.org/photos/2130437) (CC BY, Laura Clark), 3 records here that month.
- Bald-faced hornet (_Dolichovespula maculata_): half its sightings 246 to 863 ft. [Taxon](https://www.inaturalist.org/taxa/52911), [photo](https://www.inaturalist.org/photos/46048763) (CC BY, Carrie Seltzer), 3 records here that month.
- Giant sweat bee (_Dieunomia heteropoda_): half its sightings 82 to 623 ft. [Taxon](https://www.inaturalist.org/taxa/308859), [photo](https://www.inaturalist.org/photos/411700410) (CC BY, Michelle Orcutt), 5 records here that month.
- Hackberry emperor (_Asterocampa celtis_): half its sightings 499 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/68264), [photo](https://www.inaturalist.org/photos/16143308) (CC BY, Susan Berg), 4 records here that month.

#### More 133: Little Rock (Arkansas)

- Answer 330 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q33405); [Wikidata item](https://www.wikidata.org/wiki/Q33405). Tiles at the spot 335 ft. The six's own records there: 335 to 335 ft (82 records).
- Spot 34.74444, -92.28806; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.74444&lng=-92.28806&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Shinall Mountain, 1,068 ft: [source](https://www.wikidata.org/wiki/Q7497252). Land 15 miles either side, west to east.
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark), 20 records here that month.
- Mississippi kite (_Ictinia mississippiensis_): half its sightings 266 to 1,001 ft. [Taxon](https://www.inaturalist.org/taxa/5416), [photo](https://www.inaturalist.org/photos/19451797) (CC BY, Laura Clark), 17 records here that month.
- Blue dasher (_Pachydiplax longipennis_): half its sightings 75 to 784 ft. [Taxon](https://www.inaturalist.org/taxa/59774), [photo](https://www.inaturalist.org/photos/1807075) (CC BY, Laura Clark), 10 records here that month.
- Spotted pink lady beetle (_Coleomegilla maculata_): half its sightings 279 to 896 ft. [Taxon](https://www.inaturalist.org/taxa/126267), [photo](https://www.inaturalist.org/photos/9372609) (CC BY, Dan MacNeal), 9 records here that month.
- Broad-headed sharpshooter (_Oncometopia orbona_): half its sightings 200 to 761 ft. [Taxon](https://www.inaturalist.org/taxa/133102), [photo](https://www.inaturalist.org/photos/20001669) (CC BY, Lisa Winnett-Pequeno), 13 records here that month.
- Lateral-lined sharpshooter (_Cuerna costalis_): half its sightings 374 to 810 ft. [Taxon](https://www.inaturalist.org/taxa/132083), [photo](https://www.inaturalist.org/photos/241751859) (CC BY, Christopher Zacharias), 13 records here that month.

#### More 137: Milwaukee (Wisconsin)

- Answer 617 ft (published in feet): [source](https://en.wikipedia.org/wiki/Milwaukee); [Wikidata item](https://www.wikidata.org/wiki/Q37836). Tiles at the spot 673 ft. The six's own records there: 653 to 722 ft (28 records).
- Spot 43.05, -87.95; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=43.05&lng=-87.95&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Lapham Hill, 1,230 ft: [source](https://www.wikidata.org/wiki/Q49043482). Land 26 miles either side, west to east.
- Painted lady (_Vanessa cardui_): half its sightings 171 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/48548), [photo](https://www.inaturalist.org/photos/225355906) (CC BY, L.J. Lamera), 3 records here that month.
- White-breasted nuthatch (_Sitta carolinensis_): half its sightings 276 to 1,020 ft. [Taxon](https://www.inaturalist.org/taxa/14801), [photo](https://www.inaturalist.org/photos/58018226) (CC BY, stephen), 2 records here that month.
- Small milkweed bug (_Lygaeus kalmii_): half its sightings 282 to 1,014 ft. [Taxon](https://www.inaturalist.org/taxa/62045), [photo](https://www.inaturalist.org/photos/5093042) (CC0, no rights reserved, uploaded by Jesse Rorabaugh), 3 records here that month.
- Common eastern bumble bee (_Bombus impatiens_): half its sightings 213 to 860 ft. [Taxon](https://www.inaturalist.org/taxa/118970), [photo](https://www.inaturalist.org/photos/4281239) (CC BY, Carrie Seltzer), 12 records here that month.
- Peck's skipper (_Polites peckius_): half its sightings 292 to 879 ft. [Taxon](https://www.inaturalist.org/taxa/133631), [photo](https://www.inaturalist.org/photos/10294501) (CC0, Andy Wilson), 5 records here that month.
- Goldenrod soldier beetle (_Chauliognathus pensylvanicus_): half its sightings 535 to 961 ft. [Taxon](https://www.inaturalist.org/taxa/216649), [photo](https://www.inaturalist.org/photos/602935258) (CC BY, Wildreturn), 3 records here that month.

#### More 139: El Granada (California)

- Answer 39 ft (published in feet): [source](https://www.wikidata.org/wiki/Q1324217); [Wikidata item](https://www.wikidata.org/wiki/Q1324217). Tiles at the spot 43 ft. The six's own records there: 0 to 13 ft (263 records).
- Spot 37.50278, -122.46829; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.50278&lng=-122.46829&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Montara Mountain, 1,901 ft: [source](https://www.wikidata.org/wiki/Q6904452). Land 5 miles either side, southwest to northeast.
- Great blue heron (_Ardea herodias_): half its sightings 23 to 722 ft. [Taxon](https://www.inaturalist.org/taxa/4956), [photo](https://www.inaturalist.org/photos/452211592) (CC BY-SA, Basar), 45 records here that month.
- Black-bellied plover (_Pluvialis squatarola_): half its sightings 3 to 33 ft. [Taxon](https://www.inaturalist.org/taxa/4892), [photo](https://www.inaturalist.org/photos/2354376) (CC BY, Laura Clark), 49 records here that month.
- Brandt's cormorant (_Urile penicillatus_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/1289607), [photo](https://www.inaturalist.org/photos/13020829) (CC0, Andy Kleinhesselink), 23 records here that month.
- California sea lion (_Zalophus californianus_): half its sightings 0 to 23 ft. [Taxon](https://www.inaturalist.org/taxa/41740), [photo](https://www.inaturalist.org/photos/43478485) (CC BY, Henrik Kibak), 30 records here that month.
- Elegant tern (_Thalasseus elegans_): half its sightings 0 to 16 ft. [Taxon](https://www.inaturalist.org/taxa/144542), [photo](https://www.inaturalist.org/photos/286900157) (CC BY, Diego Maldonado de la Torre), 70 records here that month.
- Harbor seal (_Phoca vitulina_): half its sightings 0 to 13 ft. [Taxon](https://www.inaturalist.org/taxa/41708), [photo](https://www.inaturalist.org/photos/11376260) (CC0, Alan Kneidel), 46 records here that month.

#### More 145: Alhambra (California)

- Answer 492 ft (published in feet): [source](https://en.wikipedia.org/wiki/Alhambra%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q752681). Tiles at the spot 449 ft. The six's own records there: 417 to 522 ft (41 records).
- Spot 34.08194, -118.135; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.08194&lng=-118.135&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gabriel Peak, 6,164 ft: [source](https://www.wikidata.org/wiki/Q7414208). Land 14 miles either side, south to north.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 6 records here that month.
- White-crowned sparrow (_Zonotrichia leucophrys_): half its sightings 95 to 1,752 ft. [Taxon](https://www.inaturalist.org/taxa/9176), [photo](https://www.inaturalist.org/photos/27928) (CC BY, Mike Baird), 5 records here that month.
- Southern alligator lizard (_Elgaria multicarinata_): half its sightings 171 to 1,096 ft. [Taxon](https://www.inaturalist.org/taxa/32055), [photo](https://www.inaturalist.org/photos/6926027) (CC BY, Alex Abair), 5 records here that month.
- California towhee (_Melozone crissalis_): half its sightings 72 to 814 ft. [Taxon](https://www.inaturalist.org/taxa/73044), [photo](https://www.inaturalist.org/photos/22564424) (CC BY, Bill Levine), 6 records here that month.
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark), 10 records here that month.
- Pond slider (_Trachemys scripta_): half its sightings 66 to 656 ft. [Taxon](https://www.inaturalist.org/taxa/39782), [photo](https://www.inaturalist.org/photos/120834277) (CC0, no rights reserved, uploaded by Glenn Berry), 9 records here that month.

#### More 171: Ciudad Juárez (Chihuahua, Mexico)

- Answer 3,730 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q26590); [Wikidata item](https://www.wikidata.org/wiki/Q26590). Tiles at the spot 3,763 ft. The six's own records there: 3,684 to 3,796 ft (14 records).
- Spot 31.6685, -106.42; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=31.6685&lng=-106.42&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point North Franklin Mountain, 7,192 ft: [source](https://www.wikidata.org/wiki/Q7055443). Land 20 miles either side, north to south.
- Mexican duck (_Anas diazi_): half its sightings 3,681 to 7,133 ft. [Taxon](https://www.inaturalist.org/taxa/827372), [photo](https://www.inaturalist.org/photos/714270685) (CC0, no rights reserved), 4 records here that month.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 2 records here that month.
- Dainty sulphur (_Nathalis iole_): half its sightings 404 to 3,576 ft. [Taxon](https://www.inaturalist.org/taxa/51773), [photo](https://www.inaturalist.org/photos/193054098) (CC BY, Claire Herzog), 2 records here that month.
- Phytocoris ramosus (_Phytocoris ramosus_): half its sightings 1,565 to 4,203 ft. [Taxon](https://www.inaturalist.org/taxa/367293), [photo](https://www.inaturalist.org/photos/664112294) (CC BY, Rosario Douglas), 2 records here that month.
- American coot (_Fulica americana_): half its sightings 43 to 2,503 ft. [Taxon](https://www.inaturalist.org/taxa/473), [photo](https://www.inaturalist.org/photos/690792) (CC BY, Ken-ichi Ueda), 2 records here that month.
- Great-tailed grackle (_Quiscalus mexicanus_): half its sightings 52 to 2,359 ft. [Taxon](https://www.inaturalist.org/taxa/9607), [photo](https://www.inaturalist.org/photos/216292658) (CC BY, Anthony Batista), 2 records here that month.

#### More 181: Abyss Pool (Yellowstone National Park, Wyoming)

- Answer 7,760 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q4670739); [Wikidata item](https://www.wikidata.org/wiki/Q4670739). Tiles at the spot 7,759 ft. The six's own records there: 7,792 to 8,058 ft (257 records).
- Spot 44.41823, -110.57244; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=44.41823&lng=-110.57244&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Sheridan, 10,313 ft: [source](https://en.wikipedia.org/wiki/Mount_Sheridan). Land 13 miles either side, north to south.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon), 19 records here that month.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger), 91 records here that month.
- American bison (_Bos bison_): half its sightings 1,637 to 6,624 ft. [Taxon](https://www.inaturalist.org/taxa/208700), [photo](https://www.inaturalist.org/photos/297923496) (CC0, no rights reserved, uploaded by Kathlin Simpkins), 88 records here that month.
- Mountain bluebird (_Sialia currucoides_): half its sightings 2,612 to 6,552 ft. [Taxon](https://www.inaturalist.org/taxa/12936), [photo](https://www.inaturalist.org/photos/369985509) (CC BY, John Krampl), 19 records here that month.
- Pronghorn (_Antilocapra americana_): half its sightings 3,327 to 6,227 ft. [Taxon](https://www.inaturalist.org/taxa/42429), [photo](https://www.inaturalist.org/photos/191183308) (CC BY, RJ Baltierra), 17 records here that month.
- Uinta ground squirrel (_Urocitellus armatus_): half its sightings 6,470 to 7,589 ft. [Taxon](https://www.inaturalist.org/taxa/179994), [photo](https://www.inaturalist.org/photos/461963645) (CC BY, Dan Vickers), 23 records here that month.

#### More 189: Beverly Hills (California)

- Answer 259 ft (published in feet): [source](https://en.wikipedia.org/wiki/Beverly_Hills%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q127856). Tiles at the spot 253 ft. The six's own records there: 240 to 256 ft (162 records).
- Spot 34.07306, -118.39944; March; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.07306&lng=-118.39944&radius=2&month=3&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Saddle Peak, 2,805 ft: [source](https://www.wikidata.org/wiki/Q7397711). Land 18 miles either side, west to east.
- Bushtit (_Psaltriparus minimus_): half its sightings 95 to 4,980 ft. [Taxon](https://www.inaturalist.org/taxa/7266), [photo](https://www.inaturalist.org/photos/23527028) (CC0, Anne Parsons), 2 records here that month.
- Red-tailed hawk (_Buteo jamaicensis_): half its sightings 144 to 1,280 ft. [Taxon](https://www.inaturalist.org/taxa/5212), [photo](https://www.inaturalist.org/photos/1504754) (CC BY, Bill Keim), 2 records here that month.
- Southern alligator lizard (_Elgaria multicarinata_): half its sightings 171 to 1,096 ft. [Taxon](https://www.inaturalist.org/taxa/32055), [photo](https://www.inaturalist.org/photos/6926027) (CC BY, Alex Abair), 5 records here that month.
- California towhee (_Melozone crissalis_): half its sightings 72 to 814 ft. [Taxon](https://www.inaturalist.org/taxa/73044), [photo](https://www.inaturalist.org/photos/22564424) (CC BY, Bill Levine), 4 records here that month.
- Song sparrow (_Melospiza melodia_): half its sightings 59 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/9100), [photo](https://www.inaturalist.org/photos/11829659) (CC BY, Laura Clark), 2 records here that month.
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz), 147 records here that month.

#### More 202: Mount Grappa (Veneto, Italy)

- Answer 5,830 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q701820); [Wikidata item](https://www.wikidata.org/wiki/Q701820). Tiles at the spot 5,741 ft. The six's own records there: 4,783 to 5,630 ft (37 records).
- Spot 45.87333, 11.79917; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=45.87333&lng=11.79917&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Monte Coppolo - Cópól, 6,790 ft: [source](https://www.wikidata.org/wiki/Q24937268). Land 18 miles either side, north to south.
- Tufted skipper (_Muschampia floccifera_): half its sightings 636 to 4,692 ft. [Taxon](https://www.inaturalist.org/taxa/1321828), [photo](https://www.inaturalist.org/photos/76754210) (CC0, Johannes), 5 records here that month.
- Chalkhill blue (_Polyommatus coridon_): half its sightings 866 to 4,813 ft. [Taxon](https://www.inaturalist.org/taxa/109983), [photo](https://www.inaturalist.org/photos/28415955) (CC BY, carnifex), 7 records here that month.
- Large wall brown (_Lasiommata maera_): half its sightings 531 to 4,452 ft. [Taxon](https://www.inaturalist.org/taxa/123629), [photo](https://www.inaturalist.org/photos/48860768) (CC BY, Céline), 9 records here that month.
- Woodland ringlet (_Erebia medusa_): half its sightings 1,637 to 4,967 ft. [Taxon](https://www.inaturalist.org/taxa/333774), [photo](https://www.inaturalist.org/photos/36360397) (CC BY-SA, Gilles San Martin), 4 records here that month.
- Apollo (_Parnassius apollo_): half its sightings 2,848 to 6,070 ft. [Taxon](https://www.inaturalist.org/taxa/108799), [photo](https://www.inaturalist.org/photos/214845379) (CC BY, Марина), 5 records here that month.
- Northern chamois (_Rupicapra rupicapra_): half its sightings 4,409 to 6,421 ft. [Taxon](https://www.inaturalist.org/taxa/42347), [photo](https://www.inaturalist.org/photos/456684191) (CC BY-SA, Giles Laurent), 7 records here that month.

#### More 211: San Jose (California)

- Answer 80 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q16553); [Wikidata item](https://www.wikidata.org/wiki/Q16553). Tiles at the spot 125 ft. The six's own records there: 115 to 226 ft (36 records).
- Spot 37.30417, -121.87278; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.30417&lng=-121.87278&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Hamilton, 4,350 ft: [source](https://www.wikidata.org/wiki/Q1950508). Land 15 miles either side, west to east.
- Arizona mantis (_Stagmomantis limbata_): half its sightings 292 to 2,959 ft. [Taxon](https://www.inaturalist.org/taxa/121308), [photo](https://www.inaturalist.org/photos/11906241) (CC BY, Katja Schulz), 6 records here that month.
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard), 3 records here that month.
- Yellow-rumped warbler (_Setophaga coronata_): half its sightings 105 to 1,224 ft. [Taxon](https://www.inaturalist.org/taxa/145245), [photo](https://www.inaturalist.org/photos/442752262) (CC BY, Dan Vickers), 11 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 5 records here that month.
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark), 6 records here that month.
- Argentine ant (_Linepithema humile_): half its sightings 59 to 545 ft. [Taxon](https://www.inaturalist.org/taxa/68165), [photo](https://www.inaturalist.org/photos/40081268) (CC0, Andy Kleinhesselink), 5 records here that month.

#### More 213: Las Lomas (California)

- Answer 43 ft (published in feet): [source](https://en.wikipedia.org/wiki/Las_Lomas%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q3460997). Tiles at the spot 33 ft. The six's own records there: 10 to 292 ft (17 records).
- Spot 36.86528, -121.73389; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.86528&lng=-121.73389&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Fremont Peak, 3,173 ft: [source](https://www.wikidata.org/wiki/Q5501612). Land 17 miles either side, northwest to southeast.
- Western terrestrial garter snake (_Thamnophis elegans_): half its sightings 1,276 to 5,643 ft. [Taxon](https://www.inaturalist.org/taxa/28398), [photo](https://www.inaturalist.org/photos/48379) (CC0, no rights reserved), 3 records here that month.
- Pacific chorus frog (_Pseudacris regilla_): half its sightings 194 to 1,755 ft. [Taxon](https://www.inaturalist.org/taxa/24259), [photo](https://www.inaturalist.org/photos/14260127) (CC BY, Brook), 3 records here that month.
- Giant water scavenger beetle (_Hydrophilus triangularis_): half its sightings 420 to 1,827 ft. [Taxon](https://www.inaturalist.org/taxa/221649), [photo](https://www.inaturalist.org/photos/380282749) (CC BY, Adrienne van den Beemt), 2 records here that month.
- Disintegrated diving beetle (_Agabus disintegratus_): half its sightings 272 to 1,181 ft. [Taxon](https://www.inaturalist.org/taxa/212610), [photo](https://www.inaturalist.org/photos/607720503) (CC0, JD Flores), 2 records here that month.
- Threespine stickleback (_Gasterosteus aculeatus_): half its sightings 16 to 246 ft. [Taxon](https://www.inaturalist.org/taxa/48403), [photo](https://www.inaturalist.org/photos/381666931) (CC BY, William C. McKnight), 4 records here that month.
- Sea otter (_Enhydra lutris_): half its sightings 0 to 3 ft. [Taxon](https://www.inaturalist.org/taxa/41860), [photo](https://www.inaturalist.org/photos/311432614) (CC BY-SA, Marshal Hedin), 3 records here that month.

#### More 217: Rosemead (California)

- Answer 318 ft (published in feet): [source](https://en.wikipedia.org/wiki/Rosemead%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q910851). Tiles at the spot 285 ft. The six's own records there: 236 to 322 ft (28 records).
- Spot 34.07056, -118.08222; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.07056&lng=-118.08222&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gabriel Peak, 6,164 ft: [source](https://www.wikidata.org/wiki/Q7414208). Land 14 miles either side, north to south.
- Lesser goldfinch (_Spinus psaltria_): half its sightings 295 to 4,524 ft. [Taxon](https://www.inaturalist.org/taxa/145308), [photo](https://www.inaturalist.org/photos/21340688) (CC BY, Laura Clark), 7 records here that month.
- Western tiger swallowtail (_Papilio rutulus_): half its sightings 174 to 2,717 ft. [Taxon](https://www.inaturalist.org/taxa/47226), [photo](https://www.inaturalist.org/photos/1578062) (CC BY, John Hibbard), 4 records here that month.
- Eurasian collared-dove (_Streptopelia decaocto_): half its sightings 75 to 1,293 ft. [Taxon](https://www.inaturalist.org/taxa/2969), [photo](https://www.inaturalist.org/photos/1562759) (CC BY, Laura Clark), 3 records here that month.
- Yellow-rumped warbler (_Setophaga coronata_): half its sightings 105 to 1,224 ft. [Taxon](https://www.inaturalist.org/taxa/145245), [photo](https://www.inaturalist.org/photos/442752262) (CC BY, Dan Vickers), 3 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 8 records here that month.
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz), 3 records here that month.

#### More 260: Seal Beach (California)

- Answer 13 ft (published in feet): [source](https://en.wikipedia.org/wiki/Seal_Beach%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q593039). Tiles at the spot 10 ft. The six's own records there: 0 to 20 ft (40 records).
- Spot 33.75917, -118.0825; December; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.75917&lng=-118.0825&radius=2&month=12&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Signal Peak, 1,168 ft: [source](https://www.wikidata.org/wiki/Q7512690). Land 22 miles either side, northwest to southeast.
- Western grebe (_Aechmophorus occidentalis_): half its sightings 10 to 3,451 ft. [Taxon](https://www.inaturalist.org/taxa/4235), [photo](https://www.inaturalist.org/photos/470828134) (CC BY, Dan Vickers), 6 records here that month.
- White-crowned sparrow (_Zonotrichia leucophrys_): half its sightings 95 to 1,752 ft. [Taxon](https://www.inaturalist.org/taxa/9176), [photo](https://www.inaturalist.org/photos/27928) (CC BY, Mike Baird), 8 records here that month.
- Red-tailed hawk (_Buteo jamaicensis_): half its sightings 144 to 1,280 ft. [Taxon](https://www.inaturalist.org/taxa/5212), [photo](https://www.inaturalist.org/photos/1504754) (CC BY, Bill Keim), 9 records here that month.
- Yellow-rumped warbler (_Setophaga coronata_): half its sightings 105 to 1,224 ft. [Taxon](https://www.inaturalist.org/taxa/145245), [photo](https://www.inaturalist.org/photos/442752262) (CC BY, Dan Vickers), 7 records here that month.
- Turkey vulture (_Cathartes aura_): half its sightings 75 to 1,027 ft. [Taxon](https://www.inaturalist.org/taxa/4756), [photo](https://www.inaturalist.org/photos/2731592) (CC BY, John Hibbard), 5 records here that month.
- Great blue heron (_Ardea herodias_): half its sightings 23 to 722 ft. [Taxon](https://www.inaturalist.org/taxa/4956), [photo](https://www.inaturalist.org/photos/452211592) (CC BY-SA, Basar), 5 records here that month.

#### More 262: Fullerton (California)

- Answer 164 ft (published in feet): [source](https://en.wikipedia.org/wiki/Fullerton%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q494723). Tiles at the spot 259 ft. The six's own records there: 164 to 325 ft (32 records).
- Spot 33.88, -117.92861; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.88&lng=-117.92861&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Modjeska Peak, 5,499 ft: [source](https://www.wikidata.org/wiki/Q6889476). Land 29 miles either side, northwest to southeast.
- Acorn woodpecker (_Melanerpes formicivorus_): half its sightings 430 to 4,836 ft. [Taxon](https://www.inaturalist.org/taxa/18209), [photo](https://www.inaturalist.org/photos/3085) (CC BY, Dmitry Mozzherin), 4 records here that month.
- Western bluebird (_Sialia mexicana_): half its sightings 197 to 2,756 ft. [Taxon](https://www.inaturalist.org/taxa/12937), [photo](https://www.inaturalist.org/photos/38307578) (CC BY, Daniel Levitis), 7 records here that month.
- Western giant swallowtail (_Heraclides rumiko_): half its sightings 102 to 1,650 ft. [Taxon](https://www.inaturalist.org/taxa/428606), [photo](https://www.inaturalist.org/photos/11510890) (CC BY-SA, Haydeé Salmones), 5 records here that month.
- California towhee (_Melozone crissalis_): half its sightings 72 to 814 ft. [Taxon](https://www.inaturalist.org/taxa/73044), [photo](https://www.inaturalist.org/photos/22564424) (CC BY, Bill Levine), 5 records here that month.
- Fiery skipper (_Hylephila phyleus_): half its sightings 92 to 804 ft. [Taxon](https://www.inaturalist.org/taxa/50340), [photo](https://www.inaturalist.org/photos/510154) (CC BY, Jon Sullivan), 6 records here that month.
- Pond slider (_Trachemys scripta_): half its sightings 66 to 656 ft. [Taxon](https://www.inaturalist.org/taxa/39782), [photo](https://www.inaturalist.org/photos/120834277) (CC0, no rights reserved, uploaded by Glenn Berry), 5 records here that month.

#### More 264: Telluride (Colorado)

- Answer 8,754 ft (published in feet): [source](https://en.wikipedia.org/wiki/Telluride%2C_Colorado); [Wikidata item](https://www.wikidata.org/wiki/Q1641728). Tiles at the spot 8,780 ft. The six's own records there: 8,750 to 9,160 ft (28 records).
- Spot 37.93915, -107.81632; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.93915&lng=-107.81632&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Sneffels, 14,150 ft: [source](https://www.wikidata.org/wiki/Q495794). Land 6 miles either side, south to north.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger), 5 records here that month.
- American dipper (_Cinclus mexicanus_): half its sightings 646 to 6,184 ft. [Taxon](https://www.inaturalist.org/taxa/7643), [photo](https://www.inaturalist.org/photos/247681814) (CC BY, Jared Shorma), 3 records here that month.
- Hoary comma (_Polygonia gracilis_): half its sightings 3,271 to 7,434 ft. [Taxon](https://www.inaturalist.org/taxa/50391), [photo](https://www.inaturalist.org/photos/3069662) (CC BY, Laura Gaudette), 4 records here that month.
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers), 6 records here that month.
- Adejeania vexatrix (_Adejeania vexatrix_): half its sightings 7,080 to 8,799 ft. [Taxon](https://www.inaturalist.org/taxa/127147), [photo](https://www.inaturalist.org/photos/95484156) (CC BY, John Krampl), 5 records here that month.
- Fremont's squirrel (_Tamiasciurus fremonti_): half its sightings 8,005 to 9,619 ft. [Taxon](https://www.inaturalist.org/taxa/900236), [photo](https://www.inaturalist.org/photos/100716384) (CC BY, Bob Walker), 5 records here that month.

#### More 266: Nederland (Colorado)

- Answer 8,235 ft (published in feet): [source](https://en.wikipedia.org/wiki/Nederland%2C_Colorado); [Wikidata item](https://www.wikidata.org/wiki/Q1010528). Tiles at the spot 8,245 ft. The six's own records there: 8,212 to 8,707 ft (23 records).
- Spot 39.96194, -105.51056; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.96194&lng=-105.51056&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point North Arapaho Peak, 13,508 ft: [source](https://www.wikidata.org/wiki/Q7053957). Land 10 miles either side, northwest to southeast.
- American dipper (_Cinclus mexicanus_): half its sightings 646 to 6,184 ft. [Taxon](https://www.inaturalist.org/taxa/7643), [photo](https://www.inaturalist.org/photos/247681814) (CC BY, Jared Shorma), 2 records here that month.
- Queen Alexandra’s sulphur (_Colias alexandra_): half its sightings 4,163 to 8,622 ft. [Taxon](https://www.inaturalist.org/taxa/209721), [photo](https://www.inaturalist.org/photos/139670681) (CC0, Robbie Hannawacker), 4 records here that month.
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson), 3 records here that month.
- Thicket hairstreak (_Callophrys spinetorum_): half its sightings 4,708 to 7,740 ft. [Taxon](https://www.inaturalist.org/taxa/59144), [photo](https://www.inaturalist.org/photos/216547141) (CC BY, Ben Smith), 4 records here that month.
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers), 4 records here that month.
- Fremont's squirrel (_Tamiasciurus fremonti_): half its sightings 8,005 to 9,619 ft. [Taxon](https://www.inaturalist.org/taxa/900236), [photo](https://www.inaturalist.org/photos/100716384) (CC BY, Bob Walker), 6 records here that month.

#### More 283: Fremont (California)

- Answer 56 ft (published in feet): [source](https://en.wikipedia.org/wiki/Fremont%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q49220). Tiles at the spot 56 ft. The six's own records there: 46 to 59 ft (25 records).
- Spot 37.54861, -121.98833; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.54861&lng=-121.98833&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Allison, 2,664 ft: [source](https://www.wikidata.org/wiki/Q6919369). Land 9 miles either side, northwest to southeast.
- Western bluebird (_Sialia mexicana_): half its sightings 197 to 2,756 ft. [Taxon](https://www.inaturalist.org/taxa/12937), [photo](https://www.inaturalist.org/photos/38307578) (CC BY, Daniel Levitis), 3 records here that month.
- Dark-eyed junco (_Junco hyemalis_): half its sightings 194 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/10094), [photo](https://www.inaturalist.org/photos/1578798) (CC BY, Laura Clark), 3 records here that month.
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas), 7 records here that month.
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark), 3 records here that month.
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark), 6 records here that month.
- Noble false widow (_Steatoda nobilis_): half its sightings 89 to 384 ft. [Taxon](https://www.inaturalist.org/taxa/366894), [photo](https://www.inaturalist.org/photos/10880398) (CC BY, Bob Miller), 3 records here that month.

#### More 300: Alum Rock (California)

- Answer 151 ft (published in feet): [source](https://www.wikidata.org/wiki/Q3461009); [Wikidata item](https://www.wikidata.org/wiki/Q3461009). Tiles at the spot 154 ft. The six's own records there: 135 to 358 ft (17 records).
- Spot 37.3675, -121.82528; March; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.3675&lng=-121.82528&radius=2&month=3&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Hamilton, 4,350 ft: [source](https://www.wikidata.org/wiki/Q1950508). Land 12 miles either side, west to east.
- Bushtit (_Psaltriparus minimus_): half its sightings 95 to 4,980 ft. [Taxon](https://www.inaturalist.org/taxa/7266), [photo](https://www.inaturalist.org/photos/23527028) (CC0, Anne Parsons), 2 records here that month.
- Black phoebe (_Sayornis nigricans_): half its sightings 92 to 2,316 ft. [Taxon](https://www.inaturalist.org/taxa/17013), [photo](https://www.inaturalist.org/photos/18408540) (CC0, Andy Kleinhesselink), 2 records here that month.
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard), 4 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 4 records here that month.
- Canada goose (_Branta canadensis_): half its sightings 72 to 823 ft. [Taxon](https://www.inaturalist.org/taxa/7089), [photo](https://www.inaturalist.org/photos/1848145) (CC BY, Reinstein Woods Nature Preserve), 3 records here that month.
- Varied carpet beetle (_Anthrenus verbasci_): half its sightings 128 to 722 ft. [Taxon](https://www.inaturalist.org/taxa/120113), [photo](https://www.inaturalist.org/photos/73204697) (CC BY, Ryan Hearty), 2 records here that month.

#### More 312: Oakzanita Peak (California)

- Answer 5,056 ft (published in feet): [source](https://www.wikidata.org/wiki/Q7074341); [Wikidata item](https://www.wikidata.org/wiki/Q7074341). Tiles at the spot 5,036 ft. The six's own records there: 3,983 to 5,016 ft (36 records).
- Spot 32.8909, -116.562; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.8909&lng=-116.562&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cuyamaca Peak, 6,512 ft: [source](https://en.wikipedia.org/wiki/Cuyamaca_Peak). Land 6 miles either side, northwest to southeast.
- Black-headed grosbeak (_Pheucticus melanocephalus_): half its sightings 331 to 5,548 ft. [Taxon](https://www.inaturalist.org/taxa/10274), [photo](https://www.inaturalist.org/photos/836832) (CC BY-SA, Bill Bouton), 4 records here that month.
- Echo azure (_Celastrina echo_): half its sightings 564 to 4,961 ft. [Taxon](https://www.inaturalist.org/taxa/52484), [photo](https://www.inaturalist.org/photos/906719) (CC BY, John Hibbard), 7 records here that month.
- Bullock's oriole (_Icterus bullockii_): half its sightings 673 to 4,938 ft. [Taxon](https://www.inaturalist.org/taxa/9357), [photo](https://www.inaturalist.org/photos/38354727) (CC BY, Daniel Levitis), 4 records here that month.
- Pale swallowtail (_Papilio eurymedon_): half its sightings 531 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/55521), [photo](https://www.inaturalist.org/photos/75641227) (CC BY, Juli Mallett), 11 records here that month.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 5 records here that month.
- Western whiptail (_Aspidoscelis tigris_): half its sightings 1,175 to 4,131 ft. [Taxon](https://www.inaturalist.org/taxa/38671), [photo](https://www.inaturalist.org/photos/4055151) (CC BY, John Hibbard), 5 records here that month.

#### More 318: Spring Valley Lake (California)

- Answer 2,779 ft (published in feet): [source](https://www.wikidata.org/wiki/Q6133445); [Wikidata item](https://www.wikidata.org/wiki/Q6133445). Tiles at the spot 2,779 ft. The six's own records there: 2,753 to 2,759 ft (59 records).
- Spot 34.4972, -117.269; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.4972&lng=-117.269&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Bell Mountain, 3,897 ft: [source](https://www.wikidata.org/wiki/Q4883215). Land 8 miles either side, southwest to northeast.
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark), 12 records here that month.
- Lesser goldfinch (_Spinus psaltria_): half its sightings 295 to 4,524 ft. [Taxon](https://www.inaturalist.org/taxa/145308), [photo](https://www.inaturalist.org/photos/21340688) (CC BY, Laura Clark), 7 records here that month.
- Lark sparrow (_Chondestes grammacus_): half its sightings 545 to 3,770 ft. [Taxon](https://www.inaturalist.org/taxa/10479), [photo](https://www.inaturalist.org/photos/16289763) (CC BY, Bill Levine), 11 records here that month.
- Western bluebird (_Sialia mexicana_): half its sightings 197 to 2,756 ft. [Taxon](https://www.inaturalist.org/taxa/12937), [photo](https://www.inaturalist.org/photos/38307578) (CC BY, Daniel Levitis), 12 records here that month.
- American coot (_Fulica americana_): half its sightings 43 to 2,503 ft. [Taxon](https://www.inaturalist.org/taxa/473), [photo](https://www.inaturalist.org/photos/690792) (CC BY, Ken-ichi Ueda), 7 records here that month.
- Great-tailed grackle (_Quiscalus mexicanus_): half its sightings 52 to 2,359 ft. [Taxon](https://www.inaturalist.org/taxa/9607), [photo](https://www.inaturalist.org/photos/216292658) (CC BY, Anthony Batista), 10 records here that month.

#### More 320: Mono City (California)

- Answer 6,762 ft (published in feet): [source](https://en.wikipedia.org/wiki/Mono_City%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q1650208). Tiles at the spot 6,772 ft. The six's own records there: 6,788 to 6,969 ft (14 records).
- Spot 38.04083, -119.14472; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.04083&lng=-119.14472&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Dana, 13,061 ft: [source](https://www.wikidata.org/wiki/Q1862168). Land 13 miles either side, southwest to northeast.
- Western wood-pewee (_Contopus sordidulus_): half its sightings 515 to 5,240 ft. [Taxon](https://www.inaturalist.org/taxa/16079), [photo](https://www.inaturalist.org/photos/466488938) (CC BY, Dan Vickers), 2 records here that month.
- Sage thrasher (_Oreoscoptes montanus_): half its sightings 1,391 to 5,597 ft. [Taxon](https://www.inaturalist.org/taxa/15045), [photo](https://www.inaturalist.org/photos/400393515) (CC BY, Grete Pasch), 4 records here that month.
- Sagebrush sparrow (_Artemisiospiza nevadensis_): half its sightings 2,395 to 5,591 ft. [Taxon](https://www.inaturalist.org/taxa/338752), [photo](https://www.inaturalist.org/photos/430251345) (CC BY, JD Flores), 2 records here that month.
- Western eyed sphinx (_Smerinthus ophthalmica_): half its sightings 144 to 2,927 ft. [Taxon](https://www.inaturalist.org/taxa/486567), [photo](https://www.inaturalist.org/photos/128972873) (CC BY, Kristin M. Tolle), 2 records here that month.
- Behr's hairstreak (_Satyrium behrii_): half its sightings 4,708 to 7,470 ft. [Taxon](https://www.inaturalist.org/taxa/209725), [photo](https://www.inaturalist.org/photos/139669460) (CC0, Robbie Hannawacker), 2 records here that month.
- Furcula cinereoides (_Furcula cinereoides_): half its sightings 702 to 3,077 ft. [Taxon](https://www.inaturalist.org/taxa/872410), [photo](https://www.inaturalist.org/photos/634002194) (CC BY, harrier), 2 records here that month.

#### More 323: Bumpass Mountain (Lassen Volcanic National Park, California)

- Answer 8,757 ft (published in feet): [source](https://www.wikidata.org/wiki/Q4997321); [Wikidata item](https://www.wikidata.org/wiki/Q4997321). Tiles at the spot 8,740 ft. The six's own records there: 7,995 to 8,684 ft (98 records).
- Spot 40.46127, -121.49887; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.46127&lng=-121.49887&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Lassen Peak, 10,457 ft: [source](https://en.wikipedia.org/wiki/Lassen_Peak). Land 5 miles either side, north to south.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon), 6 records here that month.
- Urbane digger bee (_Anthophora urbana_): half its sightings 328 to 6,201 ft. [Taxon](https://www.inaturalist.org/taxa/57681), [photo](https://www.inaturalist.org/photos/159451603) (CC BY, Jennifer Arrow), 4 records here that month.
- Crackling forest grasshopper (_Trimerotropis verruculata_): half its sightings 728 to 6,345 ft. [Taxon](https://www.inaturalist.org/taxa/153394), [photo](https://www.inaturalist.org/photos/5520950) (CC BY-SA, Fyn Kynd), 6 records here that month.
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson), 9 records here that month.
- Clark's nutcracker (_Nucifraga columbiana_): half its sightings 5,052 to 8,586 ft. [Taxon](https://www.inaturalist.org/taxa/8520), [photo](https://www.inaturalist.org/photos/1629081) (CC BY-SA, Mike's Birds), 20 records here that month.
- Common golden-mantled ground squirrel (_Callospermophilus lateralis_): half its sightings 6,493 to 9,114 ft. [Taxon](https://www.inaturalist.org/taxa/180010), [photo](https://www.inaturalist.org/photos/4859897) (CC BY-SA, Judy Gallagher), 53 records here that month.

#### More 344: Poon Hill (Gandaki Province, Nepal)

- Answer 10,530 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q29015634); [Wikidata item](https://www.wikidata.org/wiki/Q29015634). Tiles at the spot 10,472 ft. The six's own records there: 9,403 to 10,407 ft (11 records).
- Spot 28.40004, 83.68954; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=28.40004&lng=83.68954&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Annapurna South, 23,680 ft: [source](https://www.wikidata.org/wiki/Q20190791). Land 13 miles either side, southwest to northeast.
- Nepal sacred langur (_Semnopithecus schistaceus_): half its sightings 1,788 to 8,061 ft. [Taxon](https://www.inaturalist.org/taxa/1070741), [photo](https://www.inaturalist.org/photos/251657770) (CC BY, Jagdish Singh Negi).
- Yellow-bellied fairy-fantail (_Chelidorhynx hypoxanthus_): half its sightings 3,041 to 8,786 ft. [Taxon](https://www.inaturalist.org/taxa/793144), [photo](https://www.inaturalist.org/photos/634482929) (CC BY, Dan Vickers).
- Pink-browed rosefinch (_Carpodacus rodochroa_): half its sightings 5,594 to 9,961 ft. [Taxon](https://www.inaturalist.org/taxa/72614), [photo](https://www.inaturalist.org/photos/180945298) (CC BY, Ramnarayan K).
- Chestnut-tailed minla (_Actinodura strigula_): half its sightings 6,617 to 9,039 ft. [Taxon](https://www.inaturalist.org/taxa/339877), [photo](https://www.inaturalist.org/photos/623567020) (CC BY, Dan Vickers).
- Rufous-vented tit (_Periparus rubidiventris_): half its sightings 9,790 to 12,001 ft. [Taxon](https://www.inaturalist.org/taxa/144825), [photo](https://www.inaturalist.org/photos/523899960) (CC0, Paul Bernstorff Ehrman).
- Large-billed crow (_Corvus macrorhynchos_): half its sightings 52 to 1,332 ft. [Taxon](https://www.inaturalist.org/taxa/8026), [photo](https://www.inaturalist.org/photos/74644451) (CC BY, renjus box).

#### More 347: Uyuni (Potosí Department, Bolivia)

- Answer 12,040 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1014511); [Wikidata item](https://www.wikidata.org/wiki/Q1014511). Tiles at the spot 12,051 ft. The six's own records there: 12,024 to 12,054 ft (22 records).
- Spot -20.46278, -66.82389; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-20.46278&lng=-66.82389&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro Velachaymani, 14,750 ft: [source](https://www.wikidata.org/wiki/Q21791758). Land 11 miles either side, southwest to northeast.
- Crested duck (_Lophonetta specularioides_): half its sightings 20 to 12,362 ft. [Taxon](https://www.inaturalist.org/taxa/72994), [photo](https://www.inaturalist.org/photos/474436933) (CC BY, Martín Acosta Albarracín).
- Andean gull (_Chroicocephalus serranus_): half its sightings 8,054 to 12,792 ft. [Taxon](https://www.inaturalist.org/taxa/144503), [photo](https://www.inaturalist.org/photos/112656505) (CC BY, David F. Belmonte).
- Mountain caracara (_Daptrius megalopterus_): half its sightings 8,957 to 13,373 ft. [Taxon](https://www.inaturalist.org/taxa/1432787), [photo](https://www.inaturalist.org/photos/129013954) (CC BY, Darío De la Fuente).
- Andean duck (_Oxyura ferruginea_): half its sightings 8,363 to 12,546 ft. [Taxon](https://www.inaturalist.org/taxa/827374), [photo](https://www.inaturalist.org/photos/465783996) (CC BY, Dan Vickers).
- Puna ibis (_Plegadis ridgwayi_): half its sightings 9,386 to 13,117 ft. [Taxon](https://www.inaturalist.org/taxa/3758), [photo](https://www.inaturalist.org/photos/388597748) (CC BY, David F. Belmonte).
- Bright-rumped yellow-finch (_Sicalis uropygialis_): half its sightings 12,549 to 14,436 ft. [Taxon](https://www.inaturalist.org/taxa/9873), [photo](https://www.inaturalist.org/photos/341140609) (CC0, Naturalist Tours).

#### More 349: Dochula Pass (Bhutan)

- Answer 10,170 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q24934773); [Wikidata item](https://www.wikidata.org/wiki/Q24934773). Tiles at the spot 10,230 ft. The six's own records there: 8,806 to 10,233 ft (30 records).
- Spot 27.49, 89.75028; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=27.49&lng=89.75028&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Tserim Kang, 21,430 ft: [source](https://www.wikidata.org/wiki/Q20850797). Land 41 miles either side, northwest to southeast.
- Nepal sacred langur (_Semnopithecus schistaceus_): half its sightings 1,788 to 8,061 ft. [Taxon](https://www.inaturalist.org/taxa/1070741), [photo](https://www.inaturalist.org/photos/251657770) (CC BY, Jagdish Singh Negi).
- Green-tailed sunbird (_Aethopyga nipalensis_): half its sightings 5,341 to 8,944 ft. [Taxon](https://www.inaturalist.org/taxa/13417), [photo](https://www.inaturalist.org/photos/623567014) (CC BY, Dan Vickers).
- Black-faced laughingthrush (_Trochalopteron affine_): half its sightings 8,412 to 11,926 ft. [Taxon](https://www.inaturalist.org/taxa/339866), [photo](https://www.inaturalist.org/photos/555204) (CC BY, Allan Drewitt).
- Yellow-billed blue-magpie (_Urocissa flavirostris_): half its sightings 5,574 to 8,858 ft. [Taxon](https://www.inaturalist.org/taxa/8416), [photo](https://www.inaturalist.org/photos/494000067) (CC0, Paul).
- Stripe-throated yuhina (_Yuhina gularis_): half its sightings 7,182 to 10,007 ft. [Taxon](https://www.inaturalist.org/taxa/15315), [photo](https://www.inaturalist.org/photos/386645737) (CC BY, Jim Moore (Maryland)).
- White-throated laughingthrush (_Pterorhinus albogularis_): half its sightings 5,322 to 7,759 ft. [Taxon](https://www.inaturalist.org/taxa/1289393), [photo](https://www.inaturalist.org/photos/603809830) (CC0, Stefan C).

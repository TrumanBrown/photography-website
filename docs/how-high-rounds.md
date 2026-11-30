# How high: the rounds (data report)

Built 2026-11-30 by `scripts/build-how-high.mjs` from the spots in
`scripts/how-high-spots.json`, which `scripts/how-high-spots.mjs` found.

## Counts

- Daily rotation: 120 spots from 2026-11-28, so 120 days before a repeat, 11 of them above 10,000 ft. The first 15 are the launch set, unchanged but for photos and high point labels.
- More spots: 364, 32 of them above 10,000 ft, never used by the daily rotation, so 36 days of ten before a keen player meets a repeat. It stays hidden until it holds 400.
- 484 spots in 37 countries. 59 daily and 268 More spots in the US. 1189 species, each with one band and one photo everywhere it's used.

| Height (daily)      | Spots |
| ------------------- | ----- |
| below sea level     | 1     |
| 0 to 99 ft          | 24    |
| 100 to 1,999 ft     | 27    |
| 2,000 to 4,999 ft   | 23    |
| 5,000 to 7,999 ft   | 21    |
| 8,000 to 10,999 ft  | 15    |
| 11,000 to 13,999 ft | 8     |
| 14,000 ft and up    | 1     |

| Height (More)       | Spots |
| ------------------- | ----- |
| below sea level     | 0     |
| 0 to 99 ft          | 72    |
| 100 to 1,999 ft     | 103   |
| 2,000 to 4,999 ft   | 64    |
| 5,000 to 7,999 ft   | 67    |
| 8,000 to 10,999 ft  | 46    |
| 11,000 to 13,999 ft | 11    |
| 14,000 ft and up    | 1     |

## Sources

- Spots: Wikidata (CC0) places with a published height (P2044) and an English Wikipedia article: towns and villages, lakes and reservoirs, mountain passes, summits, gardens, observatories, hot springs, huts and ruins.
- Heights: AWS Terrain Tiles (terrarium, zoom 14 at the spot, zoom 13 for the land, zoom 10 for species records).
- Animals: iNaturalist research-grade records. The launch set and the first six More spots came through its API, the rest from iNaturalist's own open-data release (the 2026-11-27 copy in DuckDB): one scan for every record within 2 km of each queued spot, and a random 200 of each species' records worldwide for its band. Names and lead photos still came from the API, thirty taxa a request.
- Regions: Wikidata's current claims, checked against Natural Earth's states and provinces (1:10m) at the pin.
- Photos: iNaturalist's open-data bucket, CC0, CC BY or CC BY-SA.
- Feet figures: Wikidata claims in feet, US Wikipedia infoboxes that agree with Wikidata within 5 m, and three by hand: Mount Rainier 14,410 ft (National Park Service), Pikes Peak 14,115 ft (Forest Service), Telescope Peak 11,049 ft (National Park Service).

## What the automatic checks turned down

The finder started from 128,455 Wikidata places, kept 25,117 in busy iNaturalist cells whose tiles roughly agreed with their published height, and looked for a high point round 5,028 of them. The builder then turned down 1033 spots:

- fewer than six animals with two records in the busiest month: 368
- fewer than four of the six bands point near the answer: 362
- published height more than 50 m from the tiles: 249
- the six's own records sit well above or below the spot: 41
- no records within 2 km in the local copy: 6
- the high point's published height and the tiles disagree by more than 120 m: 5
- the pin is 5.9 km from Herndon's point on Wikidata: 1
- the pin is 1.6 km from Milton's point on Wikidata: 1

Every check runs on every build, for every round but the launch set: the published height within 50 m of the tiles, a published 0 refused where the tiles say more than 15 m, the high point within 120 m of the tiles, at least six animals, at least four of the six bands within half their width (and 350 m) of the answer, the spot within 120 m of the middle 80% of the six's own records round it, no species whose shown name carries a word of the spot's name or region, no two spots within 5 km, the two sets sharing no spot, the region's country where the pin is (within 3 km on a border) and its state not one Natural Earth puts only in another country, and the high point label on the highest land the line draws (within 100 ft, or the nearest named summit within 2 km of the top, or no label). The tests check the built sets again.

## Photos

1457 photos looked at by eye and passed, and 948 turned down in all (with why) in `src/lib/hobbies/how-high-photos.json`. Each photo was seen on a numbered contact sheet and its four corners, where a name or a web address sits: the first 1,324 passed thirty to a sheet, with the corners at the medium copy's own size and Tesseract OCR on the top and bottom fifths as a pointer, and the rest twelve to a sheet near full size, with the corners at the large copy's own size. Where a species' first photo failed, its next few candidates went on one sheet and the best was picked by eye.

## Known weak spots

- More spots holds 364 spots, 32 of them above 10,000 ft (8.8%) on 2026-11-30, so it's hidden again: 400 needs 33 high rounds and 400 whose photos all passed. The second audit's rules (2026-11-29) took out 43 of the 403: 29 whose answer sits more than 100 ft from the tiles at the pin (Brookmont, Vancouver, Breckenridge, Choquepuquio and 25 more; El Tatio stayed by moving its pin 400 m to where the tiles read its published 4,320 m), McGee Creek, whose Wikidata point sits 237 m below its published height, and 13 that can't make six with at most four birds in any of their three busiest months, nine of them high Andean and Himalayan spots (Tengboche, Poon Hill, Uyuni, Abra Pampa, Chinchero, Málaga Pass, Humantay Lake, Yanque, Amantaní). The other 41 rounds that had five or six birds were dealt again with non-bird animals in their place. Coquitlam moved to its Wikidata point and was built again (80 ft against 108 ft on the tiles). Eight new high lakes in the Sierra Nevada, Utah and Colorado took some of the high rounds' place (Alpine Pond, Wall Lake, Lost Lake, Hurd Lake, North Lake, Fletcher Lake, Second Lake, and Gem Lakes on a new Mormon cricket photo), found by asking Wikidata for every US lake and pass above 3,060 m, article or not, and the local copy for the animals round each. Rainbow Curve on Trail Ridge Road (10,820 ft) joined on 2026-11-30. Vermilion Lake (10,550 ft) waits on a golden trout photo: all 24 openly licensed ones are in a hand or a net, or the fish is lost in the water, and about 90 more built rounds wait on photos nobody has looked at.
- Answers sit within the builder's 50 m of the tiles at the pin, but 34 daily answers are more than 50 ft from the tiles there and 8 more than 120 ft (the 2026-11-29 audit: Punta Marguareis, Grazalema, Brian Head, Centennial, Montpellier, Mount Rushmore, Boerne, Romagnese). Only Grazalema and Punta Marguareis fall outside the 150 ft full-score window. A city's published height (Tokyo's 20 ft, Lahaina's 3 ft) often describes a different point than the pin.
- Bands for migratory birds lean low where winter feeder records outnumber breeding ones: dark-eyed junco, pine siskin and black-headed grosbeak. The yellow-billed pintail at Lake Tragadero (11,350 ft) has a band of 30 to 2,140 ft, true to its records but a heavy decoy.
- Twenty rounds have no high point label: their line rises past the listed summit to land with no named summit within 2 km of its top (Machu Picchu, Monteverde, Grand Canyon Village, Canberra, Conococha Lake, Monserrate and fourteen more). The land they draw is unchanged.
- Abra Pampa and Dochula Pass have no named summit on Wikidata within 40 km whose height the tiles agree with, so their line runs towards one within 80 km (Cerro Morado, Tserim Kang) and draws 41 miles either side, more than any other round (the next is 29).
- Ten of the hand-picked high spots have no English Wikipedia article (Chinchero, Málaga Pass, Humantay Lake, Yanque, Amantaní, Laguna de Colta, Laguna de Limpiopungu, Chasm Lake, Lawn Lake and the Gaylor Lakes), so their name, position and published height come from Wikidata alone, checked against the tiles like every spot. Laguna de Limpiopungu reads Pichincha Province, where Natural Earth puts the pin, though the lagoon is known as part of Cotopaxi National Park.
- Names with "Pass" or "Col" stay, by Truman's call: a pass says mountain, not how high. So do species names with "mountain" or "alpine" in them.
- The daily set's new rounds add no spot below sea level and none above 13,290 ft. It reaches both ends only through the launch rounds (Furnace Creek, Pikes Peak).
- Regions are checked against Natural Earth's states and provinces at the pin. Border summits are where Wikidata's claims go wrong (Fellhorn read "Vorarlberg, Germany"). Eleven more such spots wait in the queue and are left out until fixed.
- US feet figures come from a Wikidata claim in feet, or the English Wikipedia infobox when it agrees with Wikidata within 5 m. Only Mount Rainier (14,410 ft), Pikes Peak (14,115 ft) and Telescope Peak (11,049 ft) were set by hand from the agency's page.
- OCR is only a pointer: at a confidence low enough to catch faint watermarks it reads texture as words in about half the photos, so every photo's four corners were looked at by eye instead.

- The ten hand-picked Andean and Rocky Mountain high spots lean on a handful of the same animals: rufous-collared sparrow, Andean gull, Puna ibis, plumbeous sierra finch and mountain caracara in the Andes, yellow-bellied marmot, American pika and golden-mantled ground squirrel in Colorado and the Sierra. A keen player meets them often, but the daily set never does.
- A flag moved less than a quarter second before a reload isn't saved (the page saves 250 ms after the last move). The play-through waits 600 ms and keeps the flag.
- Sixteen daily answers sat more than 100 ft from the ground at the pin, and from 2026-11-30 on fifteen answer with the ground there (Lake Louise 5,680 to 5,790 ft, Tokyo 20 to 120, Tucson 2,389 to 2,490, Guanajuato 6,710 to 6,610, Montpellier 50 to 180, Conococha Lake 13,290 to 13,190, Mount Rushmore 5,725 to 5,600, Centennial 5,830 to 5,690, Centerville 4,380 to 4,270, Brian Head 9,800 to 9,650, Romagnese 2,070 to 2,190, Grazalema 2,660 to 2,810, Boerne 1,530 to 1,410, Lahaina 3 to 120, Morongo Valley 2,582 to 2,690). Bare-ground surveys read at the pins on 2026-11-30 agree within 30 ft: USGS 5,655 at Mount Rushmore, 127 at Lahaina, 2,475 at Tucson, 5,693 at Centennial, 4,271 at Centerville, 9,657 at Brian Head, 1,405 at Boerne, 2,681 at Morongo Valley; GSI 135 at Tokyo; IGN 151 at Montpellier; CDEM 5,794 at Lake Louise. Punta Marguareis keeps 8,700: the tiles read its sharp top at 8,540, but IGN's 1 m survey puts the pin at 8,635. The daily set keeps 22 rounds with five or six birds (Namche, Machu Picchu, Melbourne, Mexico City, Canberra, Sucre, Ambato, Panajachel, Copacabana, Conococha Lake, Lake Tragadero, Socoroma, Monterrey, San Salvador, Cairns, Markham, Olympia, Scottsdale, West Sacramento, Isla Vista, Paradise, Morongo Valley). No daily town's pin is more than 1 km from its Wikidata point.
- The new high lakes lean harder on the same alpine animals: yellow-bellied marmot, American pika and golden-mantled ground squirrel are in most of them.

## Audit sample

Forty rounds drawn at random (seed 20261129) from the 213 More spots added since 40c4f7a, each with its sources.

#### More 4: Live Oak (California)

- Answer 102 ft (published in feet): [source](https://www.wikidata.org/wiki/Q81644); [Wikidata item](https://www.wikidata.org/wiki/Q81644). Tiles at the spot 102 ft. The six's own records there: 30 to 138 ft (78 records).
- Spot 36.98111, -121.98028; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.98111&lng=-121.98028&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Loma Prieta, 3,786 ft: [source](https://en.wikipedia.org/wiki/Loma_Prieta). Land 14 miles either side, southwest to northeast.
- Black-headed grosbeak (_Pheucticus melanocephalus_): half its sightings 331 to 5,548 ft. [Taxon](https://www.inaturalist.org/taxa/10274), [photo](https://www.inaturalist.org/photos/836832) (CC BY-SA, Bill Bouton).
- Pacific spiketail (_Zoraena dorsalis_): half its sightings 502 to 4,554 ft. [Taxon](https://www.inaturalist.org/taxa/1578646), [photo](https://www.inaturalist.org/photos/1267948) (CC BY, John Hibbard).
- Western bluebird (_Sialia mexicana_): half its sightings 197 to 2,756 ft. [Taxon](https://www.inaturalist.org/taxa/12937), [photo](https://www.inaturalist.org/photos/38307578) (CC BY, Daniel Levitis).
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen).
- Brown-headed cowbird (_Molothrus ater_): half its sightings 207 to 1,089 ft. [Taxon](https://www.inaturalist.org/taxa/10373), [photo](https://www.inaturalist.org/photos/656878277) (CC BY, cello caruso-turiello).
- Umber skipper (_Lon melane_): half its sightings 66 to 679 ft. [Taxon](https://www.inaturalist.org/taxa/1081332), [photo](https://www.inaturalist.org/photos/1685024) (CC BY, John Hibbard).

#### More 12: Le Mont-sur-Lausanne (Canton of Vaud, Switzerland)

- Answer 2,300 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q70221); [Wikidata item](https://www.wikidata.org/wiki/Q70221). Tiles at the spot 2,224 ft. The six's own records there: 2,195 to 2,572 ft (12 records).
- Spot 46.55, 6.63333; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=46.55&lng=6.63333&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Château d'Oche, 7,210 ft: [source](https://www.wikidata.org/wiki/Q2968301). Land 17 miles either side, north to south.
- Black arches (_Lymantria monacha_): half its sightings 285 to 2,343 ft. [Taxon](https://www.inaturalist.org/taxa/224214), [photo](https://www.inaturalist.org/photos/85836849) (CC BY, jlsnaddon).
- Jersey tiger (_Euplagia quadripunctaria_): half its sightings 249 to 1,624 ft. [Taxon](https://www.inaturalist.org/taxa/118936), [photo](https://www.inaturalist.org/photos/87474126) (CC0, Norrland).
- Golden-ringed dragonfly (_Cordulegaster boltonii_): half its sightings 276 to 1,585 ft. [Taxon](https://www.inaturalist.org/taxa/85057), [photo](https://www.inaturalist.org/photos/22504610) (CC BY, Barry Walter).
- Beautiful demoiselle (_Calopteryx virgo_): half its sightings 223 to 1,407 ft. [Taxon](https://www.inaturalist.org/taxa/61536), [photo](https://www.inaturalist.org/photos/10382314) (CC BY, Andre Hosper).
- Six-spot burnet (_Zygaena filipendulae_): half its sightings 108 to 1,138 ft. [Taxon](https://www.inaturalist.org/taxa/62083), [photo](https://www.inaturalist.org/photos/5287985) (CC BY-SA, JW.).
- Brown marmorated stink bug (_Halyomorpha halys_): half its sightings 256 to 909 ft. [Taxon](https://www.inaturalist.org/taxa/81923), [photo](https://www.inaturalist.org/photos/325725647) (CC BY, Kimberly).

#### More 16: Zürichberg (Canton of Zurich, Switzerland)

- Answer 2,220 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q248667); [Wikidata item](https://www.wikidata.org/wiki/Q248667). Tiles at the spot 2,231 ft. The six's own records there: 1,421 to 2,060 ft (29 records).
- Spot 47.3856, 8.56694; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.3856&lng=8.56694&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Üetliberg, 2,850 ft: [source](https://www.wikidata.org/wiki/Q16524). Land 5 miles either side, southwest to northeast.
- Common wall lizard (_Podarcis muralis_): half its sightings 344 to 2,051 ft. [Taxon](https://www.inaturalist.org/taxa/55990), [photo](https://www.inaturalist.org/photos/56099858) (CC0, Damiano Oldoni).
- Fire salamander (_Salamandra salamandra_): half its sightings 817 to 2,372 ft. [Taxon](https://www.inaturalist.org/taxa/27726), [photo](https://www.inaturalist.org/photos/159805189) (CC BY, Frank Vassen).
- Heart and dart (_Agrotis exclamationis_): half its sightings 197 to 1,371 ft. [Taxon](https://www.inaturalist.org/taxa/132887), [photo](https://www.inaturalist.org/photos/313957994) (CC BY, SteveM4560).
- Common merganser (_Mergus merganser_): half its sightings 75 to 1,148 ft. [Taxon](https://www.inaturalist.org/taxa/7004), [photo](https://www.inaturalist.org/photos/27502116) (CC BY, Jerry Lanfear).
- Large red damselfly (_Pyrrhosoma nymphula_): half its sightings 141 to 1,070 ft. [Taxon](https://www.inaturalist.org/taxa/61152), [photo](https://www.inaturalist.org/photos/29133636) (CC BY, Barry Walter).
- Roman snail (_Helix pomatia_): half its sightings 312 to 1,109 ft. [Taxon](https://www.inaturalist.org/taxa/61523), [photo](https://www.inaturalist.org/photos/2536439) (CC BY-SA, Björn S...).

#### More 25: Villeurbanne (Auvergne-Rhône-Alpes, France)

- Answer 590 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q582); [Wikidata item](https://www.wikidata.org/wiki/Q582). Tiles at the spot 581 ft. The six's own records there: 564 to 597 ft (119 records).
- Spot 45.76611, 4.87944; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=45.76611&lng=4.87944&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mont Verdun, 2,050 ft: [source](https://www.wikidata.org/wiki/Q11041). Land 9 miles either side, northwest to southeast.
- Turkish snail (_Helix lucorum_): half its sightings 233 to 2,005 ft. [Taxon](https://www.inaturalist.org/taxa/336841), [photo](https://www.inaturalist.org/photos/167278546) (CC BY, Юрий Данилевский (Yuriy Danilevsky)).
- Mediterranean spiny false wolf spider (_Zoropsis spinimana_): half its sightings 174 to 935 ft. [Taxon](https://www.inaturalist.org/taxa/127112), [photo](https://www.inaturalist.org/photos/97474588) (CC BY, Patrick Hacker).
- Yellow-legged hornet (_Vespa velutina_): half its sightings 89 to 791 ft. [Taxon](https://www.inaturalist.org/taxa/119019), [photo](https://www.inaturalist.org/photos/156221513) (CC0, Quentin Groom).
- Brown marmorated stink bug (_Halyomorpha halys_): half its sightings 256 to 909 ft. [Taxon](https://www.inaturalist.org/taxa/81923), [photo](https://www.inaturalist.org/photos/325725647) (CC BY, Kimberly).
- Leopard slug (_Limax maximus_): half its sightings 174 to 778 ft. [Taxon](https://www.inaturalist.org/taxa/62470), [photo](https://www.inaturalist.org/photos/4541250) (CC BY, Conrad Altmann).
- Brown-lipped snail (_Cepaea nemoralis_): half its sightings 89 to 597 ft. [Taxon](https://www.inaturalist.org/taxa/48586), [photo](https://www.inaturalist.org/photos/4230183) (CC BY, Kyle Copas).

#### More 42: Munich (Bavaria, Germany)

- Answer 1,700 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1726); [Wikidata item](https://www.wikidata.org/wiki/Q1726). Tiles at the spot 1,726 ft. The six's own records there: 1,670 to 1,699 ft (81 records).
- Spot 48.1375, 11.575; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=48.1375&lng=11.575&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Taubenberg, 2,940 ft: [source](https://www.wikidata.org/wiki/Q2396498). Land 27 miles either side, north to south.
- Bar-headed goose (_Anser indicus_): half its sightings 141 to 2,231 ft. [Taxon](https://www.inaturalist.org/taxa/7008), [photo](https://www.inaturalist.org/photos/152877107) (CC BY, Paulmathi Vinod).
- Beautiful demoiselle (_Calopteryx virgo_): half its sightings 223 to 1,407 ft. [Taxon](https://www.inaturalist.org/taxa/61536), [photo](https://www.inaturalist.org/photos/10382314) (CC BY, Andre Hosper).
- Common merganser (_Mergus merganser_): half its sightings 75 to 1,148 ft. [Taxon](https://www.inaturalist.org/taxa/7004), [photo](https://www.inaturalist.org/photos/27502116) (CC BY, Jerry Lanfear).
- Yellow barklouse (_Valenzuela flavidus_): half its sightings 161 to 814 ft. [Taxon](https://www.inaturalist.org/taxa/308612), [photo](https://www.inaturalist.org/photos/82828044) (CC BY, Mark Richman).
- Carrion crow (_Corvus corone_): half its sightings 52 to 607 ft. [Taxon](https://www.inaturalist.org/taxa/204496), [photo](https://www.inaturalist.org/photos/30484503) (CC0, Damiano Oldoni).
- Banded demoiselle (_Calopteryx splendens_): half its sightings 112 to 574 ft. [Taxon](https://www.inaturalist.org/taxa/51824), [photo](https://www.inaturalist.org/photos/29109252) (CC BY, Barry Walter).

#### More 44: Dresden (Saxony, Germany)

- Answer 410 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1731); [Wikidata item](https://www.wikidata.org/wiki/Q1731). Tiles at the spot 387 ft. The six's own records there: 374 to 390 ft (88 records).
- Spot 51.04933, 13.73814; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=51.04933&lng=13.73814&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Wilisch, 1,560 ft: [source](https://www.wikidata.org/wiki/Q1600678). Land 11 miles either side, north to south.
- Bee-eating beetle (_Trichodes alvearius_): half its sightings 525 to 1,808 ft. [Taxon](https://www.inaturalist.org/taxa/55047), [photo](https://www.inaturalist.org/photos/8443070) (CC BY, portioid).
- Oedemera podagrariae (_Oedemera podagrariae_): half its sightings 404 to 1,335 ft. [Taxon](https://www.inaturalist.org/taxa/473043), [photo](https://www.inaturalist.org/photos/202890180) (CC BY, Petr Harant).
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark).
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571).
- Carrion crow (_Corvus corone_): half its sightings 52 to 607 ft. [Taxon](https://www.inaturalist.org/taxa/204496), [photo](https://www.inaturalist.org/photos/30484503) (CC0, Damiano Oldoni).
- Great tit (_Parus major_): half its sightings 249 to 735 ft. [Taxon](https://www.inaturalist.org/taxa/203153), [photo](https://www.inaturalist.org/photos/30674919) (CC BY, carnifex).

#### More 45: Gilbert (Arizona)

- Answer 1,237 ft (published in feet): [source](https://en.wikipedia.org/wiki/Gilbert%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q51684). Tiles at the spot 1,237 ft. The six's own records there: 1,227 to 1,247 ft (18 records).
- Spot 33.35, -111.78917; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.35&lng=-111.78917&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount McDowell, 2,832 ft: [source](https://www.wikidata.org/wiki/Q6922100). Land 17 miles either side, southwest to northeast.
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark).
- Ornate tree lizard (_Urosaurus ornatus_): half its sightings 1,903 to 5,059 ft. [Taxon](https://www.inaturalist.org/taxa/36107), [photo](https://www.inaturalist.org/photos/54010631) (CC BY, Logan J.L. Bradley).
- Great-tailed grackle (_Quiscalus mexicanus_): half its sightings 52 to 2,359 ft. [Taxon](https://www.inaturalist.org/taxa/9607), [photo](https://www.inaturalist.org/photos/216292658) (CC BY, Anthony Batista).
- Valley carpenter bee (_Xylocopa sonorina_): half its sightings 92 to 1,293 ft. [Taxon](https://www.inaturalist.org/taxa/244216), [photo](https://www.inaturalist.org/photos/127317969) (CC BY, Dustin VanOverbeke).
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark).
- Pond slider (_Trachemys scripta_): half its sightings 66 to 656 ft. [Taxon](https://www.inaturalist.org/taxa/39782), [photo](https://www.inaturalist.org/photos/120834277) (CC0, no rights reserved, uploaded by Glenn Berry).

#### More 58: Bergisel (Tyrol, Austria)

- Answer 2,450 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q683996); [Wikidata item](https://www.wikidata.org/wiki/Q683996). Tiles at the spot 2,402 ft. The six's own records there: 2,303 to 2,530 ft (30 records).
- Spot 47.24667, 11.39972; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.24667&lng=11.39972&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Habicht, 10,750 ft: [source](https://www.wikidata.org/wiki/Q613740). Land 18 miles either side, south to north.
- Black arches (_Lymantria monacha_): half its sightings 285 to 2,343 ft. [Taxon](https://www.inaturalist.org/taxa/224214), [photo](https://www.inaturalist.org/photos/85836849) (CC BY, jlsnaddon).
- Four-spotted footman (_Lithosia quadra_): half its sightings 312 to 2,182 ft. [Taxon](https://www.inaturalist.org/taxa/362182), [photo](https://www.inaturalist.org/photos/453715966) (CC BY, Ben Sale).
- Common wall lizard (_Podarcis muralis_): half its sightings 344 to 2,051 ft. [Taxon](https://www.inaturalist.org/taxa/55990), [photo](https://www.inaturalist.org/photos/56099858) (CC0, Damiano Oldoni).
- Buff footman (_Eilema depressa_): half its sightings 387 to 2,057 ft. [Taxon](https://www.inaturalist.org/taxa/125266), [photo](https://www.inaturalist.org/photos/50316175) (CC BY, Barry Walter).
- Dark bush-cricket (_Pholidoptera griseoaptera_): half its sightings 236 to 1,378 ft. [Taxon](https://www.inaturalist.org/taxa/55359), [photo](https://www.inaturalist.org/photos/24405451) (CC BY, Barry Walter).
- Common buzzard (_Buteo buteo_): half its sightings 259 to 1,299 ft. [Taxon](https://www.inaturalist.org/taxa/204472), [photo](https://www.inaturalist.org/photos/11949032) (CC BY, Frank Sengpiel).

#### More 79: Forest Heights (Maryland)

- Answer 161 ft (published in feet): [source](https://en.wikipedia.org/wiki/Forest_Heights%2C_Maryland); [Wikidata item](https://www.wikidata.org/wiki/Q754626). Tiles at the spot 174 ft. The six's own records there: 10 to 161 ft (21 records).
- Spot 38.8119, -76.9969; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.8119&lng=-76.9969&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Saint Alban, 380 ft: [source](https://www.wikidata.org/wiki/Q31550862). Land 11 miles either side, northwest to southeast.
- American kestrel (_Falco sparverius_): half its sightings 66 to 2,697 ft. [Taxon](https://www.inaturalist.org/taxa/4665), [photo](https://www.inaturalist.org/photos/3192709) (CC BY, Laura Clark).
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson).
- Ring-billed gull (_Larus delawarensis_): half its sightings 13 to 735 ft. [Taxon](https://www.inaturalist.org/taxa/4364), [photo](https://www.inaturalist.org/photos/1301154) (CC BY, Bill Keim).
- Huron skipper (_Atalopedes huron_): half its sightings 276 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/1455248), [photo](https://www.inaturalist.org/photos/5180005) (CC BY, Carrie Seltzer).
- Common eastern bumble bee (_Bombus impatiens_): half its sightings 213 to 860 ft. [Taxon](https://www.inaturalist.org/taxa/118970), [photo](https://www.inaturalist.org/photos/4281239) (CC BY, Carrie Seltzer).
- Chinese mantis (_Tenodera sinensis_): half its sightings 262 to 863 ft. [Taxon](https://www.inaturalist.org/taxa/71034), [photo](https://www.inaturalist.org/photos/1422588) (CC BY, Bill Keim).

#### More 82: Glenarden (Maryland)

- Answer 102 ft (published in feet): [source](https://en.wikipedia.org/wiki/Glenarden%2C_Maryland); [Wikidata item](https://www.wikidata.org/wiki/Q753487). Tiles at the spot 131 ft. The six's own records there: 89 to 174 ft (13 records).
- Spot 38.9319, -76.8617; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.9319&lng=-76.8617&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Saint Alban, 380 ft: [source](https://www.wikidata.org/wiki/Q31550862). Land 13 miles either side, west to east.
- American robin (_Turdus migratorius_): half its sightings 230 to 1,129 ft. [Taxon](https://www.inaturalist.org/taxa/12727), [photo](https://www.inaturalist.org/photos/1548878) (CC BY, Laura Clark).
- Canada goose (_Branta canadensis_): half its sightings 72 to 823 ft. [Taxon](https://www.inaturalist.org/taxa/7089), [photo](https://www.inaturalist.org/photos/1848145) (CC BY, Reinstein Woods Nature Preserve).
- White-breasted nuthatch (_Sitta carolinensis_): half its sightings 276 to 1,020 ft. [Taxon](https://www.inaturalist.org/taxa/14801), [photo](https://www.inaturalist.org/photos/58018226) (CC BY, stephen).
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571).
- Blue dasher (_Pachydiplax longipennis_): half its sightings 75 to 784 ft. [Taxon](https://www.inaturalist.org/taxa/59774), [photo](https://www.inaturalist.org/photos/1807075) (CC BY, Laura Clark).
- Green heron (_Butorides virescens_): half its sightings 30 to 732 ft. [Taxon](https://www.inaturalist.org/taxa/5020), [photo](https://www.inaturalist.org/photos/175041644) (CC BY, Tom Kennedy).

#### More 94: Manchester (England, United Kingdom)

- Answer 120 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q18125); [Wikidata item](https://www.wikidata.org/wiki/Q18125). Tiles at the spot 131 ft. The six's own records there: 85 to 141 ft (65 records).
- Spot 53.47944, -2.24528; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=53.47944&lng=-2.24528&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Black Chew Head, 1,780 ft: [source](https://www.wikidata.org/wiki/Q4920526). Land 16 miles either side, west to east.
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa).
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571).
- Eurasian magpie (_Pica pica_): half its sightings 98 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/891696), [photo](https://www.inaturalist.org/photos/28292251) (CC BY, Kai Löhr).
- Red admiral (_Vanessa atalanta_): half its sightings 135 to 741 ft. [Taxon](https://www.inaturalist.org/taxa/49133), [photo](https://www.inaturalist.org/photos/53928483) (CC BY-SA, Gilles San Martin).
- Green shield bug (_Palomena prasina_): half its sightings 118 to 682 ft. [Taxon](https://www.inaturalist.org/taxa/62060), [photo](https://www.inaturalist.org/photos/24057859) (CC BY, Stephanie G. Williams).
- Cinnabar moth (_Tyria jacobaeae_): half its sightings 69 to 397 ft. [Taxon](https://www.inaturalist.org/taxa/51781), [photo](https://www.inaturalist.org/photos/30061012) (CC BY, Barry Walter).

#### More 106: Helotes (Texas)

- Answer 1,037 ft (published in feet): [source](https://en.wikipedia.org/wiki/Helotes%2C_Texas); [Wikidata item](https://www.wikidata.org/wiki/Q577233). Tiles at the spot 1,007 ft. The six's own records there: 978 to 1,184 ft (23 records).
- Spot 29.5653, -98.6892; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=29.5653&lng=-98.6892&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cap Mountain, 1,920 ft: [source](https://www.wikidata.org/wiki/Q31696740). Land 20 miles either side, northwest to southeast.
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark).
- Greater roadrunner (_Geococcyx californianus_): half its sightings 515 to 2,490 ft. [Taxon](https://www.inaturalist.org/taxa/1986), [photo](https://www.inaturalist.org/photos/13634875) (CC BY, Laura Clark).
- Northern mockingbird (_Mimus polyglottos_): half its sightings 52 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/14886), [photo](https://www.inaturalist.org/photos/1549253) (CC BY, Laura Clark).
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571).
- Green anole (_Anolis carolinensis_): half its sightings 43 to 574 ft. [Taxon](https://www.inaturalist.org/taxa/36514), [photo](https://www.inaturalist.org/photos/1548867) (CC BY, Laura Clark).
- Texas spiny lizard (_Sceloporus olivaceus_): half its sightings 554 to 922 ft. [Taxon](https://www.inaturalist.org/taxa/36202), [photo](https://www.inaturalist.org/photos/5440775) (CC BY, Clifton Ladd, C.W.B.).

#### More 107: Santa Tecla (La Libertad Department, El Salvador)

- Answer 3,020 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q723246); [Wikidata item](https://www.wikidata.org/wiki/Q723246). Tiles at the spot 3,045 ft. The six's own records there: 3,035 to 3,248 ft (19 records).
- Spot 13.67372, -89.2886; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=13.67372&lng=-89.2886&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Salvador Volcano, 6,210 ft: [source](https://www.wikidata.org/wiki/Q2577068). Land 5 miles either side, north to south.
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark).
- Red-tailed stingless bee (_Trigona fulviventris_): half its sightings 115 to 3,383 ft. [Taxon](https://www.inaturalist.org/taxa/180366), [photo](https://www.inaturalist.org/photos/358816388) (CC BY, Craig A. C. Symonds).
- Yellow-winged tanager (_Thraupis abbas_): half its sightings 226 to 3,310 ft. [Taxon](https://www.inaturalist.org/taxa/10294), [photo](https://www.inaturalist.org/photos/611688523) (CC BY, Dan Vickers).
- Variegated squirrel (_Sciurus variegatoides_): half its sightings 92 to 2,644 ft. [Taxon](https://www.inaturalist.org/taxa/46005), [photo](https://www.inaturalist.org/photos/46394800) (CC BY, Aitor).
- Clay-colored thrush (_Turdus grayi_): half its sightings 98 to 2,602 ft. [Taxon](https://www.inaturalist.org/taxa/12720), [photo](https://www.inaturalist.org/photos/9133859) (CC BY, Hunac-Ceel).
- Great-tailed grackle (_Quiscalus mexicanus_): half its sightings 52 to 2,359 ft. [Taxon](https://www.inaturalist.org/taxa/9607), [photo](https://www.inaturalist.org/photos/216292658) (CC BY, Anthony Batista).

#### More 111: Woodmere (New York)

- Answer 23 ft (published in feet): [source](https://en.wikipedia.org/wiki/Woodmere%2C_New_York); [Wikidata item](https://www.wikidata.org/wiki/Q2668941). Tiles at the spot 7 ft. The six's own records there: 3 to 16 ft (13 records).
- Spot 40.63611, -73.71944; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.63611&lng=-73.71944&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Jayne's Hill, 401 ft: [source](https://www.wikidata.org/wiki/Q6167866). Land 23 miles either side, southwest to northeast.
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark).
- Brown-headed cowbird (_Molothrus ater_): half its sightings 207 to 1,089 ft. [Taxon](https://www.inaturalist.org/taxa/10373), [photo](https://www.inaturalist.org/photos/656878277) (CC BY, cello caruso-turiello).
- Song sparrow (_Melospiza melodia_): half its sightings 59 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/9100), [photo](https://www.inaturalist.org/photos/11829659) (CC BY, Laura Clark).
- Eastern tiger swallowtail (_Papilio glaucus_): half its sightings 361 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/60551), [photo](https://www.inaturalist.org/photos/1684901) (CC BY, Laura Clark).
- Black-bordered lemon moth (_Marimatha nigrofimbria_): half its sightings 203 to 771 ft. [Taxon](https://www.inaturalist.org/taxa/143181), [photo](https://www.inaturalist.org/photos/2127665) (CC BY, Laura Clark).
- Laughing gull (_Leucophaeus atricilla_): half its sightings 3 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/144514), [photo](https://www.inaturalist.org/photos/2267674) (CC BY, Laura Clark).

#### More 122: Dublin (Dublin City, Ireland)

- Answer 70 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1761); [Wikidata item](https://www.wikidata.org/wiki/Q1761). Tiles at the spot 36 ft. The six's own records there: 23 to 59 ft (97 records).
- Spot 53.34972, -6.26028; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=53.34972&lng=-6.26028&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Seefingan, 2,380 ft: [source](https://www.wikidata.org/wiki/Q3477671). Land 14 miles either side, southwest to northeast.
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa).
- Common wood-pigeon (_Columba palumbus_): half its sightings 79 to 725 ft. [Taxon](https://www.inaturalist.org/taxa/3048), [photo](https://www.inaturalist.org/photos/108521205) (CC BY-SA, hedera.baltica).
- European robin (_Erithacus rubecula_): half its sightings 85 to 689 ft. [Taxon](https://www.inaturalist.org/taxa/13094), [photo](https://www.inaturalist.org/photos/11930008) (CC BY, Frank Sengpiel).
- Mute swan (_Cygnus olor_): half its sightings 26 to 571 ft. [Taxon](https://www.inaturalist.org/taxa/6921), [photo](https://www.inaturalist.org/photos/1616800) (CC BY, John Hibbard).
- Eastern gray squirrel (_Sciurus carolinensis_): half its sightings 118 to 663 ft. [Taxon](https://www.inaturalist.org/taxa/46017), [photo](https://www.inaturalist.org/photos/22144449) (CC BY-SA, Diliff).
- Trivial plant bug (_Closterotomus trivialis_): half its sightings 102 to 341 ft. [Taxon](https://www.inaturalist.org/taxa/356404), [photo](https://www.inaturalist.org/photos/42675075) (CC BY, Barry Walter).

#### More 136: Medora (North Dakota)

- Answer 2,270 ft (published in feet): [source](https://en.wikipedia.org/wiki/Medora%2C_North_Dakota); [Wikidata item](https://www.wikidata.org/wiki/Q2018799). Tiles at the spot 2,267 ft. The six's own records there: 2,264 to 2,493 ft (24 records).
- Spot 46.91417, -103.525; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=46.91417&lng=-103.525&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Peck Hill, 2,870 ft: [source](https://www.wikidata.org/wiki/Q86583650). Land 7 miles either side, west to east.
- American bison (_Bos bison_): half its sightings 1,637 to 6,624 ft. [Taxon](https://www.inaturalist.org/taxa/208700), [photo](https://www.inaturalist.org/photos/297923496) (CC0, no rights reserved, uploaded by Kathlin Simpkins).
- Lazuli bunting (_Passerina amoena_): half its sightings 545 to 4,354 ft. [Taxon](https://www.inaturalist.org/taxa/10234), [photo](https://www.inaturalist.org/photos/412649846) (CC BY, Laura Gaudette).
- Lark sparrow (_Chondestes grammacus_): half its sightings 545 to 3,770 ft. [Taxon](https://www.inaturalist.org/taxa/10479), [photo](https://www.inaturalist.org/photos/16289763) (CC BY, Bill Levine).
- Spotted towhee (_Pipilo maculatus_): half its sightings 151 to 2,110 ft. [Taxon](https://www.inaturalist.org/taxa/9420), [photo](https://www.inaturalist.org/photos/739865) (CC BY, Justin).
- Chipping sparrow (_Spizella passerina_): half its sightings 312 to 1,286 ft. [Taxon](https://www.inaturalist.org/taxa/9135), [photo](https://www.inaturalist.org/photos/1548886) (CC BY, Laura Clark).
- Great Plains crescent (_Phyciodes orantain_): half its sightings 2,208 to 2,877 ft. [Taxon](https://www.inaturalist.org/taxa/1653527), [photo](https://www.inaturalist.org/photos/52044292) (CC BY, Lauren McLaurin).

#### More 147: Leganés (Community of Madrid, Spain)

- Answer 2,190 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q77433); [Wikidata item](https://www.wikidata.org/wiki/Q77433). Tiles at the spot 2,218 ft. The six's own records there: 2,221 to 2,221 ft (318 records).
- Spot 40.32825, -3.7654; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.32825&lng=-3.7654&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro Almodóvar, 2,390 ft: [source](https://www.wikidata.org/wiki/Q24003581). Land 12 miles either side, southwest to northeast.
- Elm leaf beetle (_Xanthogaleruca luteola_): half its sightings 144 to 2,024 ft. [Taxon](https://www.inaturalist.org/taxa/233683), [photo](https://www.inaturalist.org/photos/109277714) (CC0, Claudia Schipp).
- Rush veneer (_Nomophila noctuella_): half its sightings 105 to 1,063 ft. [Taxon](https://www.inaturalist.org/taxa/124027), [photo](https://www.inaturalist.org/photos/52009881) (CC BY, Henry de Lange).
- Variegated cutworm moth (_Peridroma saucia_): half its sightings 243 to 1,142 ft. [Taxon](https://www.inaturalist.org/taxa/179339), [photo](https://www.inaturalist.org/photos/44985474) (CC BY-SA, Meghan Cassidy).
- Viper's bugloss moth (_Ethmia bipunctella_): half its sightings 220 to 1,106 ft. [Taxon](https://www.inaturalist.org/taxa/219582), [photo](https://www.inaturalist.org/photos/549354395) (CC BY, SteveM4560).
- Diamondback moth (_Plutella xylostella_): half its sightings 135 to 968 ft. [Taxon](https://www.inaturalist.org/taxa/126765), [photo](https://www.inaturalist.org/photos/37516257) (CC BY-SA, Kudaibergen Amirekul).
- Double-striped pug (_Gymnoscelis rufifasciata_): half its sightings 85 to 784 ft. [Taxon](https://www.inaturalist.org/taxa/311619), [photo](https://www.inaturalist.org/photos/46832999) (CC BY, Kyle Copas).

#### More 151: L'Hospitalet de Llobregat (Catalonia, Spain)

- Answer 30 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q15470); [Wikidata item](https://www.wikidata.org/wiki/Q15470). Tiles at the spot 46 ft. The six's own records there: 20 to 102 ft (13 records).
- Spot 41.35889, 2.09917; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=41.35889&lng=2.09917&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Montau, 2,160 ft: [source](https://www.wikidata.org/wiki/Q6904469). Land 13 miles either side, west to east.
- Common hoopoe (_Upupa epops_): half its sightings 69 to 1,286 ft. [Taxon](https://www.inaturalist.org/taxa/20969), [photo](https://www.inaturalist.org/photos/3138588) (CC BY, Nils).
- Oleander aphid (_Aphis nerii_): half its sightings 108 to 896 ft. [Taxon](https://www.inaturalist.org/taxa/71154), [photo](https://www.inaturalist.org/photos/13446466) (CC BY, Katja Schulz).
- Two-spotted lady beetle (_Adalia bipunctata_): half its sightings 72 to 804 ft. [Taxon](https://www.inaturalist.org/taxa/52506), [photo](https://www.inaturalist.org/photos/63106443) (CC BY, Alexis Tinker-Tsavalas).
- Agapanthia suturalis (_Agapanthia suturalis_): half its sightings 59 to 705 ft. [Taxon](https://www.inaturalist.org/taxa/496445), [photo](https://www.inaturalist.org/photos/132827453) (CC BY, Mehdi Chetibi).
- Marmalade hover fly (_Episyrphus balteatus_): half its sightings 72 to 676 ft. [Taxon](https://www.inaturalist.org/taxa/52482), [photo](https://www.inaturalist.org/photos/43827195) (CC0, Iain Robson).
- Argentine ant (_Linepithema humile_): half its sightings 59 to 545 ft. [Taxon](https://www.inaturalist.org/taxa/68165), [photo](https://www.inaturalist.org/photos/40081268) (CC0, Andy Kleinhesselink).

#### More 156: Farmington (Utah)

- Answer 4,300 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q483000); [Wikidata item](https://www.wikidata.org/wiki/Q483000). Tiles at the spot 4,265 ft. The six's own records there: 4,245 to 4,846 ft (18 records).
- Spot 40.98667, -111.89917; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.98667&lng=-111.89917&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 18 miles either side, north to south.
- Western terrestrial garter snake (_Thamnophis elegans_): half its sightings 1,276 to 5,643 ft. [Taxon](https://www.inaturalist.org/taxa/28398), [photo](https://www.inaturalist.org/photos/48379) (CC0, no rights reserved).
- Black-chinned hummingbird (_Archilochus alexandri_): half its sightings 830 to 4,984 ft. [Taxon](https://www.inaturalist.org/taxa/6433), [photo](https://www.inaturalist.org/photos/14407912) (CC BY, Laura Clark).
- California tortoiseshell (_Nymphalis californica_): half its sightings 1,217 to 5,210 ft. [Taxon](https://www.inaturalist.org/taxa/49920), [photo](https://www.inaturalist.org/photos/39964462) (CC0, Andy Kleinhesselink).
- Lazuli bunting (_Passerina amoena_): half its sightings 545 to 4,354 ft. [Taxon](https://www.inaturalist.org/taxa/10234), [photo](https://www.inaturalist.org/photos/412649846) (CC BY, Laura Gaudette).
- White-lined sphinx (_Hyles lineata_): half its sightings 512 to 3,944 ft. [Taxon](https://www.inaturalist.org/taxa/49348), [photo](https://www.inaturalist.org/photos/280598) (CC BY, John Hibbard).
- Lark sparrow (_Chondestes grammacus_): half its sightings 545 to 3,770 ft. [Taxon](https://www.inaturalist.org/taxa/10479), [photo](https://www.inaturalist.org/photos/16289763) (CC BY, Bill Levine).

#### More 163: Sedona (Arizona)

- Answer 4,330 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q80041); [Wikidata item](https://www.wikidata.org/wiki/Q80041). Tiles at the spot 4,386 ft. The six's own records there: 4,396 to 4,570 ft (53 records).
- Spot 34.86, -111.78917; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.86&lng=-111.78917&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 5 miles either side, south to north.
- Gopher snake (_Pituophis catenifer_): half its sightings 436 to 4,636 ft. [Taxon](https://www.inaturalist.org/taxa/29044), [photo](https://www.inaturalist.org/photos/35314117) (CC0, Nora Bales).
- White-lined sphinx (_Hyles lineata_): half its sightings 512 to 3,944 ft. [Taxon](https://www.inaturalist.org/taxa/49348), [photo](https://www.inaturalist.org/photos/280598) (CC BY, John Hibbard).
- Ornate tree lizard (_Urosaurus ornatus_): half its sightings 1,903 to 5,059 ft. [Taxon](https://www.inaturalist.org/taxa/36107), [photo](https://www.inaturalist.org/photos/54010631) (CC BY, Logan J.L. Bradley).
- Canyon towhee (_Melozone fusca_): half its sightings 4,278 to 7,152 ft. [Taxon](https://www.inaturalist.org/taxa/145289), [photo](https://www.inaturalist.org/photos/354022650) (CC BY, Daniel S. Katz).
- Gambel's quail (_Callipepla gambelii_): half its sightings 1,404 to 4,058 ft. [Taxon](https://www.inaturalist.org/taxa/1406), [photo](https://www.inaturalist.org/photos/52384322) (CC BY, Dan Killam).
- Ground snake (_Sonora semiannulata_): half its sightings 2,224 to 4,406 ft. [Taxon](https://www.inaturalist.org/taxa/28649), [photo](https://www.inaturalist.org/photos/495545) (CC BY, Bere Mata).

#### More 187: Blacktail Butte (Wyoming)

- Answer 7,688 ft (published in feet): [source](https://www.wikidata.org/wiki/Q4923448); [Wikidata item](https://www.wikidata.org/wiki/Q4923448). Tiles at the spot 7,680 ft. The six's own records there: 6,512 to 7,470 ft (14 records).
- Spot 43.6353, -110.693; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=43.6353&lng=-110.693&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Grand Teton, 13,775 ft: [source](https://en.wikipedia.org/wiki/Grand_Teton). Land 11 miles either side, northwest to southeast.
- Western sheep moth (_Hemileuca eglanterina_): half its sightings 764 to 6,827 ft. [Taxon](https://www.inaturalist.org/taxa/82144), [photo](https://www.inaturalist.org/photos/141261132) (CC BY, mdettling).
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger).
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Callippe fritillary (_Argynnis callippe_): half its sightings 2,782 to 6,745 ft. [Taxon](https://www.inaturalist.org/taxa/1456571), [photo](https://www.inaturalist.org/photos/3954571) (CC BY, John Hibbard).
- Pronghorn (_Antilocapra americana_): half its sightings 3,327 to 6,227 ft. [Taxon](https://www.inaturalist.org/taxa/42429), [photo](https://www.inaturalist.org/photos/191183308) (CC BY, RJ Baltierra).
- Mountain lady beetle (_Coccinella monticola_): half its sightings 4,833 to 7,382 ft. [Taxon](https://www.inaturalist.org/taxa/217266), [photo](https://www.inaturalist.org/photos/420089559) (CC0, Robbie Hannawacker).

#### More 195: Marina del Rey (California)

- Answer 0 ft (published in feet): [source](https://en.wikipedia.org/wiki/Marina_del_Rey%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q988140). Tiles at the spot 7 ft. The six's own records there: 0 to 16 ft (182 records).
- Spot 33.97944, -118.45278; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.97944&lng=-118.45278&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Saddle Peak, 2,805 ft: [source](https://www.wikidata.org/wiki/Q7397711). Land 16 miles either side, northwest to southeast.
- Western grebe (_Aechmophorus occidentalis_): half its sightings 10 to 3,451 ft. [Taxon](https://www.inaturalist.org/taxa/4235), [photo](https://www.inaturalist.org/photos/470828134) (CC BY, Dan Vickers).
- Hooded oriole (_Icterus cucullatus_): half its sightings 72 to 1,663 ft. [Taxon](https://www.inaturalist.org/taxa/9319), [photo](https://www.inaturalist.org/photos/13894892) (CC BY, Bill Levine).
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark).
- Yellow-crowned night heron (_Nyctanassa violacea_): half its sightings 16 to 538 ft. [Taxon](https://www.inaturalist.org/taxa/4999), [photo](https://www.inaturalist.org/photos/4356198) (CC BY, Jean-Lou Justine).
- Surf scoter (_Melanitta perspicillata_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/7036), [photo](https://www.inaturalist.org/photos/102932108) (CC BY, Daniel Levitis).
- California sea lion (_Zalophus californianus_): half its sightings 0 to 23 ft. [Taxon](https://www.inaturalist.org/taxa/41740), [photo](https://www.inaturalist.org/photos/43478485) (CC BY, Henrik Kibak).

#### More 205: Morrison (Colorado)

- Answer 5,760 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q2275047); [Wikidata item](https://www.wikidata.org/wiki/Q2275047). Tiles at the spot 5,820 ft. The six's own records there: 5,840 to 6,217 ft (46 records).
- Spot 39.6517, -105.19; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.6517&lng=-105.19&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Berrian Mountain, 9,151 ft: [source](https://www.wikidata.org/wiki/Q4894686). Land 10 miles either side, southwest to northeast.
- Violet-green swallow (_Tachycineta thalassina_): half its sightings 236 to 5,410 ft. [Taxon](https://www.inaturalist.org/taxa/11931), [photo](https://www.inaturalist.org/photos/17593115) (CC BY, jimsox).
- Prairie lizard (_Sceloporus consobrinus_): half its sightings 623 to 5,135 ft. [Taxon](https://www.inaturalist.org/taxa/146413), [photo](https://www.inaturalist.org/photos/1667509) (CC BY, Laura Clark).
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Black-billed magpie (_Pica hudsonia_): half its sightings 2,178 to 6,109 ft. [Taxon](https://www.inaturalist.org/taxa/143853), [photo](https://www.inaturalist.org/photos/209864875) (CC BY, Bob Virag).
- Lazuli bunting (_Passerina amoena_): half its sightings 545 to 4,354 ft. [Taxon](https://www.inaturalist.org/taxa/10234), [photo](https://www.inaturalist.org/photos/412649846) (CC BY, Laura Gaudette).
- Woodhouse's scrub-jay (_Aphelocoma woodhouseii_): half its sightings 4,518 to 6,791 ft. [Taxon](https://www.inaturalist.org/taxa/506117), [photo](https://www.inaturalist.org/photos/104044017) (CC BY, Bob Walker).

#### More 209: Col de la Bonette (Mercantour National Park, France)

- Answer 8,910 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1107424); [Wikidata item](https://www.wikidata.org/wiki/Q1107424). Tiles at the spot 8,812 ft. The six's own records there: 8,684 to 9,275 ft (43 records).
- Spot 44.32667, 6.80722; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=44.32667&lng=6.80722&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Aiguille de Chambeyron, 11,190 ft: [source](https://www.wikidata.org/wiki/Q2827877). Land 18 miles either side, south to north.
- Mountain burnet (_Zygaena exulans_): half its sightings 6,247 to 8,278 ft. [Taxon](https://www.inaturalist.org/taxa/362862), [photo](https://www.inaturalist.org/photos/81632296) (CC BY-SA, xulescu_g).
- Mitopus glacialis (_Mitopus glacialis_): half its sightings 6,952 to 8,635 ft. [Taxon](https://www.inaturalist.org/taxa/324479), [photo](https://www.inaturalist.org/photos/160524060) (CC BY, Valentin Moser).
- Silky ringlet (_Erebia gorge_): half its sightings 6,893 to 8,451 ft. [Taxon](https://www.inaturalist.org/taxa/100286), [photo](https://www.inaturalist.org/photos/544828691) (CC BY, Aljaž).
- Club-legged grasshopper (_Gomphocerus sibiricus_): half its sightings 6,060 to 7,592 ft. [Taxon](https://www.inaturalist.org/taxa/333564), [photo](https://www.inaturalist.org/photos/219731137) (CC0, Sofie Meeus).
- Sooty ringlet (_Erebia pluto_): half its sightings 7,694 to 9,163 ft. [Taxon](https://www.inaturalist.org/taxa/100302), [photo](https://www.inaturalist.org/photos/104225087) (CC BY, Timon B).
- Mountain clouded yellow (_Colias phicomone_): half its sightings 6,404 to 7,641 ft. [Taxon](https://www.inaturalist.org/taxa/98294), [photo](https://www.inaturalist.org/photos/303048291) (CC BY, Johannes Schlagbauer).

#### More 217: Moss Landing (California)

- Answer 10 ft (published in feet): [source](https://en.wikipedia.org/wiki/Moss_Landing%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q2004754). Tiles at the spot 10 ft. The six's own records there: 3 to 13 ft (679 records).
- Spot 36.79972, -121.78556; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.79972&lng=-121.78556&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Madonna, 1,900 ft: [source](https://www.wikidata.org/wiki/Q49053490). Land 18 miles either side, south to north.
- Great egret (_Ardea alba_): half its sightings 16 to 531 ft. [Taxon](https://www.inaturalist.org/taxa/144455), [photo](https://www.inaturalist.org/photos/525481634) (CC BY, William Harland).
- Semipalmated plover (_Charadrius semipalmatus_): half its sightings 3 to 33 ft. [Taxon](https://www.inaturalist.org/taxa/4817), [photo](https://www.inaturalist.org/photos/56067081) (CC BY, Aitor).
- Brandt's cormorant (_Urile penicillatus_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/1289607), [photo](https://www.inaturalist.org/photos/13020829) (CC0, Andy Kleinhesselink).
- California sea lion (_Zalophus californianus_): half its sightings 0 to 23 ft. [Taxon](https://www.inaturalist.org/taxa/41740), [photo](https://www.inaturalist.org/photos/43478485) (CC BY, Henrik Kibak).
- Brown pelican (_Pelecanus occidentalis_): half its sightings 0 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/4328), [photo](https://www.inaturalist.org/photos/420145) (CC BY, Jon Sullivan).
- Harbor seal (_Phoca vitulina_): half its sightings 0 to 13 ft. [Taxon](https://www.inaturalist.org/taxa/41708), [photo](https://www.inaturalist.org/photos/11376260) (CC0, Alan Kneidel).

#### More 218: Las Lomas (California)

- Answer 43 ft (published in feet): [source](https://en.wikipedia.org/wiki/Las_Lomas%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q3460997). Tiles at the spot 33 ft. The six's own records there: 10 to 292 ft (17 records).
- Spot 36.86528, -121.73389; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.86528&lng=-121.73389&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Fremont Peak, 3,173 ft: [source](https://www.wikidata.org/wiki/Q5501612). Land 17 miles either side, northwest to southeast.
- Western terrestrial garter snake (_Thamnophis elegans_): half its sightings 1,276 to 5,643 ft. [Taxon](https://www.inaturalist.org/taxa/28398), [photo](https://www.inaturalist.org/photos/48379) (CC0, no rights reserved).
- Pacific chorus frog (_Pseudacris regilla_): half its sightings 194 to 1,755 ft. [Taxon](https://www.inaturalist.org/taxa/24259), [photo](https://www.inaturalist.org/photos/14260127) (CC BY, Brook).
- Giant water scavenger beetle (_Hydrophilus triangularis_): half its sightings 420 to 1,827 ft. [Taxon](https://www.inaturalist.org/taxa/221649), [photo](https://www.inaturalist.org/photos/380282749) (CC BY, Adrienne van den Beemt).
- Disintegrated diving beetle (_Agabus disintegratus_): half its sightings 272 to 1,181 ft. [Taxon](https://www.inaturalist.org/taxa/212610), [photo](https://www.inaturalist.org/photos/607720503) (CC0, JD Flores).
- Threespine stickleback (_Gasterosteus aculeatus_): half its sightings 16 to 246 ft. [Taxon](https://www.inaturalist.org/taxa/48403), [photo](https://www.inaturalist.org/photos/381666931) (CC BY, William C. McKnight).
- Sea otter (_Enhydra lutris_): half its sightings 0 to 3 ft. [Taxon](https://www.inaturalist.org/taxa/41860), [photo](https://www.inaturalist.org/photos/311432614) (CC BY-SA, Marshal Hedin).

#### More 222: Rosemead (California)

- Answer 318 ft (published in feet): [source](https://en.wikipedia.org/wiki/Rosemead%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q910851). Tiles at the spot 285 ft. The six's own records there: 236 to 322 ft (28 records).
- Spot 34.07056, -118.08222; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.07056&lng=-118.08222&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gabriel Peak, 6,164 ft: [source](https://www.wikidata.org/wiki/Q7414208). Land 14 miles either side, north to south.
- Lesser goldfinch (_Spinus psaltria_): half its sightings 295 to 4,524 ft. [Taxon](https://www.inaturalist.org/taxa/145308), [photo](https://www.inaturalist.org/photos/21340688) (CC BY, Laura Clark).
- Western tiger swallowtail (_Papilio rutulus_): half its sightings 174 to 2,717 ft. [Taxon](https://www.inaturalist.org/taxa/47226), [photo](https://www.inaturalist.org/photos/1578062) (CC BY, John Hibbard).
- Eurasian collared-dove (_Streptopelia decaocto_): half its sightings 75 to 1,293 ft. [Taxon](https://www.inaturalist.org/taxa/2969), [photo](https://www.inaturalist.org/photos/1562759) (CC BY, Laura Clark).
- Yellow-rumped warbler (_Setophaga coronata_): half its sightings 105 to 1,224 ft. [Taxon](https://www.inaturalist.org/taxa/145245), [photo](https://www.inaturalist.org/photos/442752262) (CC BY, Dan Vickers).
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571).
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz).

#### More 267: Nederland (Colorado)

- Answer 8,235 ft (published in feet): [source](https://en.wikipedia.org/wiki/Nederland%2C_Colorado); [Wikidata item](https://www.wikidata.org/wiki/Q1010528). Tiles at the spot 8,245 ft. The six's own records there: 8,212 to 8,707 ft (23 records).
- Spot 39.96194, -105.51056; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.96194&lng=-105.51056&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point North Arapaho Peak, 13,508 ft: [source](https://www.wikidata.org/wiki/Q7053957). Land 10 miles either side, northwest to southeast.
- American dipper (_Cinclus mexicanus_): half its sightings 646 to 6,184 ft. [Taxon](https://www.inaturalist.org/taxa/7643), [photo](https://www.inaturalist.org/photos/247681814) (CC BY, Jared Shorma).
- Queen Alexandra’s sulphur (_Colias alexandra_): half its sightings 4,163 to 8,622 ft. [Taxon](https://www.inaturalist.org/taxa/209721), [photo](https://www.inaturalist.org/photos/139670681) (CC0, Robbie Hannawacker).
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson).
- Thicket hairstreak (_Callophrys spinetorum_): half its sightings 4,708 to 7,740 ft. [Taxon](https://www.inaturalist.org/taxa/59144), [photo](https://www.inaturalist.org/photos/216547141) (CC BY, Ben Smith).
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers).
- Fremont's squirrel (_Tamiasciurus fremonti_): half its sightings 8,005 to 9,619 ft. [Taxon](https://www.inaturalist.org/taxa/900236), [photo](https://www.inaturalist.org/photos/100716384) (CC BY, Bob Walker).

#### More 273: Fruitridge Pocket (California)

- Answer 33 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5506466); [Wikidata item](https://www.wikidata.org/wiki/Q5506466). Tiles at the spot 33 ft. The six's own records there: 26 to 36 ft (19 records).
- Spot 38.5325, -121.456; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.5325&lng=-121.456&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 24 miles either side, southwest to northeast.
- Swainson's hawk (_Buteo swainsoni_): half its sightings 591 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/5196), [photo](https://www.inaturalist.org/photos/10767538) (CC BY, Charles Swift).
- Black-tailed bumble bee (_Bombus melanopygus_): half its sightings 98 to 1,220 ft. [Taxon](https://www.inaturalist.org/taxa/130222), [photo](https://www.inaturalist.org/photos/3365708) (CC BY, John Hibbard).
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen).
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson).
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark).
- American crow (_Corvus brachyrhynchos_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/8021), [photo](https://www.inaturalist.org/photos/1554528) (CC BY, Laura Clark).

#### More 279: Inverness (California)

- Answer 43 ft (published in feet): [source](https://en.wikipedia.org/wiki/Inverness%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q3306123). Tiles at the spot 121 ft. The six's own records there: 7 to 371 ft (32 records).
- Spot 38.09278, -122.84833; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.09278&lng=-122.84833&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Tamalpais, 2,579 ft: [source](https://en.wikipedia.org/wiki/Mount_Tamalpais). Land 22 miles either side, northwest to southeast.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Button's banana slug (_Ariolimax buttoni_): half its sightings 381 to 1,345 ft. [Taxon](https://www.inaturalist.org/taxa/214185), [photo](https://www.inaturalist.org/photos/3283218) (CC0, Allison Peters).
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen).
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz).
- Greater scaup (_Aythya marila_): half its sightings 10 to 577 ft. [Taxon](https://www.inaturalist.org/taxa/7047), [photo](https://www.inaturalist.org/photos/106753743) (CC BY, Shiva Shenoy).
- Marbled godwit (_Limosa fedoa_): half its sightings 3 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/3954), [photo](https://www.inaturalist.org/photos/47775922) (CC0, Anne Parsons).

#### More 280: Muir Beach (California)

- Answer 312 ft (published in feet): [source](https://en.wikipedia.org/wiki/Muir_Beach%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q2792890). Tiles at the spot 322 ft. The six's own records there: 0 to 187 ft (66 records).
- Spot 37.86222, -122.58139; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.86222&lng=-122.58139&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Tamalpais, 2,579 ft: [source](https://en.wikipedia.org/wiki/Mount_Tamalpais). Land 6 miles either side, south to north.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- California quail (_Callipepla californica_): half its sightings 318 to 1,762 ft. [Taxon](https://www.inaturalist.org/taxa/1409), [photo](https://www.inaturalist.org/photos/596) (CC BY, Ken-ichi Ueda).
- Black tegula (_Tegula funebralis_): half its sightings 7 to 39 ft. [Taxon](https://www.inaturalist.org/taxa/460365), [photo](https://www.inaturalist.org/photos/8647011) (CC BY, Brook).
- Red sponge dorid (_Rostanga pulchra_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/47473), [photo](https://www.inaturalist.org/photos/253182528) (CC0, Leaping Woman).
- Owl limpet (_Lottia gigantea_): half its sightings 7 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/53750), [photo](https://www.inaturalist.org/photos/48716335) (CC BY, Noah Doughty).
- Brown pelican (_Pelecanus occidentalis_): half its sightings 0 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/4328), [photo](https://www.inaturalist.org/photos/420145) (CC BY, Jon Sullivan).

#### More 297: Bodega Bay (California)

- Answer 56 ft (published in feet): [source](https://en.wikipedia.org/wiki/Bodega_Bay%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q889411). Tiles at the spot 49 ft. The six's own records there: 0 to 36 ft (122 records).
- Spot 38.32444, -123.03861; February; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.32444&lng=-123.03861&radius=2&month=2&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Bennett Mountain, 1,909 ft: [source](https://www.wikidata.org/wiki/Q4889719). Land 27 miles either side, west to east.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady), 6 records here that month.
- Bufflehead (_Bucephala albeola_): half its sightings 16 to 932 ft. [Taxon](https://www.inaturalist.org/taxa/6993), [photo](https://www.inaturalist.org/photos/13398883) (CC BY, Laura Clark), 32 records here that month.
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz), 3 records here that month.
- Surf scoter (_Melanitta perspicillata_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/7036), [photo](https://www.inaturalist.org/photos/102932108) (CC BY, Daniel Levitis), 33 records here that month.
- Willet (_Tringa semipalmata_): half its sightings 3 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/144491), [photo](https://www.inaturalist.org/photos/2267729) (CC BY, Laura Clark), 34 records here that month.
- Harbor seal (_Phoca vitulina_): half its sightings 0 to 13 ft. [Taxon](https://www.inaturalist.org/taxa/41708), [photo](https://www.inaturalist.org/photos/11376260) (CC0, Alan Kneidel), 14 records here that month.

#### More 306: Yucaipa (California)

- Answer 2,618 ft (published in feet): [source](https://en.wikipedia.org/wiki/Yucaipa%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q598567). Tiles at the spot 2,549 ft. The six's own records there: 2,444 to 2,608 ft (15 records).
- Spot 34.03028, -117.04861; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.03028&lng=-117.04861&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gorgonio Mountain, 11,503 ft: [source](https://www.wikidata.org/wiki/Q3364408). Land 16 miles either side, west to east.
- Marine blue (_Leptotes marina_): half its sightings 679 to 4,403 ft. [Taxon](https://www.inaturalist.org/taxa/59152), [photo](https://www.inaturalist.org/photos/47344010) (CC BY, Ryan Hearty).
- Arizona mantis (_Stagmomantis limbata_): half its sightings 292 to 2,959 ft. [Taxon](https://www.inaturalist.org/taxa/121308), [photo](https://www.inaturalist.org/photos/11906241) (CC BY, Katja Schulz).
- White-crowned sparrow (_Zonotrichia leucophrys_): half its sightings 95 to 1,752 ft. [Taxon](https://www.inaturalist.org/taxa/9176), [photo](https://www.inaturalist.org/photos/27928) (CC BY, Mike Baird).
- Tropical house cricket (_Gryllodes sigillatus_): half its sightings 112 to 1,736 ft. [Taxon](https://www.inaturalist.org/taxa/154340), [photo](https://www.inaturalist.org/photos/49883951) (CC BY, Bill Levine).
- Acmon blue (_Icaricia acmon_): half its sightings 207 to 1,749 ft. [Taxon](https://www.inaturalist.org/taxa/520456), [photo](https://www.inaturalist.org/photos/499276) (CC BY, John Hibbard).
- Painted lady (_Vanessa cardui_): half its sightings 171 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/48548), [photo](https://www.inaturalist.org/photos/225355906) (CC BY, L.J. Lamera).

#### More 320: Moro Rock (Sequoia National Park, California)

- Answer 6,725 ft (published in feet): [source](https://www.wikidata.org/wiki/Q2156029); [Wikidata item](https://www.wikidata.org/wiki/Q2156029). Tiles at the spot 6,693 ft. The six's own records there: 5,033 to 6,752 ft (51 records).
- Spot 36.5442, -118.765; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.5442&lng=-118.765&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Red Kaweah, 13,730 ft: [source](https://www.wikidata.org/wiki/Q7304418). Land 17 miles either side, west to east.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon).
- Steller's jay (_Cyanocitta stelleri_): half its sightings 292 to 6,247 ft. [Taxon](https://www.inaturalist.org/taxa/8234), [photo](https://www.inaturalist.org/photos/42731844) (CC0, no rights reserved, uploaded by Zoltán Stekkelpak).
- Western tanager (_Piranga ludoviciana_): half its sightings 584 to 5,272 ft. [Taxon](https://www.inaturalist.org/taxa/9919), [photo](https://www.inaturalist.org/photos/128911726) (CC0, Julie Mount).
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Pale swallowtail (_Papilio eurymedon_): half its sightings 531 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/55521), [photo](https://www.inaturalist.org/photos/75641227) (CC BY, Juli Mallett).
- White-headed woodpecker (_Leuconotopicus albolarvatus_): half its sightings 4,774 to 6,919 ft. [Taxon](https://www.inaturalist.org/taxa/1651488), [photo](https://www.inaturalist.org/photos/538785246) (CC BY, Dan Vickers).

#### More 328: Tahoma (California)

- Answer 6,270 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5844600); [Wikidata item](https://www.wikidata.org/wiki/Q5844600). Tiles at the spot 6,276 ft. The six's own records there: 6,237 to 6,368 ft (44 records).
- Spot 39.0675, -120.128; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.0675&lng=-120.128&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Dicks Peak, 9,974 ft: [source](https://en.wikipedia.org/wiki/Dicks_Peak). Land 14 miles either side, south to north.
- Steller's jay (_Cyanocitta stelleri_): half its sightings 292 to 6,247 ft. [Taxon](https://www.inaturalist.org/taxa/8234), [photo](https://www.inaturalist.org/photos/42731844) (CC0, no rights reserved, uploaded by Zoltán Stekkelpak).
- Western tanager (_Piranga ludoviciana_): half its sightings 584 to 5,272 ft. [Taxon](https://www.inaturalist.org/taxa/9919), [photo](https://www.inaturalist.org/photos/128911726) (CC0, Julie Mount).
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson).
- Douglas's squirrel (_Tamiasciurus douglasii_): half its sightings 213 to 3,862 ft. [Taxon](https://www.inaturalist.org/taxa/46259), [photo](https://www.inaturalist.org/photos/7034923) (CC0, Guerric Haché).
- Pale swallowtail (_Papilio eurymedon_): half its sightings 531 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/55521), [photo](https://www.inaturalist.org/photos/75641227) (CC BY, Juli Mallett).
- White-headed woodpecker (_Leuconotopicus albolarvatus_): half its sightings 4,774 to 6,919 ft. [Taxon](https://www.inaturalist.org/taxa/1651488), [photo](https://www.inaturalist.org/photos/538785246) (CC BY, Dan Vickers).

#### More 332: Angelus Oaks (California)

- Answer 5,800 ft (published in feet): [source](https://www.wikidata.org/wiki/Q3478145); [Wikidata item](https://www.wikidata.org/wiki/Q3478145). Tiles at the spot 5,761 ft. The six's own records there: 5,942 to 6,640 ft (15 records).
- Spot 34.14583, -116.9825; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.14583&lng=-116.9825&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gorgonio Mountain, 11,503 ft: [source](https://www.wikidata.org/wiki/Q3364408). Land 12 miles either side, west to east.
- Western wood-pewee (_Contopus sordidulus_): half its sightings 515 to 5,240 ft. [Taxon](https://www.inaturalist.org/taxa/16079), [photo](https://www.inaturalist.org/photos/466488938) (CC BY, Dan Vickers).
- Echo azure (_Celastrina echo_): half its sightings 564 to 4,961 ft. [Taxon](https://www.inaturalist.org/taxa/52484), [photo](https://www.inaturalist.org/photos/906719) (CC BY, John Hibbard).
- California hairstreak (_Satyrium californica_): half its sightings 961 to 4,908 ft. [Taxon](https://www.inaturalist.org/taxa/54024), [photo](https://www.inaturalist.org/photos/680689117) (CC BY, Andrew McKinlay).
- Boisduval's blue (_Icaricia icarioides_): half its sightings 2,467 to 6,339 ft. [Taxon](https://www.inaturalist.org/taxa/520457), [photo](https://www.inaturalist.org/photos/15178560) (CC BY, Brook).
- Pale swallowtail (_Papilio eurymedon_): half its sightings 531 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/55521), [photo](https://www.inaturalist.org/photos/75641227) (CC BY, Juli Mallett).
- Lawrence's goldfinch (_Spinus lawrencei_): half its sightings 682 to 3,130 ft. [Taxon](https://www.inaturalist.org/taxa/145309), [photo](https://www.inaturalist.org/photos/382029974) (CC0, Irene).

#### More 334: Carson Pass (Eldorado National Forest, California)

- Answer 8,650 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q2437583); [Wikidata item](https://www.wikidata.org/wiki/Q2437583). Tiles at the spot 8,596 ft. The six's own records there: 8,248 to 8,983 ft (71 records).
- Spot 38.6939, -119.988; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.6939&lng=-119.988&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Freel Peak, 10,886 ft: [source](https://www.wikidata.org/wiki/Q8526079). Land 15 miles either side, southwest to northeast.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon).
- Hoary comma (_Polygonia gracilis_): half its sightings 3,271 to 7,434 ft. [Taxon](https://www.inaturalist.org/taxa/50391), [photo](https://www.inaturalist.org/photos/3069662) (CC BY, Laura Gaudette).
- Belding's ground squirrel (_Urocitellus beldingi_): half its sightings 3,963 to 8,048 ft. [Taxon](https://www.inaturalist.org/taxa/179995), [photo](https://www.inaturalist.org/photos/51366111) (CC BY, Dan Johnson).
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson).
- Clark's nutcracker (_Nucifraga columbiana_): half its sightings 5,052 to 8,586 ft. [Taxon](https://www.inaturalist.org/taxa/8520), [photo](https://www.inaturalist.org/photos/1629081) (CC BY-SA, Mike's Birds).
- Mountain lady beetle (_Coccinella monticola_): half its sightings 4,833 to 7,382 ft. [Taxon](https://www.inaturalist.org/taxa/217266), [photo](https://www.inaturalist.org/photos/420089559) (CC0, Robbie Hannawacker).

#### More 350: Gaylor Lakes (Yosemite Wilderness, California)

- Answer 10,335 ft (published in feet): [source](https://www.wikidata.org/wiki/Q27688837); [Wikidata item](https://www.wikidata.org/wiki/Q27688837). Tiles at the spot 10,335 ft. The six's own records there: 10,335 to 10,528 ft (200 records).
- Spot 37.9126, -119.269; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.9126&lng=-119.269&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Dana, 13,061 ft: [source](https://www.wikidata.org/wiki/Q1862168). Land 5 miles either side, west to east.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon).
- Chryxus Arctic (_Oeneis chryxus_): half its sightings 2,703 to 7,995 ft. [Taxon](https://www.inaturalist.org/taxa/117369), [photo](https://www.inaturalist.org/photos/293129443) (CC0, Robbie Hannawacker).
- American pika (_Ochotona princeps_): half its sightings 5,925 to 11,089 ft. [Taxon](https://www.inaturalist.org/taxa/43188), [photo](https://www.inaturalist.org/photos/576126020) (CC BY, Jared Shorma).
- Lustrous copper (_Lycaena cupreus_): half its sightings 6,194 to 9,672 ft. [Taxon](https://www.inaturalist.org/taxa/117322), [photo](https://www.inaturalist.org/photos/4184029) (CC0, no rights reserved).
- Shasta blue (_Icaricia shasta_): half its sightings 8,271 to 11,355 ft. [Taxon](https://www.inaturalist.org/taxa/520407), [photo](https://www.inaturalist.org/photos/221799442) (CC0, Dan Fitzgerald (Fitz)).
- Common golden-mantled ground squirrel (_Callospermophilus lateralis_): half its sightings 6,493 to 9,114 ft. [Taxon](https://www.inaturalist.org/taxa/180010), [photo](https://www.inaturalist.org/photos/4859897) (CC BY-SA, Judy Gallagher).

#### More 353: Chasm Lake (Rocky Mountain National Park, Colorado)

- Answer 11,794 ft (published in feet): [source](https://www.wikidata.org/wiki/Q87993001); [Wikidata item](https://www.wikidata.org/wiki/Q87993001). Tiles at the spot 11,795 ft. The six's own records there: 11,526 to 13,576 ft (72 records).
- Spot 40.2584, -105.6048; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.2584&lng=-105.6048&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Longs Peak, 14,260 ft: [source](https://www.wikidata.org/wiki/Q1317383). Land 5 miles either side, southwest to northeast.
- Rock orbweaver (_Aculepeira carbonarioides_): half its sightings 3,799 to 10,367 ft. [Taxon](https://www.inaturalist.org/taxa/212477), [photo](https://www.inaturalist.org/photos/214500180) (CC BY, Luke Padon).
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon).
- American pika (_Ochotona princeps_): half its sightings 5,925 to 11,089 ft. [Taxon](https://www.inaturalist.org/taxa/43188), [photo](https://www.inaturalist.org/photos/576126020) (CC BY, Jared Shorma).
- White-tailed ptarmigan (_Lagopus leucura_): half its sightings 5,866 to 10,531 ft. [Taxon](https://www.inaturalist.org/taxa/974), [photo](https://www.inaturalist.org/photos/58193613) (CC0, no rights reserved, uploaded by Braden J. Judson).
- Brown-capped rosy-finch (_Leucosticte australis_): half its sightings 8,855 to 12,949 ft. [Taxon](https://www.inaturalist.org/taxa/9612), [photo](https://www.inaturalist.org/photos/176770782) (CC BY, Tom Kennedy).
- Common golden-mantled ground squirrel (_Callospermophilus lateralis_): half its sightings 6,493 to 9,114 ft. [Taxon](https://www.inaturalist.org/taxa/180010), [photo](https://www.inaturalist.org/photos/4859897) (CC BY-SA, Judy Gallagher).

#### More 356: Gem Lakes (John Muir Wilderness, California)

- Answer 10,940 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q123585433); [Wikidata item](https://www.wikidata.org/wiki/Q123585433). Tiles at the spot 10,945 ft. The six's own records there: 10,568 to 10,876 ft (27 records).
- Spot 37.39, -118.7584; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.39&lng=-118.7584&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Morgan, 13,754 ft: [source](https://www.wikidata.org/wiki/Q6922255). Land 5 miles either side, southwest to northeast.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon).
- Gray-crowned rosy-finch (_Leucosticte tephrocotis_): half its sightings 3,389 to 8,701 ft. [Taxon](https://www.inaturalist.org/taxa/9617), [photo](https://www.inaturalist.org/photos/2816193) (CC BY, Nigel Voaden).
- American pika (_Ochotona princeps_): half its sightings 5,925 to 11,089 ft. [Taxon](https://www.inaturalist.org/taxa/43188), [photo](https://www.inaturalist.org/photos/576126020) (CC BY, Jared Shorma).
- Clark's nutcracker (_Nucifraga columbiana_): half its sightings 5,052 to 8,586 ft. [Taxon](https://www.inaturalist.org/taxa/8520), [photo](https://www.inaturalist.org/photos/1629081) (CC BY-SA, Mike's Birds).
- Lustrous copper (_Lycaena cupreus_): half its sightings 6,194 to 9,672 ft. [Taxon](https://www.inaturalist.org/taxa/117322), [photo](https://www.inaturalist.org/photos/4184029) (CC0, no rights reserved).
- Mormon cricket (_Anabrus simplex_): half its sightings 5,023 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/143905), [photo](https://www.inaturalist.org/photos/694817784) (CC BY, Dan Vickers).

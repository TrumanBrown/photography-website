# How high: the rounds (data report)

Built 2026-11-29 by `scripts/build-how-high.mjs` from the spots in
`scripts/how-high-spots.json`, which `scripts/how-high-spots.mjs` found.

## Counts

- Daily rotation: 120 spots from 2026-11-28, so 120 days before a repeat, 11 of them above 10,000 ft. The first 15 are the launch set, unchanged but for photos and high point labels.
- More spots: 361, 31 of them above 10,000 ft, never used by the daily rotation, so 36 days of ten before a keen player meets a repeat. It stays hidden until it holds 400.
- 481 spots in 36 countries. 59 daily and 266 More spots in the US. 1188 species, each with one band and one photo everywhere it's used.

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
| 0 to 99 ft          | 71    |
| 100 to 1,999 ft     | 102   |
| 2,000 to 4,999 ft   | 64    |
| 5,000 to 7,999 ft   | 67    |
| 8,000 to 10,999 ft  | 45    |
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

The finder started from 128,433 Wikidata places, kept 25,117 in busy iNaturalist cells whose tiles roughly agreed with their published height, and looked for a high point round 5,006 of them. The builder then turned down 1030 spots:

- fewer than six animals with two records in the busiest month: 373
- fewer than four of the six bands point near the answer: 354
- published height more than 50 m from the tiles: 249
- the six's own records sit well above or below the spot: 41
- no records within 2 km in the local copy: 6
- the high point's published height and the tiles disagree by more than 120 m: 5
- the pin is 5.9 km from Herndon's point on Wikidata: 1
- the pin is 1.6 km from Milton's point on Wikidata: 1

Every check runs on every build, for every round but the launch set: the published height within 50 m of the tiles, a published 0 refused where the tiles say more than 15 m, the high point within 120 m of the tiles, at least six animals, at least four of the six bands within half their width (and 350 m) of the answer, the spot within 120 m of the middle 80% of the six's own records round it, no species whose shown name carries a word of the spot's name or region, no two spots within 5 km, the two sets sharing no spot, the region's country where the pin is (within 3 km on a border) and its state not one Natural Earth puts only in another country, and the high point label on the highest land the line draws (within 100 ft, or the nearest named summit within 2 km of the top, or no label). The tests check the built sets again.

## Photos

1457 photos looked at by eye and passed, and 936 turned down in all (with why) in `src/lib/hobbies/how-high-photos.json`. Each photo was seen on a numbered contact sheet and its four corners, where a name or a web address sits: the first 1,324 passed thirty to a sheet, with the corners at the medium copy's own size and Tesseract OCR on the top and bottom fifths as a pointer, and the rest twelve to a sheet near full size, with the corners at the large copy's own size. Where a species' first photo failed, its next few candidates went on one sheet and the best was picked by eye.

## Known weak spots

- More spots holds 361 spots, 31 of them above 10,000 ft (8.6%), so it's hidden again: 400 needs 33 high rounds and 400 whose photos all passed. The second audit's rules (2026-11-29) took out 43 of the 403: 29 whose answer sits more than 100 ft from the tiles at the pin (Brookmont, Vancouver, Breckenridge, Choquepuquio and 25 more; El Tatio stayed by moving its pin 400 m to where the tiles read its published 4,320 m), McGee Creek, whose Wikidata point sits 237 m below its published height, and 13 that can't make six with at most four birds in any of their three busiest months, nine of them high Andean and Himalayan spots (Tengboche, Poon Hill, Uyuni, Abra Pampa, Chinchero, Málaga Pass, Humantay Lake, Yanque, Amantaní). The other 41 rounds that had five or six birds were dealt again with non-bird animals in their place. Coquitlam moved to its Wikidata point and was built again (80 ft against 108 ft on the tiles). Eight new high lakes in the Sierra Nevada, Utah and Colorado took some of the high rounds' place (Alpine Pond, Wall Lake, Lost Lake, Hurd Lake, North Lake, Fletcher Lake, Second Lake, and Gem Lakes on a new Mormon cricket photo), found by asking Wikidata for every US lake and pass above 3,060 m, article or not, and the local copy for the animals round each. Vermilion Lake (10,550 ft) waits on a golden trout photo that isn't in a hand, and about 90 more built rounds wait on photos nobody has looked at.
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
- The daily set keeps what it shipped with, so it still has rounds the new More rules would refuse: 16 answers more than 100 ft from the tiles (Lake Louise, Tokyo, Tucson, Guanajuato, Montpellier, Punta Marguareis, Conococha Lake, Mount Rushmore, Centennial, Centerville, Brian Head, Romagnese, Grazalema, Boerne, Lahaina, Morongo Valley) and 22 with five or six birds (Namche, Machu Picchu, Melbourne, Mexico City, Canberra, Sucre, Ambato, Panajachel, Copacabana, Conococha Lake, Lake Tragadero, Socoroma, Monterrey, San Salvador, Cairns, Markham, Olympia, Scottsdale, West Sacramento, Isla Vista, Paradise, Morongo Valley). No daily town's pin is more than 1 km from its Wikidata point.
- The new high lakes lean harder on the same alpine animals: yellow-bellied marmot, American pika and golden-mantled ground squirrel are in most of them.

## Audit sample

Forty rounds drawn at random (seed 20261129) from the 210 More spots added since 40c4f7a, each with its sources.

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

#### More 41: Göttingen (Lower Saxony, Germany)

- Answer 490 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3033); [Wikidata item](https://www.wikidata.org/wiki/Q3033). Tiles at the spot 512 ft. The six's own records there: 495 to 574 ft (150 records).
- Spot 51.53389, 9.93556; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=51.53389&lng=9.93556&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Hoher Hagen, 1,620 ft: [source](https://www.wikidata.org/wiki/Q1623902). Land 10 miles either side, southwest to northeast.
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa).
- Marmalade hover fly (_Episyrphus balteatus_): half its sightings 72 to 676 ft. [Taxon](https://www.inaturalist.org/taxa/52482), [photo](https://www.inaturalist.org/photos/43827195) (CC0, Iain Robson).
- European firebug (_Pyrrhocoris apterus_): half its sightings 223 to 794 ft. [Taxon](https://www.inaturalist.org/taxa/55610), [photo](https://www.inaturalist.org/photos/34352106) (CC BY-SA, Kudaibergen Amirekul).
- European nursery web spider (_Pisaura mirabilis_): half its sightings 102 to 630 ft. [Taxon](https://www.inaturalist.org/taxa/55787), [photo](https://www.inaturalist.org/photos/29798568) (CC BY, Barry Walter).
- Ashy mining bee (_Andrena cineraria_): half its sightings 105 to 512 ft. [Taxon](https://www.inaturalist.org/taxa/70400), [photo](https://www.inaturalist.org/photos/38169452) (CC BY, Kai Löhr).
- Ladder-backed hover fly (_Melanostoma scalare_): half its sightings 95 to 479 ft. [Taxon](https://www.inaturalist.org/taxa/70405), [photo](https://www.inaturalist.org/photos/151588200) (CC0, Quentin Groom).

#### More 43: Leipzig (Saxony, Germany)

- Answer 360 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q2079); [Wikidata item](https://www.wikidata.org/wiki/Q2079). Tiles at the spot 390 ft. The six's own records there: 358 to 400 ft (329 records).
- Spot 51.34063, 12.37473; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=51.34063&lng=12.37473&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Löbenberg, 790 ft: [source](https://www.wikidata.org/wiki/Q1879600). Land 22 miles either side, west to east.
- Fairy-ring longhorn beetle (_Pseudovadonia livida_): half its sightings 174 to 1,302 ft. [Taxon](https://www.inaturalist.org/taxa/324354), [photo](https://www.inaturalist.org/photos/78943219) (CC BY, Liam Maguire).
- Mediterranean spotted chafer (_Oxythyrea funesta_): half its sightings 312 to 1,079 ft. [Taxon](https://www.inaturalist.org/taxa/68328), [photo](https://www.inaturalist.org/photos/67908268) (CC BY, anasacuta).
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571).
- Seven-spotted lady beetle (_Coccinella septempunctata_): half its sightings 98 to 745 ft. [Taxon](https://www.inaturalist.org/taxa/51702), [photo](https://www.inaturalist.org/photos/5873768) (CC BY, Katja Schulz).
- Common swift (_Apus apus_): half its sightings 171 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/6638), [photo](https://www.inaturalist.org/photos/217339640) (CC BY, euqirneto).
- Carrion crow (_Corvus corone_): half its sightings 52 to 607 ft. [Taxon](https://www.inaturalist.org/taxa/204496), [photo](https://www.inaturalist.org/photos/30484503) (CC0, Damiano Oldoni).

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

#### More 77: Pune (Maharashtra, India)

- Answer 1,840 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1538); [Wikidata item](https://www.wikidata.org/wiki/Q1538). Tiles at the spot 1,818 ft. The six's own records there: 1,834 to 1,890 ft (48 records).
- Spot 18.52111, 73.85528; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=18.52111&lng=73.85528&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Vetal Hill, 2,600 ft: [source](https://www.wikidata.org/wiki/Q4117772). Land 5 miles either side, west to east.
- Red pierrot (_Talicada nyseus_): half its sightings 256 to 2,513 ft. [Taxon](https://www.inaturalist.org/taxa/51569), [photo](https://www.inaturalist.org/photos/171376657) (CC BY, Renjith Jacob Mathews).
- Red-whiskered bulbul (_Pycnonotus jocosus_): half its sightings 49 to 1,877 ft. [Taxon](https://www.inaturalist.org/taxa/14591), [photo](https://www.inaturalist.org/photos/76941471) (CC0, Krista Maxwell).
- Decorative vleispider (_Leucauge decorata_): half its sightings 131 to 1,939 ft. [Taxon](https://www.inaturalist.org/taxa/154523), [photo](https://www.inaturalist.org/photos/490167458) (CC BY, stli_).
- Lemon migrant (_Catopsilia pomona_): half its sightings 95 to 1,033 ft. [Taxon](https://www.inaturalist.org/taxa/133443), [photo](https://www.inaturalist.org/photos/45313261) (CC BY, Attila Oláh).
- Six-spotted zigzag ladybird (_Cheilomenes sexmaculata_): half its sightings 49 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/319910), [photo](https://www.inaturalist.org/photos/71596572) (CC BY, renjus box).
- Common Mormon swallowtail (_Papilio polytes_): half its sightings 39 to 696 ft. [Taxon](https://www.inaturalist.org/taxa/51588), [photo](https://www.inaturalist.org/photos/53095626) (CC BY, saydelah).

#### More 81: Seat Pleasant (Maryland)

- Answer 108 ft (published in feet): [source](https://en.wikipedia.org/wiki/Seat_Pleasant%2C_Maryland); [Wikidata item](https://www.wikidata.org/wiki/Q753716). Tiles at the spot 115 ft. The six's own records there: 128 to 144 ft (16 records).
- Spot 38.8953, -76.9022; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.8953&lng=-76.9022&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Saint Alban, 380 ft: [source](https://www.wikidata.org/wiki/Q31550862). Land 11 miles either side, west to east.
- Variegated fritillary (_Euptoieta claudia_): half its sightings 367 to 1,283 ft. [Taxon](https://www.inaturalist.org/taxa/68244), [photo](https://www.inaturalist.org/photos/2022334) (CC BY, Laura Clark).
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson).
- Black swallowtail (_Papilio polyxenes_): half its sightings 243 to 955 ft. [Taxon](https://www.inaturalist.org/taxa/58523), [photo](https://www.inaturalist.org/photos/3865869) (CC BY, Laura Clark).
- Huron skipper (_Atalopedes huron_): half its sightings 276 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/1455248), [photo](https://www.inaturalist.org/photos/5180005) (CC BY, Carrie Seltzer).
- Eastern tailed-blue (_Everes comyntas_): half its sightings 308 to 906 ft. [Taxon](https://www.inaturalist.org/taxa/58555), [photo](https://www.inaturalist.org/photos/3568342) (CC BY, Laura Clark).
- Northern paper wasp (_Polistes fuscatus_): half its sightings 308 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/52757), [photo](https://www.inaturalist.org/photos/1386034) (CC BY, Bill Keim).

#### More 93: Edinburgh (Scotland, United Kingdom)

- Answer 150 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q23436); [Wikidata item](https://www.wikidata.org/wiki/Q23436). Tiles at the spot 236 ft. The six's own records there: 92 to 299 ft (266 records).
- Spot 55.95333, -3.18917; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=55.95333&lng=-3.18917&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point South Black Hill, 1,850 ft: [source](https://www.wikidata.org/wiki/Q19309268). Land 11 miles either side, southwest to northeast.
- Small skipper (_Thymelicus sylvestris_): half its sightings 213 to 1,079 ft. [Taxon](https://www.inaturalist.org/taxa/128544), [photo](https://www.inaturalist.org/photos/20473683) (CC BY, Frank Sengpiel).
- Eurasian magpie (_Pica pica_): half its sightings 98 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/891696), [photo](https://www.inaturalist.org/photos/28292251) (CC BY, Kai Löhr).
- Common wood-pigeon (_Columba palumbus_): half its sightings 79 to 725 ft. [Taxon](https://www.inaturalist.org/taxa/3048), [photo](https://www.inaturalist.org/photos/108521205) (CC BY-SA, hedera.baltica).
- Carrion crow (_Corvus corone_): half its sightings 52 to 607 ft. [Taxon](https://www.inaturalist.org/taxa/204496), [photo](https://www.inaturalist.org/photos/30484503) (CC0, Damiano Oldoni).
- Eastern gray squirrel (_Sciurus carolinensis_): half its sightings 118 to 663 ft. [Taxon](https://www.inaturalist.org/taxa/46017), [photo](https://www.inaturalist.org/photos/22144449) (CC BY-SA, Diliff).
- European herring gull (_Larus argentatus_): half its sightings 10 to 108 ft. [Taxon](https://www.inaturalist.org/taxa/204533), [photo](https://www.inaturalist.org/photos/7853699) (CC0, Dag Endresen).

#### More 105: Gardiner (Montana)

- Answer 5,260 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q957037); [Wikidata item](https://www.wikidata.org/wiki/Q957037). Tiles at the spot 5,318 ft. The six's own records there: 5,279 to 5,410 ft (85 records).
- Spot 45.03694, -110.71389; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=45.03694&lng=-110.71389&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Electric Peak, 10,969 ft: [source](<https://en.wikipedia.org/wiki/Electric_Peak_(Montana)>). Land 8 miles either side, west to east.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger).
- Northern rubber boa (_Charina bottae_): half its sightings 1,112 to 5,600 ft. [Taxon](https://www.inaturalist.org/taxa/243962), [photo](https://www.inaturalist.org/photos/136537167) (CC BY, mdettling).
- Black-billed magpie (_Pica hudsonia_): half its sightings 2,178 to 6,109 ft. [Taxon](https://www.inaturalist.org/taxa/143853), [photo](https://www.inaturalist.org/photos/209864875) (CC BY, Bob Virag).
- Pine siskin (_Spinus pinus_): half its sightings 322 to 3,743 ft. [Taxon](https://www.inaturalist.org/taxa/145304), [photo](https://www.inaturalist.org/photos/1568353) (CC BY, Bill Keim).
- Mountain cottontail (_Sylvilagus nuttallii_): half its sightings 3,219 to 5,984 ft. [Taxon](https://www.inaturalist.org/taxa/43109), [photo](https://www.inaturalist.org/photos/441730677) (CC BY, Desiree L. Narango).
- Pinyon jay (_Gymnorhinus cyanocephalus_): half its sightings 5,128 to 6,814 ft. [Taxon](https://www.inaturalist.org/taxa/8618), [photo](https://www.inaturalist.org/photos/577310269) (CC BY, Dan Vickers).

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

#### More 110: University Gardens (New York)

- Answer 148 ft (published in feet): [source](https://en.wikipedia.org/wiki/University_Gardens%2C_New_York); [Wikidata item](https://www.wikidata.org/wiki/Q3452193). Tiles at the spot 118 ft. The six's own records there: 43 to 138 ft (21 records).
- Spot 40.7742, -73.7267; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.7742&lng=-73.7267&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Jayne's Hill, 401 ft: [source](https://www.wikidata.org/wiki/Q6167866). Land 19 miles either side, west to east.
- American robin (_Turdus migratorius_): half its sightings 230 to 1,129 ft. [Taxon](https://www.inaturalist.org/taxa/12727), [photo](https://www.inaturalist.org/photos/1548878) (CC BY, Laura Clark).
- Small white (_Pieris rapae_): half its sightings 105 to 846 ft. [Taxon](https://www.inaturalist.org/taxa/55626), [photo](https://www.inaturalist.org/photos/510152) (CC BY, Jon Sullivan).
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark).
- Spotted lanternfly (_Lycorma delicatula_): half its sightings 108 to 778 ft. [Taxon](https://www.inaturalist.org/taxa/324726), [photo](https://www.inaturalist.org/photos/219582483) (CC BY, Douglas Hooper).
- Eastern black carpenter ant (_Camponotus pennsylvanicus_): half its sightings 194 to 827 ft. [Taxon](https://www.inaturalist.org/taxa/129902), [photo](https://www.inaturalist.org/photos/47458172) (CC BY, Summit Metro Parks).
- Diamondback terrapin (_Malaclemys terrapin_): half its sightings 0 to 13 ft. [Taxon](https://www.inaturalist.org/taxa/39836), [photo](https://www.inaturalist.org/photos/34743085) (CC BY, Kristy Morley).

#### More 119: Thorofare (New Jersey)

- Answer 20 ft (published in feet): [source](https://en.wikipedia.org/wiki/Thorofare%2C_New_Jersey); [Wikidata item](https://www.wikidata.org/wiki/Q7796611). Tiles at the spot 20 ft. The six's own records there: 7 to 23 ft (21 records).
- Spot 39.8422, -75.1964; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.8422&lng=-75.1964&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Ebright Azimuth, 448 ft: [source](https://en.wikipedia.org/wiki/Ebright_Azimuth). Land 20 miles either side, west to east.
- Wild turkey (_Meleagris gallopavo_): half its sightings 240 to 1,135 ft. [Taxon](https://www.inaturalist.org/taxa/906), [photo](https://www.inaturalist.org/photos/1241616) (CC BY, Bill Keim).
- Blue dasher (_Pachydiplax longipennis_): half its sightings 75 to 784 ft. [Taxon](https://www.inaturalist.org/taxa/59774), [photo](https://www.inaturalist.org/photos/1807075) (CC BY, Laura Clark).
- Red-spotted admiral (_Limenitis arthemis_): half its sightings 384 to 1,070 ft. [Taxon](https://www.inaturalist.org/taxa/60607), [photo](https://www.inaturalist.org/photos/2130437) (CC BY, Laura Clark).
- Bald-faced hornet (_Dolichovespula maculata_): half its sightings 246 to 863 ft. [Taxon](https://www.inaturalist.org/taxa/52911), [photo](https://www.inaturalist.org/photos/46048763) (CC BY, Carrie Seltzer).
- Giant sweat bee (_Dieunomia heteropoda_): half its sightings 82 to 623 ft. [Taxon](https://www.inaturalist.org/taxa/308859), [photo](https://www.inaturalist.org/photos/411700410) (CC BY, Michelle Orcutt).
- Hackberry emperor (_Asterocampa celtis_): half its sightings 499 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/68264), [photo](https://www.inaturalist.org/photos/16143308) (CC BY, Susan Berg).

#### More 134: Milwaukee (Wisconsin)

- Answer 617 ft (published in feet): [source](https://en.wikipedia.org/wiki/Milwaukee); [Wikidata item](https://www.wikidata.org/wiki/Q37836). Tiles at the spot 673 ft. The six's own records there: 653 to 722 ft (28 records).
- Spot 43.05, -87.95; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=43.05&lng=-87.95&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Lapham Hill, 1,230 ft: [source](https://www.wikidata.org/wiki/Q49043482). Land 26 miles either side, west to east.
- Painted lady (_Vanessa cardui_): half its sightings 171 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/48548), [photo](https://www.inaturalist.org/photos/225355906) (CC BY, L.J. Lamera).
- White-breasted nuthatch (_Sitta carolinensis_): half its sightings 276 to 1,020 ft. [Taxon](https://www.inaturalist.org/taxa/14801), [photo](https://www.inaturalist.org/photos/58018226) (CC BY, stephen).
- Small milkweed bug (_Lygaeus kalmii_): half its sightings 282 to 1,014 ft. [Taxon](https://www.inaturalist.org/taxa/62045), [photo](https://www.inaturalist.org/photos/5093042) (CC0, no rights reserved, uploaded by Jesse Rorabaugh).
- Common eastern bumble bee (_Bombus impatiens_): half its sightings 213 to 860 ft. [Taxon](https://www.inaturalist.org/taxa/118970), [photo](https://www.inaturalist.org/photos/4281239) (CC BY, Carrie Seltzer).
- Peck's skipper (_Polites peckius_): half its sightings 292 to 879 ft. [Taxon](https://www.inaturalist.org/taxa/133631), [photo](https://www.inaturalist.org/photos/10294501) (CC0, Andy Wilson).
- Goldenrod soldier beetle (_Chauliognathus pensylvanicus_): half its sightings 535 to 961 ft. [Taxon](https://www.inaturalist.org/taxa/216649), [photo](https://www.inaturalist.org/photos/602935258) (CC BY, Wildreturn).

#### More 146: Leganés (Community of Madrid, Spain)

- Answer 2,190 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q77433); [Wikidata item](https://www.wikidata.org/wiki/Q77433). Tiles at the spot 2,218 ft. The six's own records there: 2,221 to 2,221 ft (318 records).
- Spot 40.32825, -3.7654; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.32825&lng=-3.7654&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro Almodóvar, 2,390 ft: [source](https://www.wikidata.org/wiki/Q24003581). Land 12 miles either side, southwest to northeast.
- Elm leaf beetle (_Xanthogaleruca luteola_): half its sightings 144 to 2,024 ft. [Taxon](https://www.inaturalist.org/taxa/233683), [photo](https://www.inaturalist.org/photos/109277714) (CC0, Claudia Schipp).
- Rush veneer (_Nomophila noctuella_): half its sightings 105 to 1,063 ft. [Taxon](https://www.inaturalist.org/taxa/124027), [photo](https://www.inaturalist.org/photos/52009881) (CC BY, Henry de Lange).
- Variegated cutworm moth (_Peridroma saucia_): half its sightings 243 to 1,142 ft. [Taxon](https://www.inaturalist.org/taxa/179339), [photo](https://www.inaturalist.org/photos/44985474) (CC BY-SA, Meghan Cassidy).
- Viper's bugloss moth (_Ethmia bipunctella_): half its sightings 220 to 1,106 ft. [Taxon](https://www.inaturalist.org/taxa/219582), [photo](https://www.inaturalist.org/photos/549354395) (CC BY, SteveM4560).
- Diamondback moth (_Plutella xylostella_): half its sightings 135 to 968 ft. [Taxon](https://www.inaturalist.org/taxa/126765), [photo](https://www.inaturalist.org/photos/37516257) (CC BY-SA, Kudaibergen Amirekul).
- Double-striped pug (_Gymnoscelis rufifasciata_): half its sightings 85 to 784 ft. [Taxon](https://www.inaturalist.org/taxa/311619), [photo](https://www.inaturalist.org/photos/46832999) (CC BY, Kyle Copas).

#### More 150: L'Hospitalet de Llobregat (Catalonia, Spain)

- Answer 30 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q15470); [Wikidata item](https://www.wikidata.org/wiki/Q15470). Tiles at the spot 46 ft. The six's own records there: 20 to 102 ft (13 records).
- Spot 41.35889, 2.09917; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=41.35889&lng=2.09917&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Montau, 2,160 ft: [source](https://www.wikidata.org/wiki/Q6904469). Land 13 miles either side, west to east.
- Common hoopoe (_Upupa epops_): half its sightings 69 to 1,286 ft. [Taxon](https://www.inaturalist.org/taxa/20969), [photo](https://www.inaturalist.org/photos/3138588) (CC BY, Nils).
- Oleander aphid (_Aphis nerii_): half its sightings 108 to 896 ft. [Taxon](https://www.inaturalist.org/taxa/71154), [photo](https://www.inaturalist.org/photos/13446466) (CC BY, Katja Schulz).
- Two-spotted lady beetle (_Adalia bipunctata_): half its sightings 72 to 804 ft. [Taxon](https://www.inaturalist.org/taxa/52506), [photo](https://www.inaturalist.org/photos/63106443) (CC BY, Alexis Tinker-Tsavalas).
- Agapanthia suturalis (_Agapanthia suturalis_): half its sightings 59 to 705 ft. [Taxon](https://www.inaturalist.org/taxa/496445), [photo](https://www.inaturalist.org/photos/132827453) (CC BY, Mehdi Chetibi).
- Marmalade hover fly (_Episyrphus balteatus_): half its sightings 72 to 676 ft. [Taxon](https://www.inaturalist.org/taxa/52482), [photo](https://www.inaturalist.org/photos/43827195) (CC0, Iain Robson).
- Argentine ant (_Linepithema humile_): half its sightings 59 to 545 ft. [Taxon](https://www.inaturalist.org/taxa/68165), [photo](https://www.inaturalist.org/photos/40081268) (CC0, Andy Kleinhesselink).

#### More 151: Salbertrand (Piedmont, Italy)

- Answer 3,390 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q10250); [Wikidata item](https://www.wikidata.org/wiki/Q10250). Tiles at the spot 3,396 ft. The six's own records there: 3,350 to 3,458 ft (17 records).
- Spot 45.07204, 6.88321; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=45.07204&lng=6.88321&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Pointe de Ronce, 11,850 ft: [source](https://www.wikidata.org/wiki/Q1157011). Land 17 miles either side, south to north.
- Chalkhill blue (_Polyommatus coridon_): half its sightings 866 to 4,813 ft. [Taxon](https://www.inaturalist.org/taxa/109983), [photo](https://www.inaturalist.org/photos/28415955) (CC BY, carnifex).
- Common mountain bush-cricket (_Antaxius pedestris_): half its sightings 1,519 to 4,249 ft. [Taxon](https://www.inaturalist.org/taxa/326300), [photo](https://www.inaturalist.org/photos/666387297) (CC BY, GRIMA Laurent).
- Great sooty satyr (_Satyrus ferula_): half its sightings 2,388 to 4,698 ft. [Taxon](https://www.inaturalist.org/taxa/347298), [photo](https://www.inaturalist.org/photos/36415430) (CC BY-SA, Gilles San Martin).
- Western green lizard (_Lacerta bilineata_): half its sightings 449 to 2,241 ft. [Taxon](https://www.inaturalist.org/taxa/35900), [photo](https://www.inaturalist.org/photos/118378365) (CC BY, saydelah).
- Common straw grasshopper (_Euchorthippus declivus_): half its sightings 285 to 1,765 ft. [Taxon](https://www.inaturalist.org/taxa/338535), [photo](https://www.inaturalist.org/photos/354971345) (CC BY-SA, Benoit NABHOLZ).
- Jersey tiger (_Euplagia quadripunctaria_): half its sightings 249 to 1,624 ft. [Taxon](https://www.inaturalist.org/taxa/118936), [photo](https://www.inaturalist.org/photos/87474126) (CC0, Norrland).

#### More 159: Penzberg (Bavaria, Germany)

- Answer 1,960 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q254271); [Wikidata item](https://www.wikidata.org/wiki/Q254271). Tiles at the spot 1,982 ft. The six's own records there: 1,969 to 2,024 ft (44 records).
- Spot 47.75, 11.36667; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.75&lng=11.36667&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Krottenkopf, 6,840 ft: [source](https://www.wikidata.org/wiki/Q565442). Land 18 miles either side, southwest to northeast.
- Painted lady (_Vanessa cardui_): half its sightings 171 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/48548), [photo](https://www.inaturalist.org/photos/225355906) (CC BY, L.J. Lamera).
- Heart and dart (_Agrotis exclamationis_): half its sightings 197 to 1,371 ft. [Taxon](https://www.inaturalist.org/taxa/132887), [photo](https://www.inaturalist.org/photos/313957994) (CC BY, SteveM4560).
- Marbled white-spot (_Deltote pygarga_): half its sightings 236 to 1,394 ft. [Taxon](https://www.inaturalist.org/taxa/603136), [photo](https://www.inaturalist.org/photos/143263462) (CC BY, jonesor).
- European rose chafer (_Cetonia aurata_): half its sightings 269 to 1,086 ft. [Taxon](https://www.inaturalist.org/taxa/52402), [photo](https://www.inaturalist.org/photos/4959774) (CC BY, Jason Grant).
- Double line (_Mythimna turca_): half its sightings 404 to 1,191 ft. [Taxon](https://www.inaturalist.org/taxa/465842), [photo](https://www.inaturalist.org/photos/551525645) (CC0, Istvan Sipos).
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571).

#### More 185: Grand Geyser (Yellowstone National Park, Wyoming)

- Answer 7,350 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q543451); [Wikidata item](https://www.wikidata.org/wiki/Q543451). Tiles at the spot 7,352 ft. The six's own records there: 7,300 to 7,388 ft (140 records).
- Spot 44.46668, -110.83698; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=44.46668&lng=-110.83698&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Trischman Knob, 8,573 ft: [source](https://www.wikidata.org/wiki/Q8530490). Land 11 miles either side, south to north.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon).
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger).
- American bison (_Bos bison_): half its sightings 1,637 to 6,624 ft. [Taxon](https://www.inaturalist.org/taxa/208700), [photo](https://www.inaturalist.org/photos/297923496) (CC0, no rights reserved, uploaded by Kathlin Simpkins).
- Mountain bluebird (_Sialia currucoides_): half its sightings 2,612 to 6,552 ft. [Taxon](https://www.inaturalist.org/taxa/12936), [photo](https://www.inaturalist.org/photos/369985509) (CC BY, John Krampl).
- Western pondhawk (_Erythemis collocata_): half its sightings 200 to 3,819 ft. [Taxon](https://www.inaturalist.org/taxa/85408), [photo](https://www.inaturalist.org/photos/23326661) (CC BY, Bill Levine).
- Common golden-mantled ground squirrel (_Callospermophilus lateralis_): half its sightings 6,493 to 9,114 ft. [Taxon](https://www.inaturalist.org/taxa/180010), [photo](https://www.inaturalist.org/photos/4859897) (CC BY-SA, Judy Gallagher).

#### More 194: Marina del Rey (California)

- Answer 0 ft (published in feet): [source](https://en.wikipedia.org/wiki/Marina_del_Rey%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q988140). Tiles at the spot 7 ft. The six's own records there: 0 to 16 ft (182 records).
- Spot 33.97944, -118.45278; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.97944&lng=-118.45278&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Saddle Peak, 2,805 ft: [source](https://www.wikidata.org/wiki/Q7397711). Land 16 miles either side, northwest to southeast.
- Western grebe (_Aechmophorus occidentalis_): half its sightings 10 to 3,451 ft. [Taxon](https://www.inaturalist.org/taxa/4235), [photo](https://www.inaturalist.org/photos/470828134) (CC BY, Dan Vickers).
- Hooded oriole (_Icterus cucullatus_): half its sightings 72 to 1,663 ft. [Taxon](https://www.inaturalist.org/taxa/9319), [photo](https://www.inaturalist.org/photos/13894892) (CC BY, Bill Levine).
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark).
- Yellow-crowned night heron (_Nyctanassa violacea_): half its sightings 16 to 538 ft. [Taxon](https://www.inaturalist.org/taxa/4999), [photo](https://www.inaturalist.org/photos/4356198) (CC BY, Jean-Lou Justine).
- Surf scoter (_Melanitta perspicillata_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/7036), [photo](https://www.inaturalist.org/photos/102932108) (CC BY, Daniel Levitis).
- California sea lion (_Zalophus californianus_): half its sightings 0 to 23 ft. [Taxon](https://www.inaturalist.org/taxa/41740), [photo](https://www.inaturalist.org/photos/43478485) (CC BY, Henrik Kibak).

#### More 203: Altona (Colorado)

- Answer 5,600 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q4736927); [Wikidata item](https://www.wikidata.org/wiki/Q4736927). Tiles at the spot 5,607 ft. The six's own records there: 5,574 to 5,823 ft (23 records).
- Spot 40.1339, -105.283; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.1339&lng=-105.283&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Bear Peak, 8,459 ft: [source](https://www.wikidata.org/wiki/Q4876523). Land 14 miles either side, south to north.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Gopher snake (_Pituophis catenifer_): half its sightings 436 to 4,636 ft. [Taxon](https://www.inaturalist.org/taxa/29044), [photo](https://www.inaturalist.org/photos/35314117) (CC0, Nora Bales).
- Lazuli bunting (_Passerina amoena_): half its sightings 545 to 4,354 ft. [Taxon](https://www.inaturalist.org/taxa/10234), [photo](https://www.inaturalist.org/photos/412649846) (CC BY, Laura Gaudette).
- Woodhouse's toad (_Anaxyrus woodhousii_): half its sightings 1,263 to 4,728 ft. [Taxon](https://www.inaturalist.org/taxa/64989), [photo](https://www.inaturalist.org/photos/146239309) (CC BY, RJ Baltierra).
- Prairie rattlesnake (_Crotalus viridis_): half its sightings 3,563 to 5,787 ft. [Taxon](https://www.inaturalist.org/taxa/81526), [photo](https://www.inaturalist.org/photos/225890861) (CC BY, Andrew Tree).
- Two-spotted melyrid (_Collops bipunctatus_): half its sightings 4,987 to 6,932 ft. [Taxon](https://www.inaturalist.org/taxa/174272), [photo](https://www.inaturalist.org/photos/402706651) (CC BY, F. LaBry).

#### More 207: Mount Grappa (Veneto, Italy)

- Answer 5,830 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q701820); [Wikidata item](https://www.wikidata.org/wiki/Q701820). Tiles at the spot 5,741 ft. The six's own records there: 4,783 to 5,630 ft (37 records).
- Spot 45.87333, 11.79917; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=45.87333&lng=11.79917&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Monte Coppolo - Cópól, 6,790 ft: [source](https://www.wikidata.org/wiki/Q24937268). Land 18 miles either side, north to south.
- Tufted skipper (_Muschampia floccifera_): half its sightings 636 to 4,692 ft. [Taxon](https://www.inaturalist.org/taxa/1321828), [photo](https://www.inaturalist.org/photos/76754210) (CC0, Johannes).
- Chalkhill blue (_Polyommatus coridon_): half its sightings 866 to 4,813 ft. [Taxon](https://www.inaturalist.org/taxa/109983), [photo](https://www.inaturalist.org/photos/28415955) (CC BY, carnifex).
- Large wall brown (_Lasiommata maera_): half its sightings 531 to 4,452 ft. [Taxon](https://www.inaturalist.org/taxa/123629), [photo](https://www.inaturalist.org/photos/48860768) (CC BY, Céline).
- Woodland ringlet (_Erebia medusa_): half its sightings 1,637 to 4,967 ft. [Taxon](https://www.inaturalist.org/taxa/333774), [photo](https://www.inaturalist.org/photos/36360397) (CC BY-SA, Gilles San Martin).
- Apollo (_Parnassius apollo_): half its sightings 2,848 to 6,070 ft. [Taxon](https://www.inaturalist.org/taxa/108799), [photo](https://www.inaturalist.org/photos/214845379) (CC BY, Марина).
- Northern chamois (_Rupicapra rupicapra_): half its sightings 4,409 to 6,421 ft. [Taxon](https://www.inaturalist.org/taxa/42347), [photo](https://www.inaturalist.org/photos/456684191) (CC BY-SA, Giles Laurent).

#### More 215: San Jose (California)

- Answer 80 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q16553); [Wikidata item](https://www.wikidata.org/wiki/Q16553). Tiles at the spot 125 ft. The six's own records there: 115 to 226 ft (36 records).
- Spot 37.30417, -121.87278; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.30417&lng=-121.87278&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Hamilton, 4,350 ft: [source](https://www.wikidata.org/wiki/Q1950508). Land 15 miles either side, west to east.
- Arizona mantis (_Stagmomantis limbata_): half its sightings 292 to 2,959 ft. [Taxon](https://www.inaturalist.org/taxa/121308), [photo](https://www.inaturalist.org/photos/11906241) (CC BY, Katja Schulz).
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard).
- Yellow-rumped warbler (_Setophaga coronata_): half its sightings 105 to 1,224 ft. [Taxon](https://www.inaturalist.org/taxa/145245), [photo](https://www.inaturalist.org/photos/442752262) (CC BY, Dan Vickers).
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen).
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark).
- Argentine ant (_Linepithema humile_): half its sightings 59 to 545 ft. [Taxon](https://www.inaturalist.org/taxa/68165), [photo](https://www.inaturalist.org/photos/40081268) (CC0, Andy Kleinhesselink).

#### More 217: Las Lomas (California)

- Answer 43 ft (published in feet): [source](https://en.wikipedia.org/wiki/Las_Lomas%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q3460997). Tiles at the spot 33 ft. The six's own records there: 10 to 292 ft (17 records).
- Spot 36.86528, -121.73389; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.86528&lng=-121.73389&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Fremont Peak, 3,173 ft: [source](https://www.wikidata.org/wiki/Q5501612). Land 17 miles either side, northwest to southeast.
- Western terrestrial garter snake (_Thamnophis elegans_): half its sightings 1,276 to 5,643 ft. [Taxon](https://www.inaturalist.org/taxa/28398), [photo](https://www.inaturalist.org/photos/48379) (CC0, no rights reserved).
- Pacific chorus frog (_Pseudacris regilla_): half its sightings 194 to 1,755 ft. [Taxon](https://www.inaturalist.org/taxa/24259), [photo](https://www.inaturalist.org/photos/14260127) (CC BY, Brook).
- Giant water scavenger beetle (_Hydrophilus triangularis_): half its sightings 420 to 1,827 ft. [Taxon](https://www.inaturalist.org/taxa/221649), [photo](https://www.inaturalist.org/photos/380282749) (CC BY, Adrienne van den Beemt).
- Disintegrated diving beetle (_Agabus disintegratus_): half its sightings 272 to 1,181 ft. [Taxon](https://www.inaturalist.org/taxa/212610), [photo](https://www.inaturalist.org/photos/607720503) (CC0, JD Flores).
- Threespine stickleback (_Gasterosteus aculeatus_): half its sightings 16 to 246 ft. [Taxon](https://www.inaturalist.org/taxa/48403), [photo](https://www.inaturalist.org/photos/381666931) (CC BY, William C. McKnight).
- Sea otter (_Enhydra lutris_): half its sightings 0 to 3 ft. [Taxon](https://www.inaturalist.org/taxa/41860), [photo](https://www.inaturalist.org/photos/311432614) (CC BY-SA, Marshal Hedin).

#### More 221: Rosemead (California)

- Answer 318 ft (published in feet): [source](https://en.wikipedia.org/wiki/Rosemead%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q910851). Tiles at the spot 285 ft. The six's own records there: 236 to 322 ft (28 records).
- Spot 34.07056, -118.08222; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.07056&lng=-118.08222&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gabriel Peak, 6,164 ft: [source](https://www.wikidata.org/wiki/Q7414208). Land 14 miles either side, north to south.
- Lesser goldfinch (_Spinus psaltria_): half its sightings 295 to 4,524 ft. [Taxon](https://www.inaturalist.org/taxa/145308), [photo](https://www.inaturalist.org/photos/21340688) (CC BY, Laura Clark).
- Western tiger swallowtail (_Papilio rutulus_): half its sightings 174 to 2,717 ft. [Taxon](https://www.inaturalist.org/taxa/47226), [photo](https://www.inaturalist.org/photos/1578062) (CC BY, John Hibbard).
- Eurasian collared-dove (_Streptopelia decaocto_): half its sightings 75 to 1,293 ft. [Taxon](https://www.inaturalist.org/taxa/2969), [photo](https://www.inaturalist.org/photos/1562759) (CC BY, Laura Clark).
- Yellow-rumped warbler (_Setophaga coronata_): half its sightings 105 to 1,224 ft. [Taxon](https://www.inaturalist.org/taxa/145245), [photo](https://www.inaturalist.org/photos/442752262) (CC BY, Dan Vickers).
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571).
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz).

#### More 264: Telluride (Colorado)

- Answer 8,754 ft (published in feet): [source](https://en.wikipedia.org/wiki/Telluride%2C_Colorado); [Wikidata item](https://www.wikidata.org/wiki/Q1641728). Tiles at the spot 8,780 ft. The six's own records there: 8,750 to 9,160 ft (28 records).
- Spot 37.93915, -107.81632; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.93915&lng=-107.81632&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Sneffels, 14,150 ft: [source](https://www.wikidata.org/wiki/Q495794). Land 6 miles either side, south to north.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger).
- American dipper (_Cinclus mexicanus_): half its sightings 646 to 6,184 ft. [Taxon](https://www.inaturalist.org/taxa/7643), [photo](https://www.inaturalist.org/photos/247681814) (CC BY, Jared Shorma).
- Hoary comma (_Polygonia gracilis_): half its sightings 3,271 to 7,434 ft. [Taxon](https://www.inaturalist.org/taxa/50391), [photo](https://www.inaturalist.org/photos/3069662) (CC BY, Laura Gaudette).
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers).
- Adejeania vexatrix (_Adejeania vexatrix_): half its sightings 7,080 to 8,799 ft. [Taxon](https://www.inaturalist.org/taxa/127147), [photo](https://www.inaturalist.org/photos/95484156) (CC BY, John Krampl).
- Fremont's squirrel (_Tamiasciurus fremonti_): half its sightings 8,005 to 9,619 ft. [Taxon](https://www.inaturalist.org/taxa/900236), [photo](https://www.inaturalist.org/photos/100716384) (CC BY, Bob Walker).

#### More 269: Falcon (Colorado)

- Answer 6,831 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5431714); [Wikidata item](https://www.wikidata.org/wiki/Q5431714). Tiles at the spot 6,834 ft. The six's own records there: 6,893 to 6,903 ft (107 records).
- Spot 38.93305, -104.60858; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.93305&lng=-104.60858&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Pikes Peak, 14,110 ft: [source](https://www.wikidata.org/wiki/Q665321). Land 28 miles either side, west to east.
- Sinuate lady beetle (_Hippodamia sinuata_): half its sightings 299 to 5,814 ft. [Taxon](https://www.inaturalist.org/taxa/209827), [photo](https://www.inaturalist.org/photos/625913256) (CC BY, antimatterbee).
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini).
- Two-spotted melyrid (_Collops bipunctatus_): half its sightings 4,987 to 6,932 ft. [Taxon](https://www.inaturalist.org/taxa/174272), [photo](https://www.inaturalist.org/photos/402706651) (CC BY, F. LaBry).
- Western harvester ant (_Pogonomyrmex occidentalis_): half its sightings 4,820 to 6,447 ft. [Taxon](https://www.inaturalist.org/taxa/69514), [photo](https://www.inaturalist.org/photos/760578566) (CC0, Johannes).
- Graphocephala lugubris (_Graphocephala lugubris_): half its sightings 4,980 to 6,152 ft. [Taxon](https://www.inaturalist.org/taxa/1046919), [photo](https://www.inaturalist.org/photos/407910211) (CC BY, F. LaBry).
- Canada thistle bud weevil (_Larinus carlinae_): half its sightings 387 to 1,158 ft. [Taxon](https://www.inaturalist.org/taxa/768460), [photo](https://www.inaturalist.org/photos/11057996) (CC0, Andy Wilson).

#### More 273: Morro Bay (California)

- Answer 62 ft (published in feet): [source](https://www.wikidata.org/wiki/Q605491); [Wikidata item](https://www.wikidata.org/wiki/Q605491). Tiles at the spot 26 ft. The six's own records there: 0 to 30 ft (263 records).
- Spot 35.37917, -120.85333; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=35.37917&lng=-120.85333&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Hollister Peak, 1,411 ft: [source](https://www.wikidata.org/wiki/Q8520144). Land 6 miles either side, northwest to southeast.
- White-crowned sparrow (_Zonotrichia leucophrys_): half its sightings 95 to 1,752 ft. [Taxon](https://www.inaturalist.org/taxa/9176), [photo](https://www.inaturalist.org/photos/27928) (CC BY, Mike Baird).
- Great blue heron (_Ardea herodias_): half its sightings 23 to 722 ft. [Taxon](https://www.inaturalist.org/taxa/4956), [photo](https://www.inaturalist.org/photos/452211592) (CC BY-SA, Basar).
- Long-billed curlew (_Numenius americanus_): half its sightings 3 to 276 ft. [Taxon](https://www.inaturalist.org/taxa/3906), [photo](https://www.inaturalist.org/photos/670186) (CC BY, Justin).
- Western gull (_Larus occidentalis_): half its sightings 0 to 30 ft. [Taxon](https://www.inaturalist.org/taxa/4345), [photo](https://www.inaturalist.org/photos/596948) (CC BY, Justin).
- California sea lion (_Zalophus californianus_): half its sightings 0 to 23 ft. [Taxon](https://www.inaturalist.org/taxa/41740), [photo](https://www.inaturalist.org/photos/43478485) (CC BY, Henrik Kibak).
- Branched dendronotid (_Dendronotus venustus_): half its sightings 0 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/129995), [photo](https://www.inaturalist.org/photos/169696461) (CC BY, Cricket Raspet).

#### More 275: Brea (California)

- Answer 361 ft (published in feet): [source](https://en.wikipedia.org/wiki/Brea%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q302612). Tiles at the spot 381 ft. The six's own records there: 285 to 364 ft (24 records).
- Spot 33.92333, -117.88889; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.92333&lng=-117.88889&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Lowe, 5,606 ft: [source](https://www.wikidata.org/wiki/Q6921904). Land 29 miles either side, northwest to southeast.
- Figeater beetle (_Cotinis mutabilis_): half its sightings 167 to 3,780 ft. [Taxon](https://www.inaturalist.org/taxa/57665), [photo](https://www.inaturalist.org/photos/53222673) (CC BY, Bill Levine).
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard).
- Cooper's hawk (_Astur cooperii_): half its sightings 118 to 853 ft. [Taxon](https://www.inaturalist.org/taxa/1579017), [photo](https://www.inaturalist.org/photos/1340197) (CC BY, Bill Keim).
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark).
- Scaly-breasted munia (_Lonchura punctulata_): half its sightings 30 to 620 ft. [Taxon](https://www.inaturalist.org/taxa/13893), [photo](https://www.inaturalist.org/photos/47360243) (CC BY, Attila Oláh).
- Snowy egret (_Egretta thula_): half its sightings 10 to 138 ft. [Taxon](https://www.inaturalist.org/taxa/4940), [photo](https://www.inaturalist.org/photos/1345839) (CC BY, Jon Sullivan).

#### More 292: Burbank (California)

- Answer 607 ft (published in feet): [source](https://www.wikidata.org/wiki/Q39561); [Wikidata item](https://www.wikidata.org/wiki/Q39561). Tiles at the spot 587 ft. The six's own records there: 545 to 617 ft (49 records).
- Spot 34.18028, -118.32833; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.18028&lng=-118.32833&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Strawberry Peak, 6,167 ft: [source](https://www.wikidata.org/wiki/Q7622468). Land 16 miles either side, southwest to northeast.
- Bushtit (_Psaltriparus minimus_): half its sightings 95 to 4,980 ft. [Taxon](https://www.inaturalist.org/taxa/7266), [photo](https://www.inaturalist.org/photos/23527028) (CC0, Anne Parsons).
- Valley carpenter bee (_Xylocopa sonorina_): half its sightings 92 to 1,293 ft. [Taxon](https://www.inaturalist.org/taxa/244216), [photo](https://www.inaturalist.org/photos/127317969) (CC BY, Dustin VanOverbeke).
- Southern alligator lizard (_Elgaria multicarinata_): half its sightings 171 to 1,096 ft. [Taxon](https://www.inaturalist.org/taxa/32055), [photo](https://www.inaturalist.org/photos/6926027) (CC BY, Alex Abair).
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson).
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark).
- Varied carpet beetle (_Anthrenus verbasci_): half its sightings 128 to 722 ft. [Taxon](https://www.inaturalist.org/taxa/120113), [photo](https://www.inaturalist.org/photos/73204697) (CC BY, Ryan Hearty).

#### More 304: Yucaipa (California)

- Answer 2,618 ft (published in feet): [source](https://en.wikipedia.org/wiki/Yucaipa%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q598567). Tiles at the spot 2,549 ft. The six's own records there: 2,444 to 2,608 ft (15 records).
- Spot 34.03028, -117.04861; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.03028&lng=-117.04861&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gorgonio Mountain, 11,503 ft: [source](https://www.wikidata.org/wiki/Q3364408). Land 16 miles either side, west to east.
- Marine blue (_Leptotes marina_): half its sightings 679 to 4,403 ft. [Taxon](https://www.inaturalist.org/taxa/59152), [photo](https://www.inaturalist.org/photos/47344010) (CC BY, Ryan Hearty).
- Arizona mantis (_Stagmomantis limbata_): half its sightings 292 to 2,959 ft. [Taxon](https://www.inaturalist.org/taxa/121308), [photo](https://www.inaturalist.org/photos/11906241) (CC BY, Katja Schulz).
- White-crowned sparrow (_Zonotrichia leucophrys_): half its sightings 95 to 1,752 ft. [Taxon](https://www.inaturalist.org/taxa/9176), [photo](https://www.inaturalist.org/photos/27928) (CC BY, Mike Baird).
- Tropical house cricket (_Gryllodes sigillatus_): half its sightings 112 to 1,736 ft. [Taxon](https://www.inaturalist.org/taxa/154340), [photo](https://www.inaturalist.org/photos/49883951) (CC BY, Bill Levine).
- Acmon blue (_Icaricia acmon_): half its sightings 207 to 1,749 ft. [Taxon](https://www.inaturalist.org/taxa/520456), [photo](https://www.inaturalist.org/photos/499276) (CC BY, John Hibbard).
- Painted lady (_Vanessa cardui_): half its sightings 171 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/48548), [photo](https://www.inaturalist.org/photos/225355906) (CC BY, L.J. Lamera).

#### More 317: Mono City (California)

- Answer 6,762 ft (published in feet): [source](https://en.wikipedia.org/wiki/Mono_City%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q1650208). Tiles at the spot 6,772 ft. The six's own records there: 6,788 to 6,969 ft (14 records).
- Spot 38.04083, -119.14472; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.04083&lng=-119.14472&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Dana, 13,061 ft: [source](https://www.wikidata.org/wiki/Q1862168). Land 13 miles either side, southwest to northeast.
- Western wood-pewee (_Contopus sordidulus_): half its sightings 515 to 5,240 ft. [Taxon](https://www.inaturalist.org/taxa/16079), [photo](https://www.inaturalist.org/photos/466488938) (CC BY, Dan Vickers).
- Sage thrasher (_Oreoscoptes montanus_): half its sightings 1,391 to 5,597 ft. [Taxon](https://www.inaturalist.org/taxa/15045), [photo](https://www.inaturalist.org/photos/400393515) (CC BY, Grete Pasch).
- Sagebrush sparrow (_Artemisiospiza nevadensis_): half its sightings 2,395 to 5,591 ft. [Taxon](https://www.inaturalist.org/taxa/338752), [photo](https://www.inaturalist.org/photos/430251345) (CC BY, JD Flores).
- Western eyed sphinx (_Smerinthus ophthalmica_): half its sightings 144 to 2,927 ft. [Taxon](https://www.inaturalist.org/taxa/486567), [photo](https://www.inaturalist.org/photos/128972873) (CC BY, Kristin M. Tolle).
- Behr's hairstreak (_Satyrium behrii_): half its sightings 4,708 to 7,470 ft. [Taxon](https://www.inaturalist.org/taxa/209725), [photo](https://www.inaturalist.org/photos/139669460) (CC0, Robbie Hannawacker).
- Furcula cinereoides (_Furcula cinereoides_): half its sightings 702 to 3,077 ft. [Taxon](https://www.inaturalist.org/taxa/872410), [photo](https://www.inaturalist.org/photos/634002194) (CC BY, harrier).

#### More 326: Tahoma (California)

- Answer 6,270 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5844600); [Wikidata item](https://www.wikidata.org/wiki/Q5844600). Tiles at the spot 6,276 ft. The six's own records there: 6,237 to 6,368 ft (44 records).
- Spot 39.0675, -120.128; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.0675&lng=-120.128&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Dicks Peak, 9,974 ft: [source](https://en.wikipedia.org/wiki/Dicks_Peak). Land 14 miles either side, south to north.
- Steller's jay (_Cyanocitta stelleri_): half its sightings 292 to 6,247 ft. [Taxon](https://www.inaturalist.org/taxa/8234), [photo](https://www.inaturalist.org/photos/42731844) (CC0, no rights reserved, uploaded by Zoltán Stekkelpak).
- Western tanager (_Piranga ludoviciana_): half its sightings 584 to 5,272 ft. [Taxon](https://www.inaturalist.org/taxa/9919), [photo](https://www.inaturalist.org/photos/128911726) (CC0, Julie Mount).
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson).
- Douglas's squirrel (_Tamiasciurus douglasii_): half its sightings 213 to 3,862 ft. [Taxon](https://www.inaturalist.org/taxa/46259), [photo](https://www.inaturalist.org/photos/7034923) (CC0, Guerric Haché).
- Pale swallowtail (_Papilio eurymedon_): half its sightings 531 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/55521), [photo](https://www.inaturalist.org/photos/75641227) (CC BY, Juli Mallett).
- White-headed woodpecker (_Leuconotopicus albolarvatus_): half its sightings 4,774 to 6,919 ft. [Taxon](https://www.inaturalist.org/taxa/1651488), [photo](https://www.inaturalist.org/photos/538785246) (CC BY, Dan Vickers).

#### More 328: Wilsonia (Kings Canyon National Park, California)

- Answer 6,617 ft (published in feet): [source](https://www.wikidata.org/wiki/Q6167928); [Wikidata item](https://www.wikidata.org/wiki/Q6167928). Tiles at the spot 6,617 ft. The six's own records there: 6,358 to 6,719 ft (44 records).
- Spot 36.7346, -118.956; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.7346&lng=-118.956&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Harrington, 11,009 ft: [source](<https://en.wikipedia.org/wiki/Mount_Harrington_(California)>). Land 18 miles either side, southwest to northeast.
- Western black carpenter ant (_Camponotus modoc_): half its sightings 381 to 6,480 ft. [Taxon](https://www.inaturalist.org/taxa/68954), [photo](https://www.inaturalist.org/photos/269975768) (CC BY, Hannah Hickli).
- Wandering tiger moth (_Spilosoma vagans_): half its sightings 486 to 5,358 ft. [Taxon](https://www.inaturalist.org/taxa/209783), [photo](https://www.inaturalist.org/photos/299433118) (CC BY, Laura Gaudette).
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Pale swallowtail (_Papilio eurymedon_): half its sightings 531 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/55521), [photo](https://www.inaturalist.org/photos/75641227) (CC BY, Juli Mallett).
- White-headed woodpecker (_Leuconotopicus albolarvatus_): half its sightings 4,774 to 6,919 ft. [Taxon](https://www.inaturalist.org/taxa/1651488), [photo](https://www.inaturalist.org/photos/538785246) (CC BY, Dan Vickers).
- Common sagebrush lizard (_Sceloporus graciosus_): half its sightings 4,810 to 6,726 ft. [Taxon](https://www.inaturalist.org/taxa/55960), [photo](https://www.inaturalist.org/photos/10042) (CC BY, Franco Folini).

#### More 332: Carson Pass (Eldorado National Forest, California)

- Answer 8,650 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q2437583); [Wikidata item](https://www.wikidata.org/wiki/Q2437583). Tiles at the spot 8,596 ft. The six's own records there: 8,248 to 8,983 ft (71 records).
- Spot 38.6939, -119.988; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.6939&lng=-119.988&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Freel Peak, 10,886 ft: [source](https://www.wikidata.org/wiki/Q8526079). Land 15 miles either side, southwest to northeast.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon).
- Hoary comma (_Polygonia gracilis_): half its sightings 3,271 to 7,434 ft. [Taxon](https://www.inaturalist.org/taxa/50391), [photo](https://www.inaturalist.org/photos/3069662) (CC BY, Laura Gaudette).
- Belding's ground squirrel (_Urocitellus beldingi_): half its sightings 3,963 to 8,048 ft. [Taxon](https://www.inaturalist.org/taxa/179995), [photo](https://www.inaturalist.org/photos/51366111) (CC BY, Dan Johnson).
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson).
- Clark's nutcracker (_Nucifraga columbiana_): half its sightings 5,052 to 8,586 ft. [Taxon](https://www.inaturalist.org/taxa/8520), [photo](https://www.inaturalist.org/photos/1629081) (CC BY-SA, Mike's Birds).
- Mountain lady beetle (_Coccinella monticola_): half its sightings 4,833 to 7,382 ft. [Taxon](https://www.inaturalist.org/taxa/217266), [photo](https://www.inaturalist.org/photos/420089559) (CC0, Robbie Hannawacker).

#### More 347: Dochula Pass (Bhutan)

- Answer 10,170 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q24934773); [Wikidata item](https://www.wikidata.org/wiki/Q24934773). Tiles at the spot 10,230 ft. The six's own records there: 8,783 to 10,233 ft (27 records).
- Spot 27.49, 89.75028; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=27.49&lng=89.75028&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Tserim Kang, 21,430 ft: [source](https://www.wikidata.org/wiki/Q20850797). Land 41 miles either side, northwest to southeast.
- Rufous-bellied woodpecker (_Dendrocopos hyperythrus_): half its sightings 279 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/72799), [photo](https://www.inaturalist.org/photos/265270874) (CC BY, Jagdish Singh Negi).
- Nepal sacred langur (_Semnopithecus schistaceus_): half its sightings 1,788 to 8,061 ft. [Taxon](https://www.inaturalist.org/taxa/1070741), [photo](https://www.inaturalist.org/photos/251657770) (CC BY, Jagdish Singh Negi).
- Green-tailed sunbird (_Aethopyga nipalensis_): half its sightings 5,341 to 8,944 ft. [Taxon](https://www.inaturalist.org/taxa/13417), [photo](https://www.inaturalist.org/photos/623567014) (CC BY, Dan Vickers).
- Black-faced laughingthrush (_Trochalopteron affine_): half its sightings 8,412 to 11,926 ft. [Taxon](https://www.inaturalist.org/taxa/339866), [photo](https://www.inaturalist.org/photos/555204) (CC BY, Allan Drewitt).
- Yellow-billed blue-magpie (_Urocissa flavirostris_): half its sightings 5,574 to 8,858 ft. [Taxon](https://www.inaturalist.org/taxa/8416), [photo](https://www.inaturalist.org/photos/494000067) (CC0, Paul).
- Painted lady (_Vanessa cardui_): half its sightings 171 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/48548), [photo](https://www.inaturalist.org/photos/225355906) (CC BY, L.J. Lamera).

#### More 350: Boreas Pass (Colorado)

- Answer 11,481 ft (published in feet): [source](https://www.wikidata.org/wiki/Q4944792); [Wikidata item](https://www.wikidata.org/wiki/Q4944792). Tiles at the spot 11,486 ft. The six's own records there: 11,460 to 12,188 ft (18 records).
- Spot 39.4103, -105.968; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.4103&lng=-105.968&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Quandary Peak, 14,271 ft: [source](https://en.wikipedia.org/wiki/Quandary_Peak). Land 9 miles either side, west to east.
- American pika (_Ochotona princeps_): half its sightings 5,925 to 11,089 ft. [Taxon](https://www.inaturalist.org/taxa/43188), [photo](https://www.inaturalist.org/photos/576126020) (CC BY, Jared Shorma).
- Rocky Mountain parnassian (_Parnassius smintheus_): half its sightings 6,552 to 9,993 ft. [Taxon](https://www.inaturalist.org/taxa/68279), [photo](https://www.inaturalist.org/photos/85083622) (CC BY, Bob Walker).
- Mormon fritillary (_Argynnis mormonia_): half its sightings 5,489 to 8,553 ft. [Taxon](https://www.inaturalist.org/taxa/1456635), [photo](https://www.inaturalist.org/photos/413038082) (CC0, no rights reserved, uploaded by Sue Elwell).
- Colorado alpine (_Erebia callias_): half its sightings 9,091 to 11,932 ft. [Taxon](https://www.inaturalist.org/taxa/142956), [photo](https://www.inaturalist.org/photos/56938000) (CC BY-SA, Robert Webster).
- Common golden-mantled ground squirrel (_Callospermophilus lateralis_): half its sightings 6,493 to 9,114 ft. [Taxon](https://www.inaturalist.org/taxa/180010), [photo](https://www.inaturalist.org/photos/4859897) (CC BY-SA, Judy Gallagher).
- Mead's sulphur (_Colias meadii_): half its sightings 10,778 to 12,142 ft. [Taxon](https://www.inaturalist.org/taxa/142775), [photo](https://www.inaturalist.org/photos/56936759) (CC BY-SA, Robert Webster).

#### More 353: Laguna de Colta (Chimborazo Province, Ecuador)

- Answer 10,830 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q97184355); [Wikidata item](https://www.wikidata.org/wiki/Q97184355). Tiles at the spot 10,833 ft. The six's own records there: 10,833 to 10,873 ft (50 records).
- Spot -1.7383, -78.7555; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-1.7383&lng=-78.7555&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Chimborazo, 20,550 ft: [source](https://www.wikidata.org/wiki/Q14081). Land 22 miles either side, north to south.
- Rufous-collared sparrow (_Zonotrichia capensis_): half its sightings 443 to 7,789 ft. [Taxon](https://www.inaturalist.org/taxa/9183), [photo](https://www.inaturalist.org/photos/112061150) (CC BY, Esteban Poveda).
- Andean gull (_Chroicocephalus serranus_): half its sightings 8,054 to 12,792 ft. [Taxon](https://www.inaturalist.org/taxa/144503), [photo](https://www.inaturalist.org/photos/112656505) (CC BY, David F. Belmonte).
- Andean duck (_Oxyura ferruginea_): half its sightings 8,363 to 12,546 ft. [Taxon](https://www.inaturalist.org/taxa/827374), [photo](https://www.inaturalist.org/photos/465783996) (CC BY, Dan Vickers).
- Andean teal (_Anas andium_): half its sightings 9,780 to 12,628 ft. [Taxon](https://www.inaturalist.org/taxa/72501), [photo](https://www.inaturalist.org/photos/557179980) (CC BY, Esteban Poveda).
- Gray-backed bumble bee (_Bombus funebris_): half its sightings 10,640 to 12,582 ft. [Taxon](https://www.inaturalist.org/taxa/570750), [photo](https://www.inaturalist.org/photos/165198398) (CC BY, Esteban Poveda).
- Rhionaeschna marchali (_Rhionaeschna marchali_): half its sightings 8,363 to 10,131 ft. [Taxon](https://www.inaturalist.org/taxa/204127), [photo](https://www.inaturalist.org/photos/237116406) (CC BY, Christoph Moning).

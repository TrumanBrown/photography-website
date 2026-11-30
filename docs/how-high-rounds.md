# How high: the rounds (data report)

Built 2026-11-29 by `scripts/build-how-high.mjs` from the spots in
`scripts/how-high-spots.json`, which `scripts/how-high-spots.mjs` found.

## Counts

- Daily rotation: 120 spots from 2026-11-28, so 120 days before a repeat, 11 of them above 10,000 ft. The first 15 are the launch set, unchanged but for photos and high point labels.
- More spots: 403, 33 of them above 10,000 ft, never used by the daily rotation, so 40 days of ten before a keen player meets a repeat. It shows on the page since it holds 400 (`moreReady`).
- 523 spots in 40 countries. 59 daily and 284 More spots in the US. 1256 species, each with one band and one photo everywhere it's used.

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
| 0 to 99 ft          | 78    |
| 100 to 1,999 ft     | 112   |
| 2,000 to 4,999 ft   | 70    |
| 5,000 to 7,999 ft   | 82    |
| 8,000 to 10,999 ft  | 41    |
| 11,000 to 13,999 ft | 18    |
| 14,000 ft and up    | 2     |

## Sources

- Spots: Wikidata (CC0) places with a published height (P2044) and an English Wikipedia article: towns and villages, lakes and reservoirs, mountain passes, summits, gardens, observatories, hot springs, huts and ruins.
- Heights: AWS Terrain Tiles (terrarium, zoom 14 at the spot, zoom 13 for the land, zoom 10 for species records).
- Animals: iNaturalist research-grade records. The launch set and the first six More spots came through its API, the rest from iNaturalist's own open-data release (the 2026-11-27 copy in DuckDB): one scan for every record within 2 km of each queued spot, and a random 200 of each species' records worldwide for its band. Names and lead photos still came from the API, thirty taxa a request.
- Regions: Wikidata's current claims, checked against Natural Earth's states and provinces (1:10m) at the pin.
- Photos: iNaturalist's open-data bucket, CC0, CC BY or CC BY-SA.
- Feet figures: Wikidata claims in feet, US Wikipedia infoboxes that agree with Wikidata within 5 m, and three by hand: Mount Rainier 14,410 ft (National Park Service), Pikes Peak 14,115 ft (Forest Service), Telescope Peak 11,049 ft (National Park Service).

## What the automatic checks turned down

The finder started from 128,400 Wikidata places, kept 25,117 in busy iNaturalist cells whose tiles roughly agreed with their published height, and looked for a high point round 4,973 of them. The builder then turned down 933 spots:

- fewer than four of the six bands point near the answer: 336
- fewer than six animals with two records in the busiest month: 334
- published height more than 50 m from the tiles: 212
- the six's own records sit well above or below the spot: 40
- no records within 2 km in the local copy: 6
- the high point's published height and the tiles disagree by more than 120 m: 5

Every check runs on every build, for every round but the launch set: the published height within 50 m of the tiles, a published 0 refused where the tiles say more than 15 m, the high point within 120 m of the tiles, at least six animals, at least four of the six bands within half their width (and 350 m) of the answer, the spot within 120 m of the middle 80% of the six's own records round it, no species whose shown name carries a word of the spot's name or region, no two spots within 5 km, the two sets sharing no spot, the region's country where the pin is (within 3 km on a border) and its state not one Natural Earth puts only in another country, and the high point label on the highest land the line draws (within 100 ft, or the nearest named summit within 2 km of the top, or no label). The tests check the built sets again.

## Photos

1432 photos looked at by eye and passed, and 886 turned down in all (with why) in `src/lib/hobbies/how-high-photos.json`. Each photo was seen on a numbered contact sheet and its four corners, where a name or a web address sits: the first 1,324 passed thirty to a sheet, with the corners at the medium copy's own size and Tesseract OCR on the top and bottom fifths as a pointer, and the rest twelve to a sheet near full size, with the corners at the large copy's own size. Where a species' first photo failed, its next few candidates went on one sheet and the best was picked by eye.

## Known weak spots

- More spots holds 403 spots, 33 of them above 10,000 ft (8.2%), just over the 8% the test wants, so the builder writes `moreReady` and the page shows More spots. 400 needed 33 high rounds. 110 more rounds are built and wait: Gem Lakes (10,940 ft) on a Mormon cricket photo, 90 on a replacement for a photo turned down, and 20 on photos nobody has looked at. Any new low round needs about one more high round per twelve, so the pool can't grow without more high spots. On 2026-11-29 the builder built 154 more places above 10,000 ft and 18 passed every check. Wikidata's busy summits, range tops, huts and thin passes, towns and lakes almost all failed the bands check or had too few animals (6 of 114 passed, and looking 40 animals deep instead of 24 rescued none of 56 summits turned down for their bands). Famous high places looked up by name did better, 12 of 40 built: Chinchero, Málaga Pass, Humantay Lake, Yanque, Amantaní, Laguna de Colta, Laguna de Limpiopungu, Chasm Lake, Lawn Lake, Gem Lakes, Boreas Pass and the Gaylor Lakes. Most of the rest had too few research-grade animals within 2 km in their busiest month.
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

## Audit sample

Forty rounds drawn at random (seed 20261129) from the 229 More spots added since 40c4f7a, each with its sources.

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

#### More 18: Zürichberg (Canton of Zurich, Switzerland)

- Answer 2,220 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q248667); [Wikidata item](https://www.wikidata.org/wiki/Q248667). Tiles at the spot 2,231 ft. The six's own records there: 1,421 to 2,060 ft (29 records).
- Spot 47.3856, 8.56694; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.3856&lng=8.56694&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Üetliberg, 2,850 ft: [source](https://www.wikidata.org/wiki/Q16524). Land 5 miles either side, southwest to northeast.
- Common wall lizard (_Podarcis muralis_): half its sightings 344 to 2,051 ft. [Taxon](https://www.inaturalist.org/taxa/55990), [photo](https://www.inaturalist.org/photos/56099858) (CC0, Damiano Oldoni), 6 records here that month.
- Fire salamander (_Salamandra salamandra_): half its sightings 817 to 2,372 ft. [Taxon](https://www.inaturalist.org/taxa/27726), [photo](https://www.inaturalist.org/photos/159805189) (CC BY, Frank Vassen), 3 records here that month.
- Heart and dart (_Agrotis exclamationis_): half its sightings 197 to 1,371 ft. [Taxon](https://www.inaturalist.org/taxa/132887), [photo](https://www.inaturalist.org/photos/313957994) (CC BY, SteveM4560), 4 records here that month.
- Common merganser (_Mergus merganser_): half its sightings 75 to 1,148 ft. [Taxon](https://www.inaturalist.org/taxa/7004), [photo](https://www.inaturalist.org/photos/27502116) (CC BY, Jerry Lanfear), 2 records here that month.
- Large red damselfly (_Pyrrhosoma nymphula_): half its sightings 141 to 1,070 ft. [Taxon](https://www.inaturalist.org/taxa/61152), [photo](https://www.inaturalist.org/photos/29133636) (CC BY, Barry Walter), 3 records here that month.
- Roman snail (_Helix pomatia_): half its sightings 312 to 1,109 ft. [Taxon](https://www.inaturalist.org/taxa/61523), [photo](https://www.inaturalist.org/photos/2536439) (CC BY-SA, Björn S...), 11 records here that month.

#### More 28: Villeurbanne (Auvergne-Rhône-Alpes, France)

- Answer 590 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q582); [Wikidata item](https://www.wikidata.org/wiki/Q582). Tiles at the spot 581 ft. The six's own records there: 564 to 597 ft (119 records).
- Spot 45.76611, 4.87944; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=45.76611&lng=4.87944&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mont Verdun, 2,050 ft: [source](https://www.wikidata.org/wiki/Q11041). Land 9 miles either side, northwest to southeast.
- Turkish snail (_Helix lucorum_): half its sightings 233 to 2,005 ft. [Taxon](https://www.inaturalist.org/taxa/336841), [photo](https://www.inaturalist.org/photos/167278546) (CC BY, Юрий Данилевский (Yuriy Danilevsky)), 51 records here that month.
- Mediterranean spiny false wolf spider (_Zoropsis spinimana_): half its sightings 174 to 935 ft. [Taxon](https://www.inaturalist.org/taxa/127112), [photo](https://www.inaturalist.org/photos/97474588) (CC BY, Patrick Hacker), 6 records here that month.
- Yellow-legged hornet (_Vespa velutina_): half its sightings 89 to 791 ft. [Taxon](https://www.inaturalist.org/taxa/119019), [photo](https://www.inaturalist.org/photos/156221513) (CC0, Quentin Groom), 8 records here that month.
- Brown marmorated stink bug (_Halyomorpha halys_): half its sightings 256 to 909 ft. [Taxon](https://www.inaturalist.org/taxa/81923), [photo](https://www.inaturalist.org/photos/325725647) (CC BY, Kimberly), 9 records here that month.
- Leopard slug (_Limax maximus_): half its sightings 174 to 778 ft. [Taxon](https://www.inaturalist.org/taxa/62470), [photo](https://www.inaturalist.org/photos/4541250) (CC BY, Conrad Altmann), 16 records here that month.
- Brown-lipped snail (_Cepaea nemoralis_): half its sightings 89 to 597 ft. [Taxon](https://www.inaturalist.org/taxa/48586), [photo](https://www.inaturalist.org/photos/4230183) (CC BY, Kyle Copas), 29 records here that month.

#### More 45: Göttingen (Lower Saxony, Germany)

- Answer 490 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3033); [Wikidata item](https://www.wikidata.org/wiki/Q3033). Tiles at the spot 512 ft. The six's own records there: 495 to 574 ft (150 records).
- Spot 51.53389, 9.93556; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=51.53389&lng=9.93556&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Hoher Hagen, 1,620 ft: [source](https://www.wikidata.org/wiki/Q1623902). Land 10 miles either side, southwest to northeast.
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa), 30 records here that month.
- Marmalade hover fly (_Episyrphus balteatus_): half its sightings 72 to 676 ft. [Taxon](https://www.inaturalist.org/taxa/52482), [photo](https://www.inaturalist.org/photos/43827195) (CC0, Iain Robson), 21 records here that month.
- European firebug (_Pyrrhocoris apterus_): half its sightings 223 to 794 ft. [Taxon](https://www.inaturalist.org/taxa/55610), [photo](https://www.inaturalist.org/photos/34352106) (CC BY-SA, Kudaibergen Amirekul), 20 records here that month.
- European nursery web spider (_Pisaura mirabilis_): half its sightings 102 to 630 ft. [Taxon](https://www.inaturalist.org/taxa/55787), [photo](https://www.inaturalist.org/photos/29798568) (CC BY, Barry Walter), 21 records here that month.
- Ashy mining bee (_Andrena cineraria_): half its sightings 105 to 512 ft. [Taxon](https://www.inaturalist.org/taxa/70400), [photo](https://www.inaturalist.org/photos/38169452) (CC BY, Kai Löhr), 28 records here that month.
- Ladder-backed hover fly (_Melanostoma scalare_): half its sightings 95 to 479 ft. [Taxon](https://www.inaturalist.org/taxa/70405), [photo](https://www.inaturalist.org/photos/151588200) (CC0, Quentin Groom), 30 records here that month.

#### More 47: Leipzig (Saxony, Germany)

- Answer 360 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q2079); [Wikidata item](https://www.wikidata.org/wiki/Q2079). Tiles at the spot 390 ft. The six's own records there: 358 to 400 ft (329 records).
- Spot 51.34063, 12.37473; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=51.34063&lng=12.37473&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Löbenberg, 790 ft: [source](https://www.wikidata.org/wiki/Q1879600). Land 22 miles either side, west to east.
- Fairy-ring longhorn beetle (_Pseudovadonia livida_): half its sightings 174 to 1,302 ft. [Taxon](https://www.inaturalist.org/taxa/324354), [photo](https://www.inaturalist.org/photos/78943219) (CC BY, Liam Maguire), 51 records here that month.
- Mediterranean spotted chafer (_Oxythyrea funesta_): half its sightings 312 to 1,079 ft. [Taxon](https://www.inaturalist.org/taxa/68328), [photo](https://www.inaturalist.org/photos/67908268) (CC BY, anasacuta), 41 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 119 records here that month.
- Seven-spotted lady beetle (_Coccinella septempunctata_): half its sightings 98 to 745 ft. [Taxon](https://www.inaturalist.org/taxa/51702), [photo](https://www.inaturalist.org/photos/5873768) (CC BY, Katja Schulz), 41 records here that month.
- Common swift (_Apus apus_): half its sightings 171 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/6638), [photo](https://www.inaturalist.org/photos/217339640) (CC BY, euqirneto), 28 records here that month.
- Carrion crow (_Corvus corone_): half its sightings 52 to 607 ft. [Taxon](https://www.inaturalist.org/taxa/204496), [photo](https://www.inaturalist.org/photos/30484503) (CC0, Damiano Oldoni), 49 records here that month.

#### More 49: Gilbert (Arizona)

- Answer 1,237 ft (published in feet): [source](https://en.wikipedia.org/wiki/Gilbert%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q51684). Tiles at the spot 1,237 ft. The six's own records there: 1,227 to 1,247 ft (18 records).
- Spot 33.35, -111.78917; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.35&lng=-111.78917&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount McDowell, 2,832 ft: [source](https://www.wikidata.org/wiki/Q6922100). Land 17 miles either side, southwest to northeast.
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark), 3 records here that month.
- Ornate tree lizard (_Urosaurus ornatus_): half its sightings 1,903 to 5,059 ft. [Taxon](https://www.inaturalist.org/taxa/36107), [photo](https://www.inaturalist.org/photos/54010631) (CC BY, Logan J.L. Bradley), 5 records here that month.
- Great-tailed grackle (_Quiscalus mexicanus_): half its sightings 52 to 2,359 ft. [Taxon](https://www.inaturalist.org/taxa/9607), [photo](https://www.inaturalist.org/photos/216292658) (CC BY, Anthony Batista), 4 records here that month.
- Valley carpenter bee (_Xylocopa sonorina_): half its sightings 92 to 1,293 ft. [Taxon](https://www.inaturalist.org/taxa/244216), [photo](https://www.inaturalist.org/photos/127317969) (CC BY, Dustin VanOverbeke), 2 records here that month.
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark), 2 records here that month.
- Pond slider (_Trachemys scripta_): half its sightings 66 to 656 ft. [Taxon](https://www.inaturalist.org/taxa/39782), [photo](https://www.inaturalist.org/photos/120834277) (CC0, no rights reserved, uploaded by Glenn Berry), 2 records here that month.

#### More 64: Bergisel (Tyrol, Austria)

- Answer 2,450 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q683996); [Wikidata item](https://www.wikidata.org/wiki/Q683996). Tiles at the spot 2,402 ft. The six's own records there: 2,303 to 2,530 ft (30 records).
- Spot 47.24667, 11.39972; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.24667&lng=11.39972&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Habicht, 10,750 ft: [source](https://www.wikidata.org/wiki/Q613740). Land 18 miles either side, south to north.
- Black arches (_Lymantria monacha_): half its sightings 285 to 2,343 ft. [Taxon](https://www.inaturalist.org/taxa/224214), [photo](https://www.inaturalist.org/photos/85836849) (CC BY, jlsnaddon), 2 records here that month.
- Four-spotted footman (_Lithosia quadra_): half its sightings 312 to 2,182 ft. [Taxon](https://www.inaturalist.org/taxa/362182), [photo](https://www.inaturalist.org/photos/453715966) (CC BY, Ben Sale), 4 records here that month.
- Common wall lizard (_Podarcis muralis_): half its sightings 344 to 2,051 ft. [Taxon](https://www.inaturalist.org/taxa/55990), [photo](https://www.inaturalist.org/photos/56099858) (CC0, Damiano Oldoni), 4 records here that month.
- Buff footman (_Eilema depressa_): half its sightings 387 to 2,057 ft. [Taxon](https://www.inaturalist.org/taxa/125266), [photo](https://www.inaturalist.org/photos/50316175) (CC BY, Barry Walter), 16 records here that month.
- Dark bush-cricket (_Pholidoptera griseoaptera_): half its sightings 236 to 1,378 ft. [Taxon](https://www.inaturalist.org/taxa/55359), [photo](https://www.inaturalist.org/photos/24405451) (CC BY, Barry Walter), 2 records here that month.
- Common buzzard (_Buteo buteo_): half its sightings 259 to 1,299 ft. [Taxon](https://www.inaturalist.org/taxa/204472), [photo](https://www.inaturalist.org/photos/11949032) (CC BY, Frank Sengpiel), 2 records here that month.

#### More 80: Sparks (Nevada)

- Answer 4,413 ft (published in feet): [source](https://en.wikipedia.org/wiki/Sparks%2C_Nevada); [Wikidata item](https://www.wikidata.org/wiki/Q211629). Tiles at the spot 4,413 ft. The six's own records there: 4,383 to 4,409 ft (27 records).
- Spot 39.54047, -119.74872; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.54047&lng=-119.74872&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Peavine Peak, 8,269 ft: [source](https://www.wikidata.org/wiki/Q7158489). Land 12 miles either side, west to east.
- Red-femured milkweed borer (_Tetraopes femoratus_): half its sightings 1,398 to 5,043 ft. [Taxon](https://www.inaturalist.org/taxa/209338), [photo](https://www.inaturalist.org/photos/570312781) (CC BY, Catherine C. Galley), 4 records here that month.
- Pallid-winged grasshopper (_Trimerotropis pallidipennis_): half its sightings 738 to 4,094 ft. [Taxon](https://www.inaturalist.org/taxa/51493), [photo](https://www.inaturalist.org/photos/39717203) (CC BY, Bill Levine), 2 records here that month.
- American avocet (_Recurvirostra americana_): half its sightings 10 to 3,287 ft. [Taxon](https://www.inaturalist.org/taxa/4885), [photo](https://www.inaturalist.org/photos/6579801) (CC BY, Laura Clark), 2 records here that month.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 2 records here that month.
- Yellow-headed blackbird (_Xanthocephalus xanthocephalus_): half its sightings 919 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/10470), [photo](https://www.inaturalist.org/photos/127752605) (CC BY, John Krampl), 5 records here that month.
- American coot (_Fulica americana_): half its sightings 43 to 2,503 ft. [Taxon](https://www.inaturalist.org/taxa/473), [photo](https://www.inaturalist.org/photos/690792) (CC BY, Ken-ichi Ueda), 12 records here that month.

#### More 88: Seattle (Washington)

- Answer 130 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q5083); [Wikidata item](https://www.wikidata.org/wiki/Q5083). Tiles at the spot 174 ft. The six's own records there: 10 to 118 ft (191 records).
- Spot 47.605, -122.33; March; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.605&lng=-122.33&radius=2&month=3&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 15 miles either side, northwest to southeast.
- Barrow's goldeneye (_Bucephala islandica_): half its sightings 10 to 3,025 ft. [Taxon](https://www.inaturalist.org/taxa/6994), [photo](https://www.inaturalist.org/photos/203258507) (CC BY, Micah Carrick), 69 records here that month.
- Bald eagle (_Haliaeetus leucocephalus_): half its sightings 39 to 909 ft. [Taxon](https://www.inaturalist.org/taxa/5305), [photo](https://www.inaturalist.org/photos/1493766) (CC BY, Bill Keim), 8 records here that month.
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark), 9 records here that month.
- Great blue heron (_Ardea herodias_): half its sightings 23 to 722 ft. [Taxon](https://www.inaturalist.org/taxa/4956), [photo](https://www.inaturalist.org/photos/452211592) (CC BY-SA, Basar), 11 records here that month.
- European starling (_Sturnus vulgaris_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/14850), [photo](https://www.inaturalist.org/photos/1188108) (CC BY, Jon Sullivan), 48 records here that month.
- Double-crested cormorant (_Nannopterum auritum_): half its sightings 16 to 449 ft. [Taxon](https://www.inaturalist.org/taxa/1454382), [photo](https://www.inaturalist.org/photos/2442330) (CC BY, Katja Schulz), 46 records here that month.

#### More 96: Seat Pleasant (Maryland)

- Answer 108 ft (published in feet): [source](https://en.wikipedia.org/wiki/Seat_Pleasant%2C_Maryland); [Wikidata item](https://www.wikidata.org/wiki/Q753716). Tiles at the spot 115 ft. The six's own records there: 128 to 144 ft (16 records).
- Spot 38.8953, -76.9022; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.8953&lng=-76.9022&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Saint Alban, 380 ft: [source](https://www.wikidata.org/wiki/Q31550862). Land 11 miles either side, west to east.
- Variegated fritillary (_Euptoieta claudia_): half its sightings 367 to 1,283 ft. [Taxon](https://www.inaturalist.org/taxa/68244), [photo](https://www.inaturalist.org/photos/2022334) (CC BY, Laura Clark), 4 records here that month.
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson), 2 records here that month.
- Black swallowtail (_Papilio polyxenes_): half its sightings 243 to 955 ft. [Taxon](https://www.inaturalist.org/taxa/58523), [photo](https://www.inaturalist.org/photos/3865869) (CC BY, Laura Clark), 3 records here that month.
- Huron skipper (_Atalopedes huron_): half its sightings 276 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/1455248), [photo](https://www.inaturalist.org/photos/5180005) (CC BY, Carrie Seltzer), 3 records here that month.
- Eastern tailed-blue (_Everes comyntas_): half its sightings 308 to 906 ft. [Taxon](https://www.inaturalist.org/taxa/58555), [photo](https://www.inaturalist.org/photos/3568342) (CC BY, Laura Clark), 2 records here that month.
- Northern paper wasp (_Polistes fuscatus_): half its sightings 308 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/52757), [photo](https://www.inaturalist.org/photos/1386034) (CC BY, Bill Keim), 2 records here that month.

#### More 108: Edinburgh (Scotland, United Kingdom)

- Answer 150 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q23436); [Wikidata item](https://www.wikidata.org/wiki/Q23436). Tiles at the spot 236 ft. The six's own records there: 92 to 299 ft (266 records).
- Spot 55.95333, -3.18917; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=55.95333&lng=-3.18917&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point South Black Hill, 1,850 ft: [source](https://www.wikidata.org/wiki/Q19309268). Land 11 miles either side, southwest to northeast.
- Small skipper (_Thymelicus sylvestris_): half its sightings 213 to 1,079 ft. [Taxon](https://www.inaturalist.org/taxa/128544), [photo](https://www.inaturalist.org/photos/20473683) (CC BY, Frank Sengpiel), 36 records here that month.
- Eurasian magpie (_Pica pica_): half its sightings 98 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/891696), [photo](https://www.inaturalist.org/photos/28292251) (CC BY, Kai Löhr), 52 records here that month.
- Common wood-pigeon (_Columba palumbus_): half its sightings 79 to 725 ft. [Taxon](https://www.inaturalist.org/taxa/3048), [photo](https://www.inaturalist.org/photos/108521205) (CC BY-SA, hedera.baltica), 41 records here that month.
- Carrion crow (_Corvus corone_): half its sightings 52 to 607 ft. [Taxon](https://www.inaturalist.org/taxa/204496), [photo](https://www.inaturalist.org/photos/30484503) (CC0, Damiano Oldoni), 57 records here that month.
- Eastern gray squirrel (_Sciurus carolinensis_): half its sightings 118 to 663 ft. [Taxon](https://www.inaturalist.org/taxa/46017), [photo](https://www.inaturalist.org/photos/22144449) (CC BY-SA, Diliff), 40 records here that month.
- European herring gull (_Larus argentatus_): half its sightings 10 to 108 ft. [Taxon](https://www.inaturalist.org/taxa/204533), [photo](https://www.inaturalist.org/photos/7853699) (CC0, Dag Endresen), 40 records here that month.

#### More 110: Hardwick (Massachusetts)

- Answer 880 ft (published in feet): [source](https://en.wikipedia.org/wiki/Hardwick%2C_Massachusetts); [Wikidata item](https://www.wikidata.org/wiki/Q3783358). Tiles at the spot 876 ft. The six's own records there: 840 to 928 ft (29 records).
- Spot 42.35, -72.2; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=42.35&lng=-72.2&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Lincoln, 1,240 ft: [source](https://www.wikidata.org/wiki/Q6921842). Land 14 miles either side, west to east.
- Turkey vulture (_Cathartes aura_): half its sightings 75 to 1,027 ft. [Taxon](https://www.inaturalist.org/taxa/4756), [photo](https://www.inaturalist.org/photos/2731592) (CC BY, John Hibbard), 2 records here that month.
- Eastern newt (_Notophthalmus viridescens_): half its sightings 659 to 1,552 ft. [Taxon](https://www.inaturalist.org/taxa/27805), [photo](https://www.inaturalist.org/photos/3788502) (CC BY-SA, Fluff Berger), 3 records here that month.
- Blinded sphinx (_Paonias excaecata_): half its sightings 420 to 1,060 ft. [Taxon](https://www.inaturalist.org/taxa/49716), [photo](https://www.inaturalist.org/photos/4922706) (CC BY-SA, John Flannery), 6 records here that month.
- Darker diacme moth (_Diacme adipaloides_): half its sightings 217 to 820 ft. [Taxon](https://www.inaturalist.org/taxa/205207), [photo](https://www.inaturalist.org/photos/4403386) (CC0, no rights reserved, uploaded by Kent P. McFarland), 6 records here that month.
- Painted lichen moth (_Hypoprepia fucosa_): half its sightings 459 to 1,027 ft. [Taxon](https://www.inaturalist.org/taxa/119953), [photo](https://www.inaturalist.org/photos/19562921) (CC BY, Shannon Stoner), 7 records here that month.
- Elm spanworm moth (_Ennomos subsignaria_): half its sightings 397 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/119939), [photo](https://www.inaturalist.org/photos/406243310) (CC BY-SA, Reiner Jakubowski), 5 records here that month.

#### More 114: Cambridge (Massachusetts)

- Answer 40 ft (published in feet): [source](https://en.wikipedia.org/wiki/Cambridge%2C_Massachusetts); [Wikidata item](https://www.wikidata.org/wiki/Q49111). Tiles at the spot 20 ft. The six's own records there: 23 to 98 ft (764 records).
- Spot 42.375, -71.10611; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=42.375&lng=-71.10611&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Punkatasset Hill, 289 ft: [source](https://www.wikidata.org/wiki/Q7260416). Land 17 miles either side, northwest to southeast.
- Wild turkey (_Meleagris gallopavo_): half its sightings 240 to 1,135 ft. [Taxon](https://www.inaturalist.org/taxa/906), [photo](https://www.inaturalist.org/photos/1241616) (CC BY, Bill Keim), 59 records here that month.
- Ligated furrow bee (_Halictus ligatus_): half its sightings 292 to 1,020 ft. [Taxon](https://www.inaturalist.org/taxa/154298), [photo](https://www.inaturalist.org/photos/3797632) (CC BY, Laura Clark), 70 records here that month.
- Bicolored striped sweat bee (_Agapostemon virescens_): half its sightings 151 to 863 ft. [Taxon](https://www.inaturalist.org/taxa/82530), [photo](https://www.inaturalist.org/photos/80709707) (CC BY, M. Squire), 60 records here that month.
- Eastern carpenter bee (_Xylocopa virginica_): half its sightings 197 to 787 ft. [Taxon](https://www.inaturalist.org/taxa/51110), [photo](https://www.inaturalist.org/photos/33118717) (CC BY, Christopher Eliot), 82 records here that month.
- Two-spotted bumble bee (_Bombus bimaculatus_): half its sightings 308 to 896 ft. [Taxon](https://www.inaturalist.org/taxa/52779), [photo](https://www.inaturalist.org/photos/20695418) (CC0, Andy Wilson), 54 records here that month.
- Brown-belted bumble bee (_Bombus griseocollis_): half its sightings 420 to 896 ft. [Taxon](https://www.inaturalist.org/taxa/120215), [photo](https://www.inaturalist.org/photos/4245334) (CC BY, Carrie Seltzer), 439 records here that month.

#### More 121: Helotes (Texas)

- Answer 1,037 ft (published in feet): [source](https://en.wikipedia.org/wiki/Helotes%2C_Texas); [Wikidata item](https://www.wikidata.org/wiki/Q577233). Tiles at the spot 1,007 ft. The six's own records there: 978 to 1,184 ft (23 records).
- Spot 29.5653, -98.6892; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=29.5653&lng=-98.6892&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cap Mountain, 1,920 ft: [source](https://www.wikidata.org/wiki/Q31696740). Land 20 miles either side, northwest to southeast.
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark), 2 records here that month.
- Greater roadrunner (_Geococcyx californianus_): half its sightings 515 to 2,490 ft. [Taxon](https://www.inaturalist.org/taxa/1986), [photo](https://www.inaturalist.org/photos/13634875) (CC BY, Laura Clark), 3 records here that month.
- Northern mockingbird (_Mimus polyglottos_): half its sightings 52 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/14886), [photo](https://www.inaturalist.org/photos/1549253) (CC BY, Laura Clark), 2 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 4 records here that month.
- Green anole (_Anolis carolinensis_): half its sightings 43 to 574 ft. [Taxon](https://www.inaturalist.org/taxa/36514), [photo](https://www.inaturalist.org/photos/1548867) (CC BY, Laura Clark), 7 records here that month.
- Texas spiny lizard (_Sceloporus olivaceus_): half its sightings 554 to 922 ft. [Taxon](https://www.inaturalist.org/taxa/36202), [photo](https://www.inaturalist.org/photos/5440775) (CC BY, Clifton Ladd, C.W.B.), 5 records here that month.

#### More 147: Fayetteville (Arkansas)

- Answer 1,400 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q219526); [Wikidata item](https://www.wikidata.org/wiki/Q219526). Tiles at the spot 1,424 ft. The six's own records there: 1,342 to 1,450 ft (145 records).
- Spot 36.07639, -94.16083; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.07639&lng=-94.16083&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Government Knob, 2,280 ft: [source](https://www.wikidata.org/wiki/Q31804879). Land 28 miles either side, north to south.
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas), 46 records here that month.
- Huron skipper (_Atalopedes huron_): half its sightings 276 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/1455248), [photo](https://www.inaturalist.org/photos/5180005) (CC BY, Carrie Seltzer), 21 records here that month.
- Green stink bug (_Chinavia hilaris_): half its sightings 282 to 932 ft. [Taxon](https://www.inaturalist.org/taxa/485010), [photo](https://www.inaturalist.org/photos/10425437) (CC0, Mike Mulqueen), 28 records here that month.
- Clouded skipper (_Lerema accius_): half its sightings 98 to 692 ft. [Taxon](https://www.inaturalist.org/taxa/142988), [photo](https://www.inaturalist.org/photos/8003828) (CC BY, Laura Clark), 15 records here that month.
- Carolina mantis (_Stagmomantis carolina_): half its sightings 295 to 846 ft. [Taxon](https://www.inaturalist.org/taxa/119989), [photo](https://www.inaturalist.org/photos/2242285) (CC BY, Laura Clark), 12 records here that month.
- Hackberry emperor (_Asterocampa celtis_): half its sightings 499 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/68264), [photo](https://www.inaturalist.org/photos/16143308) (CC BY, Susan Berg), 23 records here that month.

#### More 158: Santa Clara (California)

- Answer 72 ft (published in feet): [source](https://www.wikidata.org/wiki/Q159260); [Wikidata item](https://www.wikidata.org/wiki/Q159260). Tiles at the spot 79 ft. The six's own records there: 59 to 89 ft (85 records).
- Spot 37.35, -121.96667; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.35&lng=-121.96667&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Thayer, 3,479 ft: [source](https://www.wikidata.org/wiki/Q6924091). Land 16 miles either side, north to south.
- Anise swallowtail (_Papilio zelicaon_): half its sightings 98 to 2,881 ft. [Taxon](https://www.inaturalist.org/taxa/51097), [photo](https://www.inaturalist.org/photos/896637) (CC BY, John Hibbard), 11 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 15 records here that month.
- Oleander aphid (_Aphis nerii_): half its sightings 108 to 896 ft. [Taxon](https://www.inaturalist.org/taxa/71154), [photo](https://www.inaturalist.org/photos/13446466) (CC BY, Katja Schulz), 9 records here that month.
- Small white (_Pieris rapae_): half its sightings 105 to 846 ft. [Taxon](https://www.inaturalist.org/taxa/55626), [photo](https://www.inaturalist.org/photos/510152) (CC BY, Jon Sullivan), 27 records here that month.
- Fiery skipper (_Hylephila phyleus_): half its sightings 92 to 804 ft. [Taxon](https://www.inaturalist.org/taxa/50340), [photo](https://www.inaturalist.org/photos/510154) (CC BY, Jon Sullivan), 14 records here that month.
- Twenty-spotted lady beetle (_Psyllobora vigintimaculata_): half its sightings 141 to 797 ft. [Taxon](https://www.inaturalist.org/taxa/118967), [photo](https://www.inaturalist.org/photos/216672840) (CC BY, Healthy Yards), 9 records here that month.

#### More 164: Leganés (Community of Madrid, Spain)

- Answer 2,190 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q77433); [Wikidata item](https://www.wikidata.org/wiki/Q77433). Tiles at the spot 2,218 ft. The six's own records there: 2,221 to 2,221 ft (318 records).
- Spot 40.32825, -3.7654; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.32825&lng=-3.7654&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro Almodóvar, 2,390 ft: [source](https://www.wikidata.org/wiki/Q24003581). Land 12 miles either side, southwest to northeast.
- Elm leaf beetle (_Xanthogaleruca luteola_): half its sightings 144 to 2,024 ft. [Taxon](https://www.inaturalist.org/taxa/233683), [photo](https://www.inaturalist.org/photos/109277714) (CC0, Claudia Schipp), 31 records here that month.
- Rush veneer (_Nomophila noctuella_): half its sightings 105 to 1,063 ft. [Taxon](https://www.inaturalist.org/taxa/124027), [photo](https://www.inaturalist.org/photos/52009881) (CC BY, Henry de Lange), 73 records here that month.
- Variegated cutworm moth (_Peridroma saucia_): half its sightings 243 to 1,142 ft. [Taxon](https://www.inaturalist.org/taxa/179339), [photo](https://www.inaturalist.org/photos/44985474) (CC BY-SA, Meghan Cassidy), 32 records here that month.
- Viper's bugloss moth (_Ethmia bipunctella_): half its sightings 220 to 1,106 ft. [Taxon](https://www.inaturalist.org/taxa/219582), [photo](https://www.inaturalist.org/photos/549354395) (CC BY, SteveM4560), 66 records here that month.
- Diamondback moth (_Plutella xylostella_): half its sightings 135 to 968 ft. [Taxon](https://www.inaturalist.org/taxa/126765), [photo](https://www.inaturalist.org/photos/37516257) (CC BY-SA, Kudaibergen Amirekul), 34 records here that month.
- Double-striped pug (_Gymnoscelis rufifasciata_): half its sightings 85 to 784 ft. [Taxon](https://www.inaturalist.org/taxa/311619), [photo](https://www.inaturalist.org/photos/46832999) (CC BY, Kyle Copas), 82 records here that month.

#### More 166: Tres Cantos (Community of Madrid, Spain)

- Answer 2,330 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q910410); [Wikidata item](https://www.wikidata.org/wiki/Q910410). Tiles at the spot 2,346 ft. The six's own records there: 2,280 to 2,405 ft (57 records).
- Spot 40.60658, -3.70654; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.60658&lng=-3.70654&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 18 miles either side, northwest to southeast.
- Knapweed fritillary (_Melitaea phoebe_): half its sightings 436 to 2,405 ft. [Taxon](https://www.inaturalist.org/taxa/68354), [photo](https://www.inaturalist.org/photos/122692588) (CC BY, Eric Toro Delgado), 9 records here that month.
- Large psammodromus (_Psammodromus algirus_): half its sightings 522 to 2,434 ft. [Taxon](https://www.inaturalist.org/taxa/35519), [photo](https://www.inaturalist.org/photos/102013027) (CC BY, euqirneto), 9 records here that month.
- Western dappled white (_Euchloe crameri_): half its sightings 525 to 2,425 ft. [Taxon](https://www.inaturalist.org/taxa/123811), [photo](https://www.inaturalist.org/photos/355432174) (CC BY, frangp), 9 records here that month.
- European serin (_Serinus serinus_): half its sightings 154 to 1,929 ft. [Taxon](https://www.inaturalist.org/taxa/9236), [photo](https://www.inaturalist.org/photos/244806053) (CC BY, Olivier Morel), 11 records here that month.
- Red kite (_Milvus milvus_): half its sightings 282 to 1,555 ft. [Taxon](https://www.inaturalist.org/taxa/5267), [photo](https://www.inaturalist.org/photos/385450468) (CC BY, Dr. Sven Gippner), 9 records here that month.
- Small copper (_Lycaena phlaeas_): half its sightings 102 to 1,027 ft. [Taxon](https://www.inaturalist.org/taxa/55655), [photo](https://www.inaturalist.org/photos/22292057) (CC BY, Barry Walter), 10 records here that month.

#### More 169: Fountain (Colorado)

- Answer 5,558 ft (published in feet): [source](https://en.wikipedia.org/wiki/Fountain%2C_Colorado); [Wikidata item](https://www.wikidata.org/wiki/Q1003250). Tiles at the spot 5,682 ft. The six's own records there: 5,545 to 5,554 ft (40 records).
- Spot 38.6939, -104.698; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.6939&lng=-104.698&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 17 miles either side, west to east.
- Blue grosbeak (_Passerina caerulea_): half its sightings 115 to 4,403 ft. [Taxon](https://www.inaturalist.org/taxa/73155), [photo](https://www.inaturalist.org/photos/3447377) (CC BY, Laura Clark).
- Sutured longhorn beetle (_Batyle suturalis_): half its sightings 781 to 4,990 ft. [Taxon](https://www.inaturalist.org/taxa/132680), [photo](https://www.inaturalist.org/photos/81813238) (CC BY, Bob Walker).
- Reakirt's blue (_Echinargus isola_): half its sightings 820 to 4,944 ft. [Taxon](https://www.inaturalist.org/taxa/118914), [photo](https://www.inaturalist.org/photos/38047737) (CC BY, Adriana Nelly Correa Sandoval).
- Lazuli bunting (_Passerina amoena_): half its sightings 545 to 4,354 ft. [Taxon](https://www.inaturalist.org/taxa/10234), [photo](https://www.inaturalist.org/photos/412649846) (CC BY, Laura Gaudette).
- Hunt's bumble bee (_Bombus huntii_): half its sightings 2,808 to 6,240 ft. [Taxon](https://www.inaturalist.org/taxa/154043), [photo](https://www.inaturalist.org/photos/584353637) (CC BY, Trevor Reeves).
- Taxiles skipper (_Lon taxiles_): half its sightings 5,541 to 7,927 ft. [Taxon](https://www.inaturalist.org/taxa/1081330), [photo](https://www.inaturalist.org/photos/144013307) (CC0, Robbie Hannawacker).

#### More 199: Los Alamos (New Mexico)

- Answer 7,320 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q318637); [Wikidata item](https://www.wikidata.org/wiki/Q318637). Tiles at the spot 7,346 ft. The six's own records there: 7,238 to 7,339 ft (49 records).
- Spot 35.89111, -106.29778; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=35.89111&lng=-106.29778&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Chicoma Mountain, 11,561 ft: [source](https://www.wikidata.org/wiki/Q5096463). Land 11 miles either side, northwest to southeast.
- Rufous hummingbird (_Selasphorus rufus_): half its sightings 164 to 5,039 ft. [Taxon](https://www.inaturalist.org/taxa/6363), [photo](https://www.inaturalist.org/photos/100430435) (CC BY, Christopher Zacharias).
- Hunt's bumble bee (_Bombus huntii_): half its sightings 2,808 to 6,240 ft. [Taxon](https://www.inaturalist.org/taxa/154043), [photo](https://www.inaturalist.org/photos/584353637) (CC BY, Trevor Reeves).
- Two-tailed swallowtail (_Papilio multicaudata_): half its sightings 4,262 to 7,037 ft. [Taxon](https://www.inaturalist.org/taxa/68263), [photo](https://www.inaturalist.org/photos/139662065) (CC0, Robbie Hannawacker).
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers).
- Morrison's bumble bee (_Bombus morrisoni_): half its sightings 4,610 to 6,834 ft. [Taxon](https://www.inaturalist.org/taxa/324278), [photo](https://www.inaturalist.org/photos/226499165) (CC0, ant, like the bug).
- Blue fungus beetle (_Cypherotylus californicus_): half its sightings 6,329 to 8,320 ft. [Taxon](https://www.inaturalist.org/taxa/1095700), [photo](https://www.inaturalist.org/photos/55288583) (CC BY, Oscar Israel Rodríguez Ortiz).

#### More 207: Abyss Pool (Yellowstone National Park, Wyoming)

- Answer 7,760 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q4670739); [Wikidata item](https://www.wikidata.org/wiki/Q4670739). Tiles at the spot 7,759 ft. The six's own records there: 7,792 to 8,058 ft (257 records).
- Spot 44.41823, -110.57244; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=44.41823&lng=-110.57244&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Sheridan, 10,313 ft: [source](https://en.wikipedia.org/wiki/Mount_Sheridan). Land 13 miles either side, north to south.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon), 19 records here that month.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger), 91 records here that month.
- American bison (_Bos bison_): half its sightings 1,637 to 6,624 ft. [Taxon](https://www.inaturalist.org/taxa/208700), [photo](https://www.inaturalist.org/photos/297923496) (CC0, no rights reserved, uploaded by Kathlin Simpkins), 88 records here that month.
- Mountain bluebird (_Sialia currucoides_): half its sightings 2,612 to 6,552 ft. [Taxon](https://www.inaturalist.org/taxa/12936), [photo](https://www.inaturalist.org/photos/369985509) (CC BY, John Krampl), 19 records here that month.
- Pronghorn (_Antilocapra americana_): half its sightings 3,327 to 6,227 ft. [Taxon](https://www.inaturalist.org/taxa/42429), [photo](https://www.inaturalist.org/photos/191183308) (CC BY, RJ Baltierra), 17 records here that month.
- Uinta ground squirrel (_Urocitellus armatus_): half its sightings 6,470 to 7,589 ft. [Taxon](https://www.inaturalist.org/taxa/179994), [photo](https://www.inaturalist.org/photos/461963645) (CC BY, Dan Vickers), 23 records here that month.

#### More 216: Beverly Hills (California)

- Answer 259 ft (published in feet): [source](https://en.wikipedia.org/wiki/Beverly_Hills%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q127856). Tiles at the spot 253 ft. The six's own records there: 240 to 256 ft (162 records).
- Spot 34.07306, -118.39944; March; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.07306&lng=-118.39944&radius=2&month=3&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Saddle Peak, 2,805 ft: [source](https://www.wikidata.org/wiki/Q7397711). Land 18 miles either side, west to east.
- Bushtit (_Psaltriparus minimus_): half its sightings 95 to 4,980 ft. [Taxon](https://www.inaturalist.org/taxa/7266), [photo](https://www.inaturalist.org/photos/23527028) (CC0, Anne Parsons), 2 records here that month.
- Red-tailed hawk (_Buteo jamaicensis_): half its sightings 144 to 1,280 ft. [Taxon](https://www.inaturalist.org/taxa/5212), [photo](https://www.inaturalist.org/photos/1504754) (CC BY, Bill Keim), 2 records here that month.
- Southern alligator lizard (_Elgaria multicarinata_): half its sightings 171 to 1,096 ft. [Taxon](https://www.inaturalist.org/taxa/32055), [photo](https://www.inaturalist.org/photos/6926027) (CC BY, Alex Abair), 5 records here that month.
- California towhee (_Melozone crissalis_): half its sightings 72 to 814 ft. [Taxon](https://www.inaturalist.org/taxa/73044), [photo](https://www.inaturalist.org/photos/22564424) (CC BY, Bill Levine), 4 records here that month.
- Song sparrow (_Melospiza melodia_): half its sightings 59 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/9100), [photo](https://www.inaturalist.org/photos/11829659) (CC BY, Laura Clark), 2 records here that month.
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz), 147 records here that month.

#### More 225: Altona (Colorado)

- Answer 5,600 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q4736927); [Wikidata item](https://www.wikidata.org/wiki/Q4736927). Tiles at the spot 5,607 ft. The six's own records there: 5,574 to 5,823 ft (23 records).
- Spot 40.1339, -105.283; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.1339&lng=-105.283&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Bear Peak, 8,459 ft: [source](https://www.wikidata.org/wiki/Q4876523). Land 14 miles either side, south to north.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Gopher snake (_Pituophis catenifer_): half its sightings 436 to 4,636 ft. [Taxon](https://www.inaturalist.org/taxa/29044), [photo](https://www.inaturalist.org/photos/35314117) (CC0, Nora Bales).
- Lazuli bunting (_Passerina amoena_): half its sightings 545 to 4,354 ft. [Taxon](https://www.inaturalist.org/taxa/10234), [photo](https://www.inaturalist.org/photos/412649846) (CC BY, Laura Gaudette).
- Woodhouse's toad (_Anaxyrus woodhousii_): half its sightings 1,263 to 4,728 ft. [Taxon](https://www.inaturalist.org/taxa/64989), [photo](https://www.inaturalist.org/photos/11915662) (CC BY, Katja Schulz).
- Prairie rattlesnake (_Crotalus viridis_): half its sightings 3,563 to 5,787 ft. [Taxon](https://www.inaturalist.org/taxa/81526), [photo](https://www.inaturalist.org/photos/225890861) (CC BY, Andrew Tree).
- Two-spotted melyrid (_Collops bipunctatus_): half its sightings 4,987 to 6,932 ft. [Taxon](https://www.inaturalist.org/taxa/174272), [photo](https://www.inaturalist.org/photos/402706651) (CC BY, F. LaBry).

#### More 231: Mount Grappa (Veneto, Italy)

- Answer 5,830 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q701820); [Wikidata item](https://www.wikidata.org/wiki/Q701820). Tiles at the spot 5,741 ft. The six's own records there: 4,783 to 5,630 ft (37 records).
- Spot 45.87333, 11.79917; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=45.87333&lng=11.79917&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Monte Coppolo - Cópól, 6,790 ft: [source](https://www.wikidata.org/wiki/Q24937268). Land 18 miles either side, north to south.
- Tufted skipper (_Muschampia floccifera_): half its sightings 636 to 4,692 ft. [Taxon](https://www.inaturalist.org/taxa/1321828), [photo](https://www.inaturalist.org/photos/76754210) (CC0, Johannes), 5 records here that month.
- Chalkhill blue (_Polyommatus coridon_): half its sightings 866 to 4,813 ft. [Taxon](https://www.inaturalist.org/taxa/109983), [photo](https://www.inaturalist.org/photos/28415955) (CC BY, carnifex), 7 records here that month.
- Large wall brown (_Lasiommata maera_): half its sightings 531 to 4,452 ft. [Taxon](https://www.inaturalist.org/taxa/123629), [photo](https://www.inaturalist.org/photos/48860768) (CC BY, Céline), 9 records here that month.
- Woodland ringlet (_Erebia medusa_): half its sightings 1,637 to 4,967 ft. [Taxon](https://www.inaturalist.org/taxa/333774), [photo](https://www.inaturalist.org/photos/36360397) (CC BY-SA, Gilles San Martin), 4 records here that month.
- Apollo (_Parnassius apollo_): half its sightings 2,848 to 6,070 ft. [Taxon](https://www.inaturalist.org/taxa/108799), [photo](https://www.inaturalist.org/photos/214845379) (CC BY, Марина), 5 records here that month.
- Northern chamois (_Rupicapra rupicapra_): half its sightings 4,409 to 6,421 ft. [Taxon](https://www.inaturalist.org/taxa/42347), [photo](https://www.inaturalist.org/photos/456684191) (CC BY-SA, Giles Laurent), 7 records here that month.

#### More 241: San Jose (California)

- Answer 80 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q16553); [Wikidata item](https://www.wikidata.org/wiki/Q16553). Tiles at the spot 125 ft. The six's own records there: 115 to 226 ft (36 records).
- Spot 37.30417, -121.87278; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.30417&lng=-121.87278&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Hamilton, 4,350 ft: [source](https://www.wikidata.org/wiki/Q1950508). Land 15 miles either side, west to east.
- Arizona mantis (_Stagmomantis limbata_): half its sightings 292 to 2,959 ft. [Taxon](https://www.inaturalist.org/taxa/121308), [photo](https://www.inaturalist.org/photos/11906241) (CC BY, Katja Schulz), 6 records here that month.
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard), 3 records here that month.
- Yellow-rumped warbler (_Setophaga coronata_): half its sightings 105 to 1,224 ft. [Taxon](https://www.inaturalist.org/taxa/145245), [photo](https://www.inaturalist.org/photos/442752262) (CC BY, Dan Vickers), 11 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 5 records here that month.
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark), 6 records here that month.
- Argentine ant (_Linepithema humile_): half its sightings 59 to 545 ft. [Taxon](https://www.inaturalist.org/taxa/68165), [photo](https://www.inaturalist.org/photos/40081268) (CC0, Andy Kleinhesselink), 5 records here that month.

#### More 242: Moss Landing (California)

- Answer 10 ft (published in feet): [source](https://en.wikipedia.org/wiki/Moss_Landing%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q2004754). Tiles at the spot 10 ft. The six's own records there: 3 to 13 ft (679 records).
- Spot 36.79972, -121.78556; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.79972&lng=-121.78556&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Madonna, 1,900 ft: [source](https://www.wikidata.org/wiki/Q49053490). Land 18 miles either side, south to north.
- Great egret (_Ardea alba_): half its sightings 16 to 531 ft. [Taxon](https://www.inaturalist.org/taxa/144455), [photo](https://www.inaturalist.org/photos/525481634) (CC BY, William Harland), 74 records here that month.
- Semipalmated plover (_Charadrius semipalmatus_): half its sightings 3 to 33 ft. [Taxon](https://www.inaturalist.org/taxa/4817), [photo](https://www.inaturalist.org/photos/56067081) (CC BY, Aitor), 134 records here that month.
- Brandt's cormorant (_Urile penicillatus_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/1289607), [photo](https://www.inaturalist.org/photos/13020829) (CC0, Andy Kleinhesselink), 69 records here that month.
- California sea lion (_Zalophus californianus_): half its sightings 0 to 23 ft. [Taxon](https://www.inaturalist.org/taxa/41740), [photo](https://www.inaturalist.org/photos/43478485) (CC BY, Henrik Kibak), 142 records here that month.
- Brown pelican (_Pelecanus occidentalis_): half its sightings 0 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/4328), [photo](https://www.inaturalist.org/photos/420145) (CC BY, Jon Sullivan), 145 records here that month.
- Harbor seal (_Phoca vitulina_): half its sightings 0 to 13 ft. [Taxon](https://www.inaturalist.org/taxa/41708), [photo](https://www.inaturalist.org/photos/11376260) (CC0, Alan Kneidel), 115 records here that month.

#### More 295: Fullerton (California)

- Answer 164 ft (published in feet): [source](https://en.wikipedia.org/wiki/Fullerton%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q494723). Tiles at the spot 259 ft. The six's own records there: 164 to 325 ft (32 records).
- Spot 33.88, -117.92861; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.88&lng=-117.92861&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Modjeska Peak, 5,499 ft: [source](https://www.wikidata.org/wiki/Q6889476). Land 29 miles either side, northwest to southeast.
- Acorn woodpecker (_Melanerpes formicivorus_): half its sightings 430 to 4,836 ft. [Taxon](https://www.inaturalist.org/taxa/18209), [photo](https://www.inaturalist.org/photos/3085) (CC BY, Dmitry Mozzherin), 4 records here that month.
- Western bluebird (_Sialia mexicana_): half its sightings 197 to 2,756 ft. [Taxon](https://www.inaturalist.org/taxa/12937), [photo](https://www.inaturalist.org/photos/38307578) (CC BY, Daniel Levitis), 7 records here that month.
- Western giant swallowtail (_Heraclides rumiko_): half its sightings 102 to 1,650 ft. [Taxon](https://www.inaturalist.org/taxa/428606), [photo](https://www.inaturalist.org/photos/11510890) (CC BY-SA, Haydeé Salmones), 5 records here that month.
- California towhee (_Melozone crissalis_): half its sightings 72 to 814 ft. [Taxon](https://www.inaturalist.org/taxa/73044), [photo](https://www.inaturalist.org/photos/22564424) (CC BY, Bill Levine), 5 records here that month.
- Fiery skipper (_Hylephila phyleus_): half its sightings 92 to 804 ft. [Taxon](https://www.inaturalist.org/taxa/50340), [photo](https://www.inaturalist.org/photos/510154) (CC BY, Jon Sullivan), 6 records here that month.
- Pond slider (_Trachemys scripta_): half its sightings 66 to 656 ft. [Taxon](https://www.inaturalist.org/taxa/39782), [photo](https://www.inaturalist.org/photos/120834277) (CC0, no rights reserved, uploaded by Glenn Berry), 5 records here that month.

#### More 297: Telluride (Colorado)

- Answer 8,754 ft (published in feet): [source](https://en.wikipedia.org/wiki/Telluride%2C_Colorado); [Wikidata item](https://www.wikidata.org/wiki/Q1641728). Tiles at the spot 8,780 ft. The six's own records there: 8,750 to 9,160 ft (28 records).
- Spot 37.93915, -107.81632; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.93915&lng=-107.81632&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Sneffels, 14,150 ft: [source](https://www.wikidata.org/wiki/Q495794). Land 6 miles either side, south to north.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger), 5 records here that month.
- American dipper (_Cinclus mexicanus_): half its sightings 646 to 6,184 ft. [Taxon](https://www.inaturalist.org/taxa/7643), [photo](https://www.inaturalist.org/photos/247681814) (CC BY, Jared Shorma), 3 records here that month.
- Hoary comma (_Polygonia gracilis_): half its sightings 3,271 to 7,434 ft. [Taxon](https://www.inaturalist.org/taxa/50391), [photo](https://www.inaturalist.org/photos/3069662) (CC BY, Laura Gaudette), 4 records here that month.
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers), 6 records here that month.
- Adejeania vexatrix (_Adejeania vexatrix_): half its sightings 7,080 to 8,799 ft. [Taxon](https://www.inaturalist.org/taxa/127147), [photo](https://www.inaturalist.org/photos/95484156) (CC BY, John Krampl), 5 records here that month.
- Fremont's squirrel (_Tamiasciurus fremonti_): half its sightings 8,005 to 9,619 ft. [Taxon](https://www.inaturalist.org/taxa/900236), [photo](https://www.inaturalist.org/photos/100716384) (CC BY, Bob Walker), 5 records here that month.

#### More 305: Fruitridge Pocket (California)

- Answer 33 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5506466); [Wikidata item](https://www.wikidata.org/wiki/Q5506466). Tiles at the spot 33 ft. The six's own records there: 26 to 36 ft (19 records).
- Spot 38.5325, -121.456; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.5325&lng=-121.456&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 24 miles either side, southwest to northeast.
- Swainson's hawk (_Buteo swainsoni_): half its sightings 591 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/5196), [photo](https://www.inaturalist.org/photos/10767538) (CC BY, Charles Swift), 3 records here that month.
- Black-tailed bumble bee (_Bombus melanopygus_): half its sightings 98 to 1,220 ft. [Taxon](https://www.inaturalist.org/taxa/130222), [photo](https://www.inaturalist.org/photos/3365708) (CC BY, John Hibbard), 3 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 3 records here that month.
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson), 4 records here that month.
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark), 4 records here that month.
- American crow (_Corvus brachyrhynchos_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/8021), [photo](https://www.inaturalist.org/photos/1554528) (CC BY, Laura Clark), 2 records here that month.

#### More 306: Morro Bay (California)

- Answer 62 ft (published in feet): [source](https://www.wikidata.org/wiki/Q605491); [Wikidata item](https://www.wikidata.org/wiki/Q605491). Tiles at the spot 26 ft. The six's own records there: 0 to 30 ft (263 records).
- Spot 35.37917, -120.85333; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=35.37917&lng=-120.85333&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Hollister Peak, 1,411 ft: [source](https://www.wikidata.org/wiki/Q8520144). Land 6 miles either side, northwest to southeast.
- White-crowned sparrow (_Zonotrichia leucophrys_): half its sightings 95 to 1,752 ft. [Taxon](https://www.inaturalist.org/taxa/9176), [photo](https://www.inaturalist.org/photos/27928) (CC BY, Mike Baird), 22 records here that month.
- Great blue heron (_Ardea herodias_): half its sightings 23 to 722 ft. [Taxon](https://www.inaturalist.org/taxa/4956), [photo](https://www.inaturalist.org/photos/452211592) (CC BY-SA, Basar), 27 records here that month.
- Long-billed curlew (_Numenius americanus_): half its sightings 3 to 276 ft. [Taxon](https://www.inaturalist.org/taxa/3906), [photo](https://www.inaturalist.org/photos/670186) (CC BY, Justin), 45 records here that month.
- Western gull (_Larus occidentalis_): half its sightings 0 to 30 ft. [Taxon](https://www.inaturalist.org/taxa/4345), [photo](https://www.inaturalist.org/photos/596948) (CC BY, Justin), 58 records here that month.
- California sea lion (_Zalophus californianus_): half its sightings 0 to 23 ft. [Taxon](https://www.inaturalist.org/taxa/41740), [photo](https://www.inaturalist.org/photos/43478485) (CC BY, Henrik Kibak), 47 records here that month.
- Branched dendronotid (_Dendronotus venustus_): half its sightings 0 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/129995), [photo](https://www.inaturalist.org/photos/169696461) (CC BY, Cricket Raspet), 64 records here that month.

#### More 325: Mather (California)

- Answer 108 ft (published in feet): [source](https://www.wikidata.org/wiki/Q6786925); [Wikidata item](https://www.wikidata.org/wiki/Q6786925). Tiles at the spot 108 ft. The six's own records there: 138 to 144 ft (36 records).
- Spot 38.5317, -121.284; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.5317&lng=-121.284&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Carpenter Hill, 831 ft: [source](https://www.wikidata.org/wiki/Q5045711). Land 15 miles either side, southwest to northeast.
- Western meadowlark (_Sturnella neglecta_): half its sightings 105 to 3,720 ft. [Taxon](https://www.inaturalist.org/taxa/9535), [photo](https://www.inaturalist.org/photos/13025869) (CC BY, Bob Miller), 4 records here that month.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 3 records here that month.
- Adela flammeusella (_Adela flammeusella_): half its sightings 764 to 2,133 ft. [Taxon](https://www.inaturalist.org/taxa/59959), [photo](https://www.inaturalist.org/photos/13894) (CC BY, Ken-ichi Ueda), 19 records here that month.
- Western aphideater (_Eupeodes fumipennis_): half its sightings 112 to 1,332 ft. [Taxon](https://www.inaturalist.org/taxa/493594), [photo](https://www.inaturalist.org/photos/92995744) (CC BY, giantcicada), 3 records here that month.
- Savannah sparrow (_Passerculus sandwichensis_): half its sightings 16 to 932 ft. [Taxon](https://www.inaturalist.org/taxa/9981), [photo](https://www.inaturalist.org/photos/1578818) (CC BY, Laura Clark), 4 records here that month.
- Seven-spotted lady beetle (_Coccinella septempunctata_): half its sightings 98 to 745 ft. [Taxon](https://www.inaturalist.org/taxa/51702), [photo](https://www.inaturalist.org/photos/5873768) (CC BY, Katja Schulz), 3 records here that month.

#### More 339: Mount Lowe (California)

- Answer 5,606 ft (published in feet): [source](https://www.wikidata.org/wiki/Q6921904); [Wikidata item](https://www.wikidata.org/wiki/Q6921904). Tiles at the spot 5,604 ft. The six's own records there: 5,135 to 6,024 ft (57 records).
- Spot 34.2319, -118.106; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.2319&lng=-118.106&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Waterman Mountain, 8,041 ft: [source](https://www.wikidata.org/wiki/Q7974334). Land 14 miles either side, southwest to northeast.
- Pale swallowtail (_Papilio eurymedon_): half its sightings 531 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/55521), [photo](https://www.inaturalist.org/photos/75641227) (CC BY, Juli Mallett), 4 records here that month.
- Acmaeodera connexa (_Acmaeodera connexa_): half its sightings 2,277 to 5,509 ft. [Taxon](https://www.inaturalist.org/taxa/322792), [photo](https://www.inaturalist.org/photos/290263671) (CC BY, Laura Liedtke), 6 records here that month.
- Hedgerow hairstreak (_Satyrium saepium_): half its sightings 1,844 to 4,948 ft. [Taxon](https://www.inaturalist.org/taxa/59138), [photo](https://www.inaturalist.org/photos/524901647) (CC0, Dan Horowitz), 9 records here that month.
- Common side-blotched lizard (_Uta stansburiana_): half its sightings 814 to 3,881 ft. [Taxon](https://www.inaturalist.org/taxa/36094), [photo](https://www.inaturalist.org/photos/484395442) (CC BY, William Walker), 21 records here that month.
- Western whiptail (_Aspidoscelis tigris_): half its sightings 1,175 to 4,131 ft. [Taxon](https://www.inaturalist.org/taxa/38671), [photo](https://www.inaturalist.org/photos/4055151) (CC BY, John Hibbard), 15 records here that month.
- Western gray squirrel (_Sciurus griseus_): half its sightings 423 to 3,264 ft. [Taxon](https://www.inaturalist.org/taxa/46023), [photo](https://www.inaturalist.org/photos/28886302) (CC0, Anne Parsons), 2 records here that month.

#### More 355: Soda Springs (California)

- Answer 6,768 ft (published in feet): [source](https://www.wikidata.org/wiki/Q7553186); [Wikidata item](https://www.wikidata.org/wiki/Q7553186). Tiles at the spot 6,772 ft. The six's own records there: 6,778 to 6,982 ft (18 records).
- Spot 39.32333, -120.38; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.32333&lng=-120.38&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Castle Peak, 9,109 ft: [source](https://www.wikidata.org/wiki/Q5050216). Land 5 miles either side, southwest to northeast.
- Band-tailed pigeon (_Patagioenas fasciata_): half its sightings 335 to 5,623 ft. [Taxon](https://www.inaturalist.org/taxa/3108), [photo](https://www.inaturalist.org/photos/29596420) (CC0, Anne Parsons), 3 records here that month.
- Rufous hummingbird (_Selasphorus rufus_): half its sightings 164 to 5,039 ft. [Taxon](https://www.inaturalist.org/taxa/6363), [photo](https://www.inaturalist.org/photos/100430435) (CC BY, Christopher Zacharias), 2 records here that month.
- Western tanager (_Piranga ludoviciana_): half its sightings 584 to 5,272 ft. [Taxon](https://www.inaturalist.org/taxa/9919), [photo](https://www.inaturalist.org/photos/128911726) (CC0, Julie Mount), 2 records here that month.
- California tortoiseshell (_Nymphalis californica_): half its sightings 1,217 to 5,210 ft. [Taxon](https://www.inaturalist.org/taxa/49920), [photo](https://www.inaturalist.org/photos/39964462) (CC0, Andy Kleinhesselink), 5 records here that month.
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson), 4 records here that month.
- Clark's nutcracker (_Nucifraga columbiana_): half its sightings 5,052 to 8,586 ft. [Taxon](https://www.inaturalist.org/taxa/8520), [photo](https://www.inaturalist.org/photos/1629081) (CC BY-SA, Mike's Birds), 2 records here that month.

#### More 363: Bluff Lake (California)

- Answer 7,582 ft (published in feet): [source](https://www.wikidata.org/wiki/Q65118956); [Wikidata item](https://www.wikidata.org/wiki/Q65118956). Tiles at the spot 7,582 ft. The six's own records there: 7,582 to 7,598 ft (86 records).
- Spot 34.22054, -116.96824; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.22054&lng=-116.96824&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gorgonio Mountain, 11,503 ft: [source](https://www.wikidata.org/wiki/Q3364408). Land 14 miles either side, northwest to southeast.
- Western wood-pewee (_Contopus sordidulus_): half its sightings 515 to 5,240 ft. [Taxon](https://www.inaturalist.org/taxa/16079), [photo](https://www.inaturalist.org/photos/466488938) (CC BY, Dan Vickers), 11 records here that month.
- Greenish blue (_Icaricia saepiolus_): half its sightings 2,890 to 6,795 ft. [Taxon](https://www.inaturalist.org/taxa/520398), [photo](https://www.inaturalist.org/photos/190222242) (CC BY, Laura Gaudette), 25 records here that month.
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson), 12 records here that month.
- Williamson's sapsucker (_Sphyrapicus thyroideus_): half its sightings 4,488 to 8,202 ft. [Taxon](https://www.inaturalist.org/taxa/18460), [photo](https://www.inaturalist.org/photos/207903479) (CC0, no rights reserved, uploaded by Dario Taraborelli), 10 records here that month.
- Sonoran skipper (_Limochores sonora_): half its sightings 4,239 to 7,326 ft. [Taxon](https://www.inaturalist.org/taxa/1650172), [photo](https://www.inaturalist.org/photos/142021775) (CC0, Dan Fitzgerald (Fitz)), 13 records here that month.
- Mylitta crescent (_Phyciodes mylitta_): half its sightings 236 to 3,031 ft. [Taxon](https://www.inaturalist.org/taxa/59176), [photo](https://www.inaturalist.org/photos/729758) (CC BY, John Hibbard), 15 records here that month.

#### More 366: Tahoma (California)

- Answer 6,270 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5844600); [Wikidata item](https://www.wikidata.org/wiki/Q5844600). Tiles at the spot 6,276 ft. The six's own records there: 6,237 to 6,368 ft (44 records).
- Spot 39.0675, -120.128; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.0675&lng=-120.128&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Dicks Peak, 9,974 ft: [source](https://en.wikipedia.org/wiki/Dicks_Peak). Land 14 miles either side, south to north.
- Steller's jay (_Cyanocitta stelleri_): half its sightings 292 to 6,247 ft. [Taxon](https://www.inaturalist.org/taxa/8234), [photo](https://www.inaturalist.org/photos/42731844) (CC0, no rights reserved, uploaded by Zoltán Stekkelpak).
- Western tanager (_Piranga ludoviciana_): half its sightings 584 to 5,272 ft. [Taxon](https://www.inaturalist.org/taxa/9919), [photo](https://www.inaturalist.org/photos/128911726) (CC0, Julie Mount).
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson).
- Douglas's squirrel (_Tamiasciurus douglasii_): half its sightings 213 to 3,862 ft. [Taxon](https://www.inaturalist.org/taxa/46259), [photo](https://www.inaturalist.org/photos/7034923) (CC0, Guerric Haché).
- Pale swallowtail (_Papilio eurymedon_): half its sightings 531 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/55521), [photo](https://www.inaturalist.org/photos/75641227) (CC BY, Juli Mallett).
- White-headed woodpecker (_Leuconotopicus albolarvatus_): half its sightings 4,774 to 6,919 ft. [Taxon](https://www.inaturalist.org/taxa/1651488), [photo](https://www.inaturalist.org/photos/538785246) (CC BY, Dan Vickers).

#### More 370: Angelus Oaks (California)

- Answer 5,800 ft (published in feet): [source](https://www.wikidata.org/wiki/Q3478145); [Wikidata item](https://www.wikidata.org/wiki/Q3478145). Tiles at the spot 5,761 ft. The six's own records there: 5,942 to 6,640 ft (15 records).
- Spot 34.14583, -116.9825; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.14583&lng=-116.9825&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gorgonio Mountain, 11,503 ft: [source](https://www.wikidata.org/wiki/Q3364408). Land 12 miles either side, west to east.
- Western wood-pewee (_Contopus sordidulus_): half its sightings 515 to 5,240 ft. [Taxon](https://www.inaturalist.org/taxa/16079), [photo](https://www.inaturalist.org/photos/466488938) (CC BY, Dan Vickers), 2 records here that month.
- Echo azure (_Celastrina echo_): half its sightings 564 to 4,961 ft. [Taxon](https://www.inaturalist.org/taxa/52484), [photo](https://www.inaturalist.org/photos/906719) (CC BY, John Hibbard), 2 records here that month.
- California hairstreak (_Satyrium californica_): half its sightings 961 to 4,908 ft. [Taxon](https://www.inaturalist.org/taxa/54024), [photo](https://www.inaturalist.org/photos/680689117) (CC BY, Andrew McKinlay), 3 records here that month.
- Boisduval's blue (_Icaricia icarioides_): half its sightings 2,467 to 6,339 ft. [Taxon](https://www.inaturalist.org/taxa/520457), [photo](https://www.inaturalist.org/photos/15178560) (CC BY, Brook), 3 records here that month.
- Pale swallowtail (_Papilio eurymedon_): half its sightings 531 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/55521), [photo](https://www.inaturalist.org/photos/75641227) (CC BY, Juli Mallett), 2 records here that month.
- Lawrence's goldfinch (_Spinus lawrencei_): half its sightings 682 to 3,130 ft. [Taxon](https://www.inaturalist.org/taxa/145309), [photo](https://www.inaturalist.org/photos/382029974) (CC0, Irene), 3 records here that month.

#### More 387: Poon Hill (Gandaki Province, Nepal)

- Answer 10,530 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q29015634); [Wikidata item](https://www.wikidata.org/wiki/Q29015634). Tiles at the spot 10,472 ft. The six's own records there: 9,403 to 10,407 ft (11 records).
- Spot 28.40004, 83.68954; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=28.40004&lng=83.68954&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Annapurna South, 23,680 ft: [source](https://www.wikidata.org/wiki/Q20190791). Land 13 miles either side, southwest to northeast.
- Nepal sacred langur (_Semnopithecus schistaceus_): half its sightings 1,788 to 8,061 ft. [Taxon](https://www.inaturalist.org/taxa/1070741), [photo](https://www.inaturalist.org/photos/251657770) (CC BY, Jagdish Singh Negi).
- Yellow-bellied fairy-fantail (_Chelidorhynx hypoxanthus_): half its sightings 3,041 to 8,786 ft. [Taxon](https://www.inaturalist.org/taxa/793144), [photo](https://www.inaturalist.org/photos/634482929) (CC BY, Dan Vickers).
- Pink-browed rosefinch (_Carpodacus rodochroa_): half its sightings 5,594 to 9,961 ft. [Taxon](https://www.inaturalist.org/taxa/72614), [photo](https://www.inaturalist.org/photos/180945298) (CC BY, Ramnarayan K).
- Chestnut-tailed minla (_Actinodura strigula_): half its sightings 6,617 to 9,039 ft. [Taxon](https://www.inaturalist.org/taxa/339877), [photo](https://www.inaturalist.org/photos/623567020) (CC BY, Dan Vickers).
- Rufous-vented tit (_Periparus rubidiventris_): half its sightings 9,790 to 12,001 ft. [Taxon](https://www.inaturalist.org/taxa/144825), [photo](https://www.inaturalist.org/photos/523899960) (CC0, Paul Bernstorff Ehrman).
- Large-billed crow (_Corvus macrorhynchos_): half its sightings 52 to 1,332 ft. [Taxon](https://www.inaturalist.org/taxa/8026), [photo](https://www.inaturalist.org/photos/74644451) (CC BY, renjus box).

#### More 391: Abra Pampa (Jujuy Province, Argentina)

- Answer 11,440 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q55386); [Wikidata item](https://www.wikidata.org/wiki/Q55386). Tiles at the spot 11,407 ft. The six's own records there: 11,404 to 11,421 ft (28 records).
- Spot -22.71667, -65.7; February; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-22.71667&lng=-65.7&radius=2&month=2&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro Morado, 16,400 ft: [source](https://www.wikidata.org/wiki/Q1055876). Land 41 miles either side, northwest to southeast.
- Crested duck (_Lophonetta specularioides_): half its sightings 20 to 12,362 ft. [Taxon](https://www.inaturalist.org/taxa/72994), [photo](https://www.inaturalist.org/photos/474436933) (CC BY, Martín Acosta Albarracín).
- Andean gull (_Chroicocephalus serranus_): half its sightings 8,054 to 12,792 ft. [Taxon](https://www.inaturalist.org/taxa/144503), [photo](https://www.inaturalist.org/photos/112656505) (CC BY, David F. Belmonte).
- Slate-colored coot (_Fulica ardesiaca_): half its sightings 8,478 to 12,549 ft. [Taxon](https://www.inaturalist.org/taxa/479), [photo](https://www.inaturalist.org/photos/171346610) (CC BY, Esteban Poveda).
- Andean avocet (_Recurvirostra andina_): half its sightings 11,007 to 13,586 ft. [Taxon](https://www.inaturalist.org/taxa/4884), [photo](https://www.inaturalist.org/photos/51704774) (CC BY, Nicolas Olejnik).
- Puna teal (_Spatula puna_): half its sightings 11,450 to 13,386 ft. [Taxon](https://www.inaturalist.org/taxa/558432), [photo](https://www.inaturalist.org/photos/244554243) (CC BY, Nicolas Olejnik).
- Andean lapwing (_Vanellus resplendens_): half its sightings 11,017 to 12,822 ft. [Taxon](https://www.inaturalist.org/taxa/4873), [photo](https://www.inaturalist.org/photos/177277152) (CC BY, Esteban Poveda).

#### More 394: Málaga Pass (Cusco Department, Peru)

- Answer 14,160 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q49127279); [Wikidata item](https://www.wikidata.org/wiki/Q49127279). Tiles at the spot 14,190 ft. The six's own records there: 13,458 to 14,308 ft (24 records).
- Spot -13.1384, -72.3018; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-13.1384&lng=-72.3018&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Pumahuanca, 17,450 ft: [source](https://www.wikidata.org/wiki/Q7259782). Land 14 miles either side, west to east.
- Variable hawk (_Geranoaetus polyosoma_): half its sightings 758 to 10,289 ft. [Taxon](https://www.inaturalist.org/taxa/201044), [photo](https://www.inaturalist.org/photos/139148782) (CC BY-SA, Eduardo Dios Alemán), 2 records here that month.
- Mountain viscacha (_Lagidium viscacia_): half its sightings 9,383 to 14,396 ft. [Taxon](https://www.inaturalist.org/taxa/852334), [photo](https://www.inaturalist.org/photos/129012772) (CC BY, Darío De la Fuente), 2 records here that month.
- Plumbeous Sierra finch (_Geospizopsis unicolor_): half its sightings 8,255 to 13,054 ft. [Taxon](https://www.inaturalist.org/taxa/558575), [photo](https://www.inaturalist.org/photos/465625550) (CC BY, Dan Vickers), 7 records here that month.
- Mountain caracara (_Daptrius megalopterus_): half its sightings 8,957 to 13,373 ft. [Taxon](https://www.inaturalist.org/taxa/1432787), [photo](https://www.inaturalist.org/photos/129013954) (CC BY, Darío De la Fuente), 3 records here that month.
- Cream-winged cinclodes (_Cinclodes albiventris_): half its sightings 10,961 to 13,832 ft. [Taxon](https://www.inaturalist.org/taxa/72676), [photo](https://www.inaturalist.org/photos/196989861) (CC0, Hugo Hulsberg), 6 records here that month.
- Andean flicker (_Colaptes rupicola_): half its sightings 11,135 to 13,284 ft. [Taxon](https://www.inaturalist.org/taxa/18231), [photo](https://www.inaturalist.org/photos/460622705) (CC BY, RJ Baltierra), 4 records here that month.

# How high: the rounds (data report)

Built 2026-11-29 by `scripts/build-how-high.mjs` from the spots in
`scripts/how-high-spots.json`, which `scripts/how-high-spots.mjs` found.

## Counts

- Daily rotation: 120 spots from 2026-11-28, so 120 days before a repeat, 11 of them above 10,000 ft. The first 15 are the launch set, unchanged but for photos and high point labels.
- More spots: 274, 22 of them above 10,000 ft, never used by the daily rotation, so 27 days of ten before a keen player meets a repeat. It stays hidden until it holds 400.
- 394 spots in 36 countries. 59 daily and 189 More spots in the US. 1040 species, each with one band and one photo everywhere it's used.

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
| 0 to 99 ft          | 54    |
| 100 to 1,999 ft     | 83    |
| 2,000 to 4,999 ft   | 45    |
| 5,000 to 7,999 ft   | 49    |
| 8,000 to 10,999 ft  | 31    |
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

The finder started from 128,352 Wikidata places, kept 25,117 in busy iNaturalist cells whose tiles roughly agreed with their published height, and looked for a high point round 4,916 of them. The builder then turned down 907 spots:

- fewer than four of the six bands point near the answer: 331
- fewer than six animals with two records in the busiest month: 313
- published height more than 50 m from the tiles: 212
- the six's own records sit well above or below the spot: 40
- no records within 2 km in the local copy: 6
- the high point's published height and the tiles disagree by more than 120 m: 5

Every check runs on every build, for every round but the launch set: the published height within 50 m of the tiles, a published 0 refused where the tiles say more than 15 m, the high point within 120 m of the tiles, at least six animals, at least four of the six bands within half their width (and 350 m) of the answer, the spot within 120 m of the middle 80% of the six's own records round it, no species whose shown name carries a word of the spot's name or region, no two spots within 5 km, the two sets sharing no spot, the region's country where the pin is (within 3 km on a border) and its state not one Natural Earth puts only in another country, and the high point label on the highest land the line draws (within 100 ft, or the nearest named summit within 2 km of the top, or no label). The tests check the built sets again.

## Photos

1343 photos looked at by eye and passed, and 768 turned down in all (with why) in `src/lib/hobbies/how-high-photos.json`. Each photo was seen on a numbered contact sheet and its four corners, where a name or a web address sits: the first 1,324 passed thirty to a sheet, with the corners at the medium copy's own size and Tesseract OCR on the top and bottom fifths as a pointer, and the rest twelve to a sheet near full size, with the corners at the large copy's own size. Where a species' first photo failed, its next few candidates went on one sheet and the best was picked by eye.

## Known weak spots

- More spots holds 274 of the 400 it needs before it shows (`moreReady`), 22 of them above 10,000 ft. The test wants more than 8% of every set of 50 or more above 10,000 ft, so high rounds set the pace: each one makes room for about twelve low ones. 227 more low rounds are built and wait, 225 of them on 198 photos nobody has looked at yet, so 400 needs eleven more high rounds and about 80 more photos passed. On 2026-11-29 the builder tried 114 more places above 10,000 ft and six passed (Uyuni, Abra Pampa, Poon Hill, Dochula Pass, Monserrate, Mount Washburn): 47 busy summits, huts and lakes the finder hadn't listed or that sat beside a turned-down spot, 16 summits that top their range (given the highest named summit near them for the line's direction), 40 thin passes, towns and lakes where the API was asked once, and 10 passes and towns with no named summit within 40 km. Summits fail the bands check, since few animals' bands reach a summit, and thin places have too few animals. Looking 40 animals deep instead of 24 at 56 high spots turned down for their bands rescued none, so the builder still looks 24 deep.
- Answers sit within the builder's 50 m of the tiles at the pin, but 34 daily answers are more than 50 ft from the tiles there and 8 more than 120 ft (the 2026-11-29 audit: Punta Marguareis, Grazalema, Brian Head, Centennial, Montpellier, Mount Rushmore, Boerne, Romagnese). Only Grazalema and Punta Marguareis fall outside the 150 ft full-score window. A city's published height (Tokyo's 20 ft, Lahaina's 3 ft) often describes a different point than the pin.
- Bands for migratory birds lean low where winter feeder records outnumber breeding ones: dark-eyed junco, pine siskin and black-headed grosbeak. The yellow-billed pintail at Lake Tragadero (11,350 ft) has a band of 30 to 2,140 ft, true to its records but a heavy decoy.
- Twenty rounds have no high point label: their line rises past the listed summit to land with no named summit within 2 km of its top (Machu Picchu, Monteverde, Grand Canyon Village, Canberra, Conococha Lake, Monserrate and fourteen more). The land they draw is unchanged.
- Abra Pampa and Dochula Pass have no named summit on Wikidata within 40 km whose height the tiles agree with, so their line runs towards one within 80 km (Cerro Morado, Tserim Kang) and draws 41 miles either side, more than any other round (the next is 29).
- Names with "Pass" or "Col" stay, by Truman's call: a pass says mountain, not how high. So do species names with "mountain" or "alpine" in them.
- The daily set's new rounds add no spot below sea level and none above 13,290 ft. It reaches both ends only through the launch rounds (Furnace Creek, Pikes Peak).
- Regions are checked against Natural Earth's states and provinces at the pin. Border summits are where Wikidata's claims go wrong (Fellhorn read "Vorarlberg, Germany"). Eleven more such spots wait in the queue and are left out until fixed.
- US feet figures come from a Wikidata claim in feet, or the English Wikipedia infobox when it agrees with Wikidata within 5 m. Only Mount Rainier (14,410 ft), Pikes Peak (14,115 ft) and Telescope Peak (11,049 ft) were set by hand from the agency's page.
- OCR is only a pointer: at a confidence low enough to catch faint watermarks it reads texture as words in about half the photos, so every photo's four corners were looked at by eye instead.

## Audit sample

Forty rounds drawn at random (seed 20261129) from the 100 More spots added since 40c4f7a, each with its sources.

#### More 1: San Francisco (California)

- Answer 52 ft (published in feet): [source](https://www.wikidata.org/wiki/Q62); [Wikidata item](https://www.wikidata.org/wiki/Q62). Tiles at the spot 56 ft. The six's own records there: 36 to 348 ft (114 records).
- Spot 37.775, -122.41944; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.775&lng=-122.41944&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Tamalpais, 2,579 ft: [source](https://en.wikipedia.org/wiki/Mount_Tamalpais). Land 16 miles either side, northwest to southeast.
- West coast lady (_Vanessa annabella_): half its sightings 95 to 4,511 ft. [Taxon](https://www.inaturalist.org/taxa/50786), [photo](https://www.inaturalist.org/photos/38193591) (CC BY, Bill Levine), 10 records here that month.
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark), 20 records here that month.
- Dark-eyed junco (_Junco hyemalis_): half its sightings 194 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/10094), [photo](https://www.inaturalist.org/photos/1578798) (CC BY, Laura Clark), 14 records here that month.
- American robin (_Turdus migratorius_): half its sightings 230 to 1,129 ft. [Taxon](https://www.inaturalist.org/taxa/12727), [photo](https://www.inaturalist.org/photos/1548878) (CC BY, Laura Clark), 24 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 19 records here that month.
- Western gull (_Larus occidentalis_): half its sightings 0 to 30 ft. [Taxon](https://www.inaturalist.org/taxa/4345), [photo](https://www.inaturalist.org/photos/596948) (CC BY, Justin), 27 records here that month.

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

#### More 5: Pasadena (California)

- Answer 863 ft (published in feet): [source](https://en.wikipedia.org/wiki/Pasadena%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q485176). Tiles at the spot 863 ft. The six's own records there: 768 to 892 ft (139 records).
- Spot 34.1475, -118.14389; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.1475&lng=-118.14389&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gabriel Peak, 6,164 ft: [source](https://www.wikidata.org/wiki/Q7414208). Land 9 miles either side, south to north.
- Band-tailed pigeon (_Patagioenas fasciata_): half its sightings 335 to 5,623 ft. [Taxon](https://www.inaturalist.org/taxa/3108), [photo](https://www.inaturalist.org/photos/29596420) (CC0, Anne Parsons), 14 records here that month.
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark), 20 records here that month.
- Dark-eyed junco (_Junco hyemalis_): half its sightings 194 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/10094), [photo](https://www.inaturalist.org/photos/1578798) (CC BY, Laura Clark), 32 records here that month.
- Peregrine falcon (_Falco peregrinus_): half its sightings 36 to 869 ft. [Taxon](https://www.inaturalist.org/taxa/4647), [photo](https://www.inaturalist.org/photos/1532426) (CC BY, Bill Keim), 14 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 22 records here that month.
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark), 37 records here that month.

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

#### More 21: Boulder (Colorado)

- Answer 5,430 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q192517); [Wikidata item](https://www.wikidata.org/wiki/Q192517). Tiles at the spot 5,459 ft. The six's own records there: 5,341 to 6,283 ft (60 records).
- Spot 40.01944, -105.29278; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.01944&lng=-105.29278&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Bear Peak, 8,459 ft: [source](https://www.wikidata.org/wiki/Q4876523). Land 5 miles either side, south to north.
- Western tanager (_Piranga ludoviciana_): half its sightings 584 to 5,272 ft. [Taxon](https://www.inaturalist.org/taxa/9919), [photo](https://www.inaturalist.org/photos/128911726) (CC0, Julie Mount), 7 records here that month.
- Prairie lizard (_Sceloporus consobrinus_): half its sightings 623 to 5,135 ft. [Taxon](https://www.inaturalist.org/taxa/146413), [photo](https://www.inaturalist.org/photos/1667509) (CC BY, Laura Clark), 12 records here that month.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady), 13 records here that month.
- Western terrestrial garter snake (_Thamnophis elegans_): half its sightings 1,276 to 5,643 ft. [Taxon](https://www.inaturalist.org/taxa/28398), [photo](https://www.inaturalist.org/photos/48379) (CC0, no rights reserved), 7 records here that month.
- Black-billed magpie (_Pica hudsonia_): half its sightings 2,178 to 6,109 ft. [Taxon](https://www.inaturalist.org/taxa/143853), [photo](https://www.inaturalist.org/photos/209864875) (CC BY, Bob Virag), 13 records here that month.
- Blue fungus beetle (_Cypherotylus californicus_): half its sightings 6,329 to 8,320 ft. [Taxon](https://www.inaturalist.org/taxa/1095700), [photo](https://www.inaturalist.org/photos/55288583) (CC BY, Oscar Israel Rodríguez Ortiz), 8 records here that month.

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

#### More 25: Racconigi (Piedmont, Italy)

- Answer 850 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q20376); [Wikidata item](https://www.wikidata.org/wiki/Q20376). Tiles at the spot 853 ft. The six's own records there: 833 to 866 ft (33 records).
- Spot 44.76667, 7.68333; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=44.76667&lng=7.68333&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Rocca di Cavour ‎, 1,520 ft: [source](https://www.wikidata.org/wiki/Q2229425). Land 18 miles either side, west to east.
- Eurasian collared-dove (_Streptopelia decaocto_): half its sightings 75 to 1,293 ft. [Taxon](https://www.inaturalist.org/taxa/2969), [photo](https://www.inaturalist.org/photos/1562759) (CC BY, Laura Clark), 7 records here that month.
- White stork (_Ciconia ciconia_): half its sightings 171 to 968 ft. [Taxon](https://www.inaturalist.org/taxa/4733), [photo](https://www.inaturalist.org/photos/269104502) (CC BY-SA, xulescu_g), 9 records here that month.
- Barn swallow (_Hirundo rustica_): half its sightings 49 to 804 ft. [Taxon](https://www.inaturalist.org/taxa/11901), [photo](https://www.inaturalist.org/photos/2022326) (CC BY, Laura Clark), 3 records here that month.
- Eurasian magpie (_Pica pica_): half its sightings 98 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/891696), [photo](https://www.inaturalist.org/photos/28292251) (CC BY, Kai Löhr), 6 records here that month.
- Common wood-pigeon (_Columba palumbus_): half its sightings 79 to 725 ft. [Taxon](https://www.inaturalist.org/taxa/3048), [photo](https://www.inaturalist.org/photos/108521205) (CC BY-SA, hedera.baltica), 5 records here that month.
- Grey heron (_Ardea cinerea_): half its sightings 30 to 581 ft. [Taxon](https://www.inaturalist.org/taxa/4954), [photo](https://www.inaturalist.org/photos/73516715) (CC BY, Frank Sengpiel), 3 records here that month.

#### More 33: Vancouver (British Columbia, Canada)

- Answer 10 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q24639); [Wikidata item](https://www.wikidata.org/wiki/Q24639). Tiles at the spot 151 ft. The six's own records there: 0 to 180 ft (209 records).
- Spot 49.26083, -123.11389; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=49.26083&lng=-123.11389&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Harvey, 5,420 ft: [source](https://www.wikidata.org/wiki/Q16895482). Land 18 miles either side, north to south.
- Fuzzy-horned bumble bee (_Bombus mixtus_): half its sightings 108 to 2,106 ft. [Taxon](https://www.inaturalist.org/taxa/319125), [photo](https://www.inaturalist.org/photos/84940059) (CC BY, Bob Walker), 14 records here that month.
- Canada goose (_Branta canadensis_): half its sightings 72 to 823 ft. [Taxon](https://www.inaturalist.org/taxa/7089), [photo](https://www.inaturalist.org/photos/1848145) (CC BY, Reinstein Woods Nature Preserve), 40 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 37 records here that month.
- Common eastern bumble bee (_Bombus impatiens_): half its sightings 213 to 860 ft. [Taxon](https://www.inaturalist.org/taxa/118970), [photo](https://www.inaturalist.org/photos/4281239) (CC BY, Carrie Seltzer), 62 records here that month.
- American crow (_Corvus brachyrhynchos_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/8021), [photo](https://www.inaturalist.org/photos/1554528) (CC BY, Laura Clark), 41 records here that month.
- Harbor seal (_Phoca vitulina_): half its sightings 0 to 13 ft. [Taxon](https://www.inaturalist.org/taxa/41708), [photo](https://www.inaturalist.org/photos/11376260) (CC0, Alan Kneidel), 15 records here that month.

#### More 38: Heidelberg (Baden-Württemberg, Germany)

- Answer 370 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q2966); [Wikidata item](https://www.wikidata.org/wiki/Q2966). Tiles at the spot 400 ft. The six's own records there: 344 to 640 ft (104 records).
- Spot 49.40936, 8.69472; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=49.40936&lng=8.69472&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Königstuhl, 1,870 ft: [source](https://www.wikidata.org/wiki/Q27114). Land 5 miles either side, west to east.
- Common wall lizard (_Podarcis muralis_): half its sightings 344 to 2,051 ft. [Taxon](https://www.inaturalist.org/taxa/55990), [photo](https://www.inaturalist.org/photos/56099858) (CC0, Damiano Oldoni), 10 records here that month.
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa), 18 records here that month.
- Egyptian goose (_Alopochen aegyptiaca_): half its sightings 49 to 778 ft. [Taxon](https://www.inaturalist.org/taxa/72486), [photo](https://www.inaturalist.org/photos/13343366) (CC BY, Annika Lindqvist), 39 records here that month.
- Green-veined white (_Pieris napi_): half its sightings 125 to 791 ft. [Taxon](https://www.inaturalist.org/taxa/54087), [photo](https://www.inaturalist.org/photos/11949074) (CC BY, Frank Sengpiel), 10 records here that month.
- European firebug (_Pyrrhocoris apterus_): half its sightings 223 to 794 ft. [Taxon](https://www.inaturalist.org/taxa/55610), [photo](https://www.inaturalist.org/photos/34352106) (CC BY-SA, Kudaibergen Amirekul), 12 records here that month.
- Blue-tailed damselfly (_Ischnura elegans_): half its sightings 52 to 495 ft. [Taxon](https://www.inaturalist.org/taxa/61508), [photo](https://www.inaturalist.org/photos/28170236) (CC BY, Barry Walter), 15 records here that month.

#### More 40: Offenbach am Main (Hesse, Germany)

- Answer 320 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3042); [Wikidata item](https://www.wikidata.org/wiki/Q3042). Tiles at the spot 361 ft. The six's own records there: 315 to 358 ft (87 records).
- Spot 50.1, 8.76667; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=50.1&lng=8.76667&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Altkönig, 2,620 ft: [source](https://www.wikidata.org/wiki/Q442204). Land 18 miles either side, northwest to southeast.
- Common froghopper (_Cercopis vulnerata_): half its sightings 246 to 1,414 ft. [Taxon](https://www.inaturalist.org/taxa/61862), [photo](https://www.inaturalist.org/photos/38005209) (CC0, Damiano Oldoni), 8 records here that month.
- Common winter damselfly (_Sympecma fusca_): half its sightings 253 to 1,119 ft. [Taxon](https://www.inaturalist.org/taxa/113497), [photo](https://www.inaturalist.org/photos/13970774) (CC BY, carnifex), 11 records here that month.
- Common blue damselfly (_Enallagma cyathigerum_): half its sightings 112 to 899 ft. [Taxon](https://www.inaturalist.org/taxa/99901), [photo](https://www.inaturalist.org/photos/11949302) (CC BY, Frank Sengpiel), 25 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 22 records here that month.
- Marmalade hover fly (_Episyrphus balteatus_): half its sightings 72 to 676 ft. [Taxon](https://www.inaturalist.org/taxa/52482), [photo](https://www.inaturalist.org/photos/43827195) (CC0, Iain Robson), 9 records here that month.
- Thick-legged flower beetle (_Oedemera nobilis_): half its sightings 82 to 518 ft. [Taxon](https://www.inaturalist.org/taxa/61844), [photo](https://www.inaturalist.org/photos/40135997) (CC0, Damiano Oldoni), 12 records here that month.

#### More 42: Göttingen (Lower Saxony, Germany)

- Answer 490 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3033); [Wikidata item](https://www.wikidata.org/wiki/Q3033). Tiles at the spot 512 ft. The six's own records there: 495 to 574 ft (150 records).
- Spot 51.53389, 9.93556; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=51.53389&lng=9.93556&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Hoher Hagen, 1,620 ft: [source](https://www.wikidata.org/wiki/Q1623902). Land 10 miles either side, southwest to northeast.
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa), 30 records here that month.
- Marmalade hover fly (_Episyrphus balteatus_): half its sightings 72 to 676 ft. [Taxon](https://www.inaturalist.org/taxa/52482), [photo](https://www.inaturalist.org/photos/43827195) (CC0, Iain Robson), 21 records here that month.
- European firebug (_Pyrrhocoris apterus_): half its sightings 223 to 794 ft. [Taxon](https://www.inaturalist.org/taxa/55610), [photo](https://www.inaturalist.org/photos/34352106) (CC BY-SA, Kudaibergen Amirekul), 20 records here that month.
- European nursery web spider (_Pisaura mirabilis_): half its sightings 102 to 630 ft. [Taxon](https://www.inaturalist.org/taxa/55787), [photo](https://www.inaturalist.org/photos/29798568) (CC BY, Barry Walter), 21 records here that month.
- Ashy mining bee (_Andrena cineraria_): half its sightings 105 to 512 ft. [Taxon](https://www.inaturalist.org/taxa/70400), [photo](https://www.inaturalist.org/photos/38169452) (CC BY, Kai Löhr), 28 records here that month.
- Ladder-backed hover fly (_Melanostoma scalare_): half its sightings 95 to 479 ft. [Taxon](https://www.inaturalist.org/taxa/70405), [photo](https://www.inaturalist.org/photos/151588200) (CC0, Quentin Groom), 30 records here that month.

#### More 45: Dresden (Saxony, Germany)

- Answer 410 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1731); [Wikidata item](https://www.wikidata.org/wiki/Q1731). Tiles at the spot 387 ft. The six's own records there: 374 to 390 ft (88 records).
- Spot 51.04933, 13.73814; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=51.04933&lng=13.73814&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Wilisch, 1,560 ft: [source](https://www.wikidata.org/wiki/Q1600678). Land 11 miles either side, north to south.
- Bee-eating beetle (_Trichodes alvearius_): half its sightings 525 to 1,808 ft. [Taxon](https://www.inaturalist.org/taxa/55047), [photo](https://www.inaturalist.org/photos/8443070) (CC BY, portioid), 14 records here that month.
- Oedemera podagrariae (_Oedemera podagrariae_): half its sightings 404 to 1,335 ft. [Taxon](https://www.inaturalist.org/taxa/473043), [photo](https://www.inaturalist.org/photos/202890180) (CC BY, Petr Harant), 10 records here that month.
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark), 14 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 21 records here that month.
- Carrion crow (_Corvus corone_): half its sightings 52 to 607 ft. [Taxon](https://www.inaturalist.org/taxa/204496), [photo](https://www.inaturalist.org/photos/30484503) (CC0, Damiano Oldoni), 14 records here that month.
- Great tit (_Parus major_): half its sightings 249 to 735 ft. [Taxon](https://www.inaturalist.org/taxa/203153), [photo](https://www.inaturalist.org/photos/30674919) (CC BY, carnifex), 15 records here that month.

#### More 46: Gilbert (Arizona)

- Answer 1,237 ft (published in feet): [source](https://en.wikipedia.org/wiki/Gilbert%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q51684). Tiles at the spot 1,237 ft. The six's own records there: 1,227 to 1,247 ft (18 records).
- Spot 33.35, -111.78917; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.35&lng=-111.78917&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount McDowell, 2,832 ft: [source](https://www.wikidata.org/wiki/Q6922100). Land 17 miles either side, southwest to northeast.
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark), 3 records here that month.
- Ornate tree lizard (_Urosaurus ornatus_): half its sightings 1,903 to 5,059 ft. [Taxon](https://www.inaturalist.org/taxa/36107), [photo](https://www.inaturalist.org/photos/54010631) (CC BY, Logan J.L. Bradley), 5 records here that month.
- Great-tailed grackle (_Quiscalus mexicanus_): half its sightings 52 to 2,359 ft. [Taxon](https://www.inaturalist.org/taxa/9607), [photo](https://www.inaturalist.org/photos/216292658) (CC BY, Anthony Batista), 4 records here that month.
- Valley carpenter bee (_Xylocopa sonorina_): half its sightings 92 to 1,293 ft. [Taxon](https://www.inaturalist.org/taxa/244216), [photo](https://www.inaturalist.org/photos/127317969) (CC BY, Dustin VanOverbeke), 2 records here that month.
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark), 2 records here that month.
- Pond slider (_Trachemys scripta_): half its sightings 66 to 656 ft. [Taxon](https://www.inaturalist.org/taxa/39782), [photo](https://www.inaturalist.org/photos/120834277) (CC0, no rights reserved, uploaded by Glenn Berry), 2 records here that month.

#### More 47: Tucson Estates (Arizona)

- Answer 2,648 ft (published in feet): [source](https://en.wikipedia.org/wiki/Tucson_Estates%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q1890809). Tiles at the spot 2,559 ft. The six's own records there: 2,605 to 2,654 ft (10 records).
- Spot 32.18056, -111.10944; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.18056&lng=-111.10944&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 9 miles either side, west to east.
- Collared peccary (_Pecari tajacu_): half its sightings 226 to 3,927 ft. [Taxon](https://www.inaturalist.org/taxa/42113), [photo](https://www.inaturalist.org/photos/17766009) (CC0, Steven J. Baskauf), 2 records here that month.
- Cactus wren (_Campylorhynchus brunneicapillus_): half its sightings 1,112 to 4,541 ft. [Taxon](https://www.inaturalist.org/taxa/7470), [photo](https://www.inaturalist.org/photos/16039225) (CC BY, Bill Levine), 2 records here that month.
- Gila woodpecker (_Melanerpes uropygialis_): half its sightings 203 to 2,680 ft. [Taxon](https://www.inaturalist.org/taxa/18161), [photo](https://www.inaturalist.org/photos/16037289) (CC BY, Bill Levine), 2 records here that month.
- Lucy's warbler (_Leiothlypis luciae_): half its sightings 1,762 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/979755), [photo](https://www.inaturalist.org/photos/499973763) (CC BY, Dan Vickers), 2 records here that month.
- Round-tailed ground squirrel (_Xerospermophilus tereticaudus_): half its sightings 292 to 2,139 ft. [Taxon](https://www.inaturalist.org/taxa/179993), [photo](https://www.inaturalist.org/photos/467217229) (CC BY, Dan Vickers), 2 records here that month.
- Hooded oriole (_Icterus cucullatus_): half its sightings 72 to 1,663 ft. [Taxon](https://www.inaturalist.org/taxa/9319), [photo](https://www.inaturalist.org/photos/13894892) (CC BY, Bill Levine), 2 records here that month.

#### More 52: Tepeyac Hill (Mexico City, Mexico)

- Answer 7,450 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1014974); [Wikidata item](https://www.wikidata.org/wiki/Q1014974). Tiles at the spot 7,484 ft. The six's own records there: 7,513 to 7,913 ft (56 records).
- Spot 19.48683, -99.11578; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=19.48683&lng=-99.11578&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro del Chiquihuite, 8,960 ft: [source](https://www.wikidata.org/wiki/Q5763414). Land 5 miles either side, north to south.
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark), 17 records here that month.
- Western tanager (_Piranga ludoviciana_): half its sightings 584 to 5,272 ft. [Taxon](https://www.inaturalist.org/taxa/9919), [photo](https://www.inaturalist.org/photos/128911726) (CC0, Julie Mount), 5 records here that month.
- Western spotted orbweaver (_Neoscona oaxacensis_): half its sightings 331 to 4,501 ft. [Taxon](https://www.inaturalist.org/taxa/123713), [photo](https://www.inaturalist.org/photos/45062038) (CC0, Anne Parsons), 13 records here that month.
- Berylline hummingbird (_Saucerottia beryllina_): half its sightings 4,117 to 7,425 ft. [Taxon](https://www.inaturalist.org/taxa/1289657), [photo](https://www.inaturalist.org/photos/13159160) (CC BY-SA, Amado Demesa), 8 records here that month.
- Green-eyed white (_Leptophobia aripa_): half its sightings 5,118 to 7,507 ft. [Taxon](https://www.inaturalist.org/taxa/62500), [photo](https://www.inaturalist.org/photos/17234237) (CC BY, Adriana Nelly Correa Sandoval), 7 records here that month.
- Cornfield grasshopper (_Sphenarium purpurascens_): half its sightings 6,575 to 7,736 ft. [Taxon](https://www.inaturalist.org/taxa/293451), [photo](https://www.inaturalist.org/photos/465643896) (CC BY, Lilian Molina), 6 records here that month.

#### More 59: Teton Village (Wyoming)

- Answer 6,329 ft (published in feet): [source](https://en.wikipedia.org/wiki/Teton_Village%2C_Wyoming); [Wikidata item](https://www.wikidata.org/wiki/Q1956417). Tiles at the spot 6,299 ft. The six's own records there: 6,289 to 7,264 ft (16 records).
- Spot 43.58639, -110.82667; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=43.58639&lng=-110.82667&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Grand Teton, 13,775 ft: [source](https://en.wikipedia.org/wiki/Grand_Teton). Land 13 miles either side, south to north.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger), 4 records here that month.
- Western tanager (_Piranga ludoviciana_): half its sightings 584 to 5,272 ft. [Taxon](https://www.inaturalist.org/taxa/9919), [photo](https://www.inaturalist.org/photos/128911726) (CC0, Julie Mount), 2 records here that month.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady), 3 records here that month.
- Blue copper (_Tharsalea heteronea_): half its sightings 4,767 to 8,304 ft. [Taxon](https://www.inaturalist.org/taxa/1360290), [photo](https://www.inaturalist.org/photos/148593189) (CC0, Robbie Hannawacker), 3 records here that month.
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers), 2 records here that month.
- Weidemeyer's admiral (_Limenitis weidemeyerii_): half its sightings 6,375 to 8,596 ft. [Taxon](https://www.inaturalist.org/taxa/68251), [photo](https://www.inaturalist.org/photos/34370301) (CC BY-SA, JerryFriedman), 2 records here that month.

#### More 64: Arequipa (Arequipa Department, Peru)

- Answer 7,660 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q159273); [Wikidata item](https://www.wikidata.org/wiki/Q159273). Tiles at the spot 7,700 ft. The six's own records there: 7,490 to 7,799 ft (31 records).
- Spot -16.39889, -71.53694; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-16.39889&lng=-71.53694&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Chachani, 19,870 ft: [source](https://www.wikidata.org/wiki/Q1058424). Land 17 miles either side, south to north.
- Rufous-collared sparrow (_Zonotrichia capensis_): half its sightings 443 to 7,789 ft. [Taxon](https://www.inaturalist.org/taxa/9183), [photo](https://www.inaturalist.org/photos/112061150) (CC BY, Esteban Poveda), 8 records here that month.
- Subtropical lady (_Vanessa carye_): half its sightings 148 to 7,044 ft. [Taxon](https://www.inaturalist.org/taxa/330438), [photo](https://www.inaturalist.org/photos/132654448) (CC BY, Benjamin Bender), 2 records here that month.
- Peruvian sheartail (_Thaumastura cora_): half its sightings 377 to 6,624 ft. [Taxon](https://www.inaturalist.org/taxa/6516), [photo](https://www.inaturalist.org/photos/354570871) (CC BY, David F. Belmonte), 3 records here that month.
- Chiguanco thrush (_Turdus chiguanco_): half its sightings 3,652 to 9,449 ft. [Taxon](https://www.inaturalist.org/taxa/12780), [photo](https://www.inaturalist.org/photos/174613038) (CC BY, Esteban Poveda), 7 records here that month.
- Eared dove (_Zenaida auriculata_): half its sightings 95 to 5,085 ft. [Taxon](https://www.inaturalist.org/taxa/3439), [photo](https://www.inaturalist.org/photos/214250279) (CC BY, Daniel Hincapie), 9 records here that month.
- Juno silverspot (_Dione juno_): half its sightings 1,923 to 6,476 ft. [Taxon](https://www.inaturalist.org/taxa/130451), [photo](https://www.inaturalist.org/photos/3711641) (CC BY, Laura Gaudette), 2 records here that month.

#### More 65: Sparks (Nevada)

- Answer 4,413 ft (published in feet): [source](https://en.wikipedia.org/wiki/Sparks%2C_Nevada); [Wikidata item](https://www.wikidata.org/wiki/Q211629). Tiles at the spot 4,413 ft. The six's own records there: 4,383 to 4,409 ft (27 records).
- Spot 39.54047, -119.74872; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.54047&lng=-119.74872&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Peavine Peak, 8,269 ft: [source](https://www.wikidata.org/wiki/Q7158489). Land 12 miles either side, west to east.
- Red-femured milkweed borer (_Tetraopes femoratus_): half its sightings 1,398 to 5,043 ft. [Taxon](https://www.inaturalist.org/taxa/209338), [photo](https://www.inaturalist.org/photos/570312781) (CC BY, Catherine C. Galley), 4 records here that month.
- Pallid-winged grasshopper (_Trimerotropis pallidipennis_): half its sightings 738 to 4,094 ft. [Taxon](https://www.inaturalist.org/taxa/51493), [photo](https://www.inaturalist.org/photos/39717203) (CC BY, Bill Levine), 2 records here that month.
- American avocet (_Recurvirostra americana_): half its sightings 10 to 3,287 ft. [Taxon](https://www.inaturalist.org/taxa/4885), [photo](https://www.inaturalist.org/photos/6579801) (CC BY, Laura Clark), 2 records here that month.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 2 records here that month.
- Yellow-headed blackbird (_Xanthocephalus xanthocephalus_): half its sightings 919 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/10470), [photo](https://www.inaturalist.org/photos/127752605) (CC BY, John Krampl), 5 records here that month.
- American coot (_Fulica americana_): half its sightings 43 to 2,503 ft. [Taxon](https://www.inaturalist.org/taxa/473), [photo](https://www.inaturalist.org/photos/690792) (CC BY, Ken-ichi Ueda), 12 records here that month.

#### More 70: Tacoma (Washington)

- Answer 200 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q199797); [Wikidata item](https://www.wikidata.org/wiki/Q199797). Tiles at the spot 305 ft. The six's own records there: 13 to 361 ft (44 records).
- Spot 47.2525, -122.4475; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.2525&lng=-122.4475&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Pinnacle Peak, 1,801 ft: [source](https://www.wikidata.org/wiki/Q49062167). Land 27 miles either side, west to east.
- Dark-eyed junco (_Junco hyemalis_): half its sightings 194 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/10094), [photo](https://www.inaturalist.org/photos/1578798) (CC BY, Laura Clark), 9 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 4 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 9 records here that month.
- European starling (_Sturnus vulgaris_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/14850), [photo](https://www.inaturalist.org/photos/1188108) (CC BY, Jon Sullivan), 4 records here that month.
- Eastern cottontail (_Sylvilagus floridanus_): half its sightings 115 to 702 ft. [Taxon](https://www.inaturalist.org/taxa/43111), [photo](https://www.inaturalist.org/photos/1955176) (CC BY, Laura Clark), 4 records here that month.
- Horned nudibranch (_Hermissenda crassicornis_): half its sightings 0 to 26 ft. [Taxon](https://www.inaturalist.org/taxa/495552), [photo](https://www.inaturalist.org/photos/413731808) (CC BY, giantcicada), 14 records here that month.

#### More 71: Seattle (Washington)

- Answer 130 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q5083); [Wikidata item](https://www.wikidata.org/wiki/Q5083). Tiles at the spot 174 ft. The six's own records there: 10 to 118 ft (191 records).
- Spot 47.605, -122.33; March; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=47.605&lng=-122.33&radius=2&month=3&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 15 miles either side, northwest to southeast.
- Barrow's goldeneye (_Bucephala islandica_): half its sightings 10 to 3,025 ft. [Taxon](https://www.inaturalist.org/taxa/6994), [photo](https://www.inaturalist.org/photos/203258507) (CC BY, Micah Carrick), 69 records here that month.
- Bald eagle (_Haliaeetus leucocephalus_): half its sightings 39 to 909 ft. [Taxon](https://www.inaturalist.org/taxa/5305), [photo](https://www.inaturalist.org/photos/1493766) (CC BY, Bill Keim), 8 records here that month.
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark), 9 records here that month.
- Great blue heron (_Ardea herodias_): half its sightings 23 to 722 ft. [Taxon](https://www.inaturalist.org/taxa/4956), [photo](https://www.inaturalist.org/photos/452211592) (CC BY-SA, Basar), 11 records here that month.
- European starling (_Sturnus vulgaris_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/14850), [photo](https://www.inaturalist.org/photos/1188108) (CC BY, Jon Sullivan), 48 records here that month.
- Double-crested cormorant (_Nannopterum auritum_): half its sightings 16 to 449 ft. [Taxon](https://www.inaturalist.org/taxa/1454382), [photo](https://www.inaturalist.org/photos/2442330) (CC BY, Katja Schulz), 46 records here that month.

#### More 84: Manchester (England, United Kingdom)

- Answer 120 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q18125); [Wikidata item](https://www.wikidata.org/wiki/Q18125). Tiles at the spot 131 ft. The six's own records there: 85 to 141 ft (65 records).
- Spot 53.47944, -2.24528; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=53.47944&lng=-2.24528&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Black Chew Head, 1,780 ft: [source](https://www.wikidata.org/wiki/Q4920526). Land 16 miles either side, west to east.
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa), 9 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 15 records here that month.
- Eurasian magpie (_Pica pica_): half its sightings 98 to 758 ft. [Taxon](https://www.inaturalist.org/taxa/891696), [photo](https://www.inaturalist.org/photos/28292251) (CC BY, Kai Löhr), 8 records here that month.
- Red admiral (_Vanessa atalanta_): half its sightings 135 to 741 ft. [Taxon](https://www.inaturalist.org/taxa/49133), [photo](https://www.inaturalist.org/photos/53928483) (CC BY-SA, Gilles San Martin), 5 records here that month.
- Green shield bug (_Palomena prasina_): half its sightings 118 to 682 ft. [Taxon](https://www.inaturalist.org/taxa/62060), [photo](https://www.inaturalist.org/photos/24057859) (CC BY, Stephanie G. Williams), 6 records here that month.
- Cinnabar moth (_Tyria jacobaeae_): half its sightings 69 to 397 ft. [Taxon](https://www.inaturalist.org/taxa/51781), [photo](https://www.inaturalist.org/photos/30061012) (CC BY, Barry Walter), 22 records here that month.

#### More 103: Thorofare (New Jersey)

- Answer 20 ft (published in feet): [source](https://en.wikipedia.org/wiki/Thorofare%2C_New_Jersey); [Wikidata item](https://www.wikidata.org/wiki/Q7796611). Tiles at the spot 20 ft. The six's own records there: 7 to 23 ft (21 records).
- Spot 39.8422, -75.1964; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.8422&lng=-75.1964&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Ebright Azimuth, 448 ft: [source](https://en.wikipedia.org/wiki/Ebright_Azimuth). Land 20 miles either side, west to east.
- Wild turkey (_Meleagris gallopavo_): half its sightings 240 to 1,135 ft. [Taxon](https://www.inaturalist.org/taxa/906), [photo](https://www.inaturalist.org/photos/1241616) (CC BY, Bill Keim), 3 records here that month.
- Blue dasher (_Pachydiplax longipennis_): half its sightings 75 to 784 ft. [Taxon](https://www.inaturalist.org/taxa/59774), [photo](https://www.inaturalist.org/photos/1807075) (CC BY, Laura Clark), 3 records here that month.
- Red-spotted admiral (_Limenitis arthemis_): half its sightings 384 to 1,070 ft. [Taxon](https://www.inaturalist.org/taxa/60607), [photo](https://www.inaturalist.org/photos/2130437) (CC BY, Laura Clark), 3 records here that month.
- Bald-faced hornet (_Dolichovespula maculata_): half its sightings 246 to 863 ft. [Taxon](https://www.inaturalist.org/taxa/52911), [photo](https://www.inaturalist.org/photos/46048763) (CC BY, Carrie Seltzer), 3 records here that month.
- Giant sweat bee (_Dieunomia heteropoda_): half its sightings 82 to 623 ft. [Taxon](https://www.inaturalist.org/taxa/308859), [photo](https://www.inaturalist.org/photos/411700410) (CC BY, Michelle Orcutt), 5 records here that month.
- Hackberry emperor (_Asterocampa celtis_): half its sightings 499 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/68264), [photo](https://www.inaturalist.org/photos/16143308) (CC BY, Susan Berg), 4 records here that month.

#### More 109: Belgrade (City of Belgrade, Serbia)

- Answer 380 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3711); [Wikidata item](https://www.wikidata.org/wiki/Q3711). Tiles at the spot 397 ft. The six's own records there: 213 to 371 ft (101 records).
- Spot 44.81778, 20.45694; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=44.81778&lng=20.45694&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Avala, 1,680 ft: [source](https://www.wikidata.org/wiki/Q790075). Land 11 miles either side, north to south.
- Common wall lizard (_Podarcis muralis_): half its sightings 344 to 2,051 ft. [Taxon](https://www.inaturalist.org/taxa/55990), [photo](https://www.inaturalist.org/photos/56099858) (CC0, Damiano Oldoni), 33 records here that month.
- Barn swallow (_Hirundo rustica_): half its sightings 49 to 804 ft. [Taxon](https://www.inaturalist.org/taxa/11901), [photo](https://www.inaturalist.org/photos/2022326) (CC BY, Laura Clark), 12 records here that month.
- Common wood-pigeon (_Columba palumbus_): half its sightings 79 to 725 ft. [Taxon](https://www.inaturalist.org/taxa/3048), [photo](https://www.inaturalist.org/photos/108521205) (CC BY-SA, hedera.baltica), 9 records here that month.
- European firebug (_Pyrrhocoris apterus_): half its sightings 223 to 794 ft. [Taxon](https://www.inaturalist.org/taxa/55610), [photo](https://www.inaturalist.org/photos/34352106) (CC BY-SA, Kudaibergen Amirekul), 8 records here that month.
- Hooded crow (_Corvus cornix_): half its sightings 92 to 604 ft. [Taxon](https://www.inaturalist.org/taxa/144757), [photo](https://www.inaturalist.org/photos/114176979) (CC BY-SA, hedera.baltica), 20 records here that month.
- Great cormorant (_Phalacrocorax carbo_): half its sightings 10 to 486 ft. [Taxon](https://www.inaturalist.org/taxa/4270), [photo](https://www.inaturalist.org/photos/12915422) (CC BY, Frank Sengpiel), 19 records here that month.

#### More 110: Tidal Basin (District of Columbia)

- Answer 0 ft (published in feet): [source](https://www.wikidata.org/wiki/Q956781); [Wikidata item](https://www.wikidata.org/wiki/Q956781). Tiles at the spot 0 ft. The six's own records there: 7 to 59 ft (347 records).
- Spot 38.88417, -77.03917; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.88417&lng=-77.03917&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Saint Alban, 380 ft: [source](https://www.wikidata.org/wiki/Q31550862). Land 5 miles either side, northwest to southeast.
- Red-winged blackbird (_Agelaius phoeniceus_): half its sightings 79 to 1,014 ft. [Taxon](https://www.inaturalist.org/taxa/9744), [photo](https://www.inaturalist.org/photos/1995986) (CC BY, Laura Clark), 38 records here that month.
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark), 100 records here that month.
- Canada goose (_Branta canadensis_): half its sightings 72 to 823 ft. [Taxon](https://www.inaturalist.org/taxa/7089), [photo](https://www.inaturalist.org/photos/1848145) (CC BY, Reinstein Woods Nature Preserve), 69 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 14 records here that month.
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark), 15 records here that month.
- Eastern gray squirrel (_Sciurus carolinensis_): half its sightings 118 to 663 ft. [Taxon](https://www.inaturalist.org/taxa/46017), [photo](https://www.inaturalist.org/photos/22144449) (CC BY-SA, Diliff), 111 records here that month.

#### More 117: Alhambra (California)

- Answer 492 ft (published in feet): [source](https://en.wikipedia.org/wiki/Alhambra%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q752681). Tiles at the spot 449 ft. The six's own records there: 417 to 522 ft (41 records).
- Spot 34.08194, -118.135; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.08194&lng=-118.135&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point San Gabriel Peak, 6,164 ft: [source](https://www.wikidata.org/wiki/Q7414208). Land 14 miles either side, south to north.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 6 records here that month.
- White-crowned sparrow (_Zonotrichia leucophrys_): half its sightings 95 to 1,752 ft. [Taxon](https://www.inaturalist.org/taxa/9176), [photo](https://www.inaturalist.org/photos/27928) (CC BY, Mike Baird), 5 records here that month.
- Southern alligator lizard (_Elgaria multicarinata_): half its sightings 171 to 1,096 ft. [Taxon](https://www.inaturalist.org/taxa/32055), [photo](https://www.inaturalist.org/photos/6926027) (CC BY, Alex Abair), 5 records here that month.
- California towhee (_Melozone crissalis_): half its sightings 72 to 814 ft. [Taxon](https://www.inaturalist.org/taxa/73044), [photo](https://www.inaturalist.org/photos/22564424) (CC BY, Bill Levine), 6 records here that month.
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark), 10 records here that month.
- Pond slider (_Trachemys scripta_): half its sightings 66 to 656 ft. [Taxon](https://www.inaturalist.org/taxa/39782), [photo](https://www.inaturalist.org/photos/120834277) (CC0, no rights reserved, uploaded by Glenn Berry), 9 records here that month.

#### More 119: Granada (Andalusia, Spain)

- Answer 2,270 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q8810); [Wikidata item](https://www.wikidata.org/wiki/Q8810). Tiles at the spot 2,257 ft. The six's own records there: 2,218 to 2,602 ft (159 records).
- Spot 37.175, -3.6; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.175&lng=-3.6&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Veleta, 11,140 ft: [source](https://www.wikidata.org/wiki/Q1420262). Land 18 miles either side, northwest to southeast.
- Andalusian wall lizard (_Podarcis vaucheri_): half its sightings 312 to 3,625 ft. [Taxon](https://www.inaturalist.org/taxa/73921), [photo](https://www.inaturalist.org/photos/219189887) (CC BY, Daniel Bulnes Roldán), 29 records here that month.
- European serin (_Serinus serinus_): half its sightings 154 to 1,929 ft. [Taxon](https://www.inaturalist.org/taxa/9236), [photo](https://www.inaturalist.org/photos/244806053) (CC BY, Olivier Morel), 15 records here that month.
- Iberian green frog (_Pelophylax perezi_): half its sightings 177 to 1,785 ft. [Taxon](https://www.inaturalist.org/taxa/66331), [photo](https://www.inaturalist.org/photos/129607826) (CC BY, euqirneto), 45 records here that month.
- Grey wagtail (_Motacilla cinerea_): half its sightings 135 to 1,434 ft. [Taxon](https://www.inaturalist.org/taxa/13688), [photo](https://www.inaturalist.org/photos/13034567) (CC BY, Frank Sengpiel), 19 records here that month.
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark), 41 records here that month.
- Blue emperor (_Anax imperator_): half its sightings 148 to 978 ft. [Taxon](https://www.inaturalist.org/taxa/94043), [photo](https://www.inaturalist.org/photos/205761223) (CC BY, Ludivine Lamare), 10 records here that month.

#### More 120: L'Hospitalet de Llobregat (Catalonia, Spain)

- Answer 30 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q15470); [Wikidata item](https://www.wikidata.org/wiki/Q15470). Tiles at the spot 46 ft. The six's own records there: 20 to 102 ft (13 records).
- Spot 41.35889, 2.09917; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=41.35889&lng=2.09917&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Montau, 2,160 ft: [source](https://www.wikidata.org/wiki/Q6904469). Land 13 miles either side, west to east.
- Common hoopoe (_Upupa epops_): half its sightings 69 to 1,286 ft. [Taxon](https://www.inaturalist.org/taxa/20969), [photo](https://www.inaturalist.org/photos/3138588) (CC BY, Nils), 2 records here that month.
- Oleander aphid (_Aphis nerii_): half its sightings 108 to 896 ft. [Taxon](https://www.inaturalist.org/taxa/71154), [photo](https://www.inaturalist.org/photos/13446466) (CC BY, Katja Schulz), 2 records here that month.
- Two-spotted lady beetle (_Adalia bipunctata_): half its sightings 72 to 804 ft. [Taxon](https://www.inaturalist.org/taxa/52506), [photo](https://www.inaturalist.org/photos/63106443) (CC BY, Alexis Tinker-Tsavalas), 2 records here that month.
- Agapanthia suturalis (_Agapanthia suturalis_): half its sightings 59 to 705 ft. [Taxon](https://www.inaturalist.org/taxa/496445), [photo](https://www.inaturalist.org/photos/132827453) (CC BY, Mehdi Chetibi), 2 records here that month.
- Marmalade hover fly (_Episyrphus balteatus_): half its sightings 72 to 676 ft. [Taxon](https://www.inaturalist.org/taxa/52482), [photo](https://www.inaturalist.org/photos/43827195) (CC0, Iain Robson), 3 records here that month.
- Argentine ant (_Linepithema humile_): half its sightings 59 to 545 ft. [Taxon](https://www.inaturalist.org/taxa/68165), [photo](https://www.inaturalist.org/photos/40081268) (CC0, Andy Kleinhesselink), 2 records here that month.

#### More 189: Los Alamitos (California)

- Answer 23 ft (published in feet): [source](https://en.wikipedia.org/wiki/Los_Alamitos%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q948059). Tiles at the spot 26 ft. The six's own records there: 23 to 30 ft (34 records).
- Spot 33.80222, -118.06444; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.80222&lng=-118.06444&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Signal Peak, 1,168 ft: [source](https://www.wikidata.org/wiki/Q7512690). Land 23 miles either side, northwest to southeast.
- Western bluebird (_Sialia mexicana_): half its sightings 197 to 2,756 ft. [Taxon](https://www.inaturalist.org/taxa/12937), [photo](https://www.inaturalist.org/photos/38307578) (CC BY, Daniel Levitis), 7 records here that month.
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark), 10 records here that month.
- Hooded oriole (_Icterus cucullatus_): half its sightings 72 to 1,663 ft. [Taxon](https://www.inaturalist.org/taxa/9319), [photo](https://www.inaturalist.org/photos/13894892) (CC BY, Bill Levine), 3 records here that month.
- California ground squirrel (_Otospermophilus beecheyi_): half its sightings 46 to 1,135 ft. [Taxon](https://www.inaturalist.org/taxa/180007), [photo](https://www.inaturalist.org/photos/27682218) (CC0, Anne Parsons), 6 records here that month.
- Northern house wren (_Troglodytes aedon_): half its sightings 194 to 1,152 ft. [Taxon](https://www.inaturalist.org/taxa/7562), [photo](https://www.inaturalist.org/photos/49842823) (CC BY, Jonathan Eisen), 3 records here that month.
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz), 5 records here that month.

#### More 190: Stanton (California)

- Answer 66 ft (published in feet): [source](https://en.wikipedia.org/wiki/Stanton%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q983849). Tiles at the spot 62 ft. The six's own records there: 56 to 79 ft (16 records).
- Spot 33.8025, -117.99444; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.8025&lng=-117.99444&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Signal Peak, 1,168 ft: [source](https://www.wikidata.org/wiki/Q7512690). Land 20 miles either side, northwest to southeast.
- Mourning cloak (_Nymphalis antiopa_): half its sightings 325 to 2,139 ft. [Taxon](https://www.inaturalist.org/taxa/56832), [photo](https://www.inaturalist.org/photos/549051) (CC BY, Marlo Perdicas), 3 records here that month.
- Valley carpenter bee (_Xylocopa sonorina_): half its sightings 92 to 1,293 ft. [Taxon](https://www.inaturalist.org/taxa/244216), [photo](https://www.inaturalist.org/photos/127317969) (CC BY, Dustin VanOverbeke), 2 records here that month.
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard), 8 records here that month.
- Northern mockingbird (_Mimus polyglottos_): half its sightings 52 to 938 ft. [Taxon](https://www.inaturalist.org/taxa/14886), [photo](https://www.inaturalist.org/photos/1549253) (CC BY, Laura Clark), 4 records here that month.
- Long-bodied cellar spider (_Pholcus phalangioides_): half its sightings 89 to 738 ft. [Taxon](https://www.inaturalist.org/taxa/67328), [photo](https://www.inaturalist.org/photos/1193850) (CC BY, Jon Sullivan), 2 records here that month.
- Dotted paropsine leaf beetle (_Paropsis atomaria_): half its sightings 141 to 732 ft. [Taxon](https://www.inaturalist.org/taxa/489730), [photo](https://www.inaturalist.org/photos/356248235) (CC BY-SA, tobyyy), 2 records here that month.

#### More 194: Steamboat Springs (Colorado)

- Answer 6,730 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q984721); [Wikidata item](https://www.wikidata.org/wiki/Q984721). Tiles at the spot 6,729 ft. The six's own records there: 6,693 to 6,864 ft (35 records).
- Spot 40.47639, -106.82667; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.47639&lng=-106.82667&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Werner, 10,570 ft: [source](https://www.wikidata.org/wiki/Q6924549). Land 6 miles either side, west to east.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon), 3 records here that month.
- Rufous hummingbird (_Selasphorus rufus_): half its sightings 164 to 5,039 ft. [Taxon](https://www.inaturalist.org/taxa/6363), [photo](https://www.inaturalist.org/photos/100430435) (CC BY, Christopher Zacharias), 2 records here that month.
- Western terrestrial garter snake (_Thamnophis elegans_): half its sightings 1,276 to 5,643 ft. [Taxon](https://www.inaturalist.org/taxa/28398), [photo](https://www.inaturalist.org/photos/48379) (CC0, no rights reserved), 3 records here that month.
- Transverse lady beetle (_Coccinella transversoguttata_): half its sightings 3,612 to 7,677 ft. [Taxon](https://www.inaturalist.org/taxa/128994), [photo](https://www.inaturalist.org/photos/539979570) (CC BY, Whitney Brook Matson), 3 records here that month.
- Black-billed magpie (_Pica hudsonia_): half its sightings 2,178 to 6,109 ft. [Taxon](https://www.inaturalist.org/taxa/143853), [photo](https://www.inaturalist.org/photos/209864875) (CC BY, Bob Virag), 13 records here that month.
- American black bear (_Ursus americanus_): half its sightings 581 to 3,658 ft. [Taxon](https://www.inaturalist.org/taxa/41638), [photo](https://www.inaturalist.org/photos/184578489) (CC BY, Jay Pruett), 11 records here that month.

#### More 199: William Rust Summit (California)

- Answer 1,004 ft (published in feet): [source](https://www.wikidata.org/wiki/Q8017869); [Wikidata item](https://www.wikidata.org/wiki/Q8017869). Tiles at the spot 981 ft. The six's own records there: 141 to 830 ft (70 records).
- Spot 37.9263, -122.291; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.9263&lng=-122.291&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Grizzly Peak, 1,758 ft: [source](https://www.wikidata.org/wiki/Q5609806). Land 6 miles either side, northwest to southeast.
- Lesser goldfinch (_Spinus psaltria_): half its sightings 295 to 4,524 ft. [Taxon](https://www.inaturalist.org/taxa/145308), [photo](https://www.inaturalist.org/photos/21340688) (CC BY, Laura Clark), 10 records here that month.
- Vivid dancer (_Argia vivida_): half its sightings 335 to 2,343 ft. [Taxon](https://www.inaturalist.org/taxa/56240), [photo](https://www.inaturalist.org/photos/29873503) (CC BY, Bill Levine), 14 records here that month.
- Johnson's jumping spider (_Phidippus johnsoni_): half its sightings 125 to 1,647 ft. [Taxon](https://www.inaturalist.org/taxa/58421), [photo](https://www.inaturalist.org/photos/302576633) (CC BY, Hannah Hickli), 17 records here that month.
- Pipevine swallowtail (_Battus philenor_): half its sightings 354 to 1,473 ft. [Taxon](https://www.inaturalist.org/taxa/49972), [photo](https://www.inaturalist.org/photos/1684704) (CC BY, Laura Clark), 11 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 9 records here that month.
- Goldenrod crab spider (_Misumena vatia_): half its sightings 226 to 873 ft. [Taxon](https://www.inaturalist.org/taxa/55746), [photo](https://www.inaturalist.org/photos/7969385) (CC BY, Morgan Jackson), 9 records here that month.

#### More 201: Arden-Arcade (California)

- Answer 56 ft (published in feet): [source](https://www.wikidata.org/wiki/Q638819); [Wikidata item](https://www.wikidata.org/wiki/Q638819). Tiles at the spot 62 ft. The six's own records there: 52 to 69 ft (15 records).
- Spot 38.60515, -121.37975; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.60515&lng=-121.37975&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Carpenter Hill, 831 ft: [source](https://www.wikidata.org/wiki/Q5045711). Land 18 miles either side, west to east.
- Black phoebe (_Sayornis nigricans_): half its sightings 92 to 2,316 ft. [Taxon](https://www.inaturalist.org/taxa/17013), [photo](https://www.inaturalist.org/photos/18408540) (CC0, Andy Kleinhesselink), 2 records here that month.
- California scrub-jay (_Aphelocoma californica_): half its sightings 95 to 1,089 ft. [Taxon](https://www.inaturalist.org/taxa/506118), [photo](https://www.inaturalist.org/photos/13034123) (CC0, Andy Kleinhesselink), 3 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 3 records here that month.
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson), 2 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 3 records here that month.
- American crow (_Corvus brachyrhynchos_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/8021), [photo](https://www.inaturalist.org/photos/1554528) (CC BY, Laura Clark), 2 records here that month.

#### More 209: Rosemont (California)

- Answer 49 ft (published in feet): [source](https://en.wikipedia.org/wiki/Rosemont%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q973717). Tiles at the spot 59 ft. The six's own records there: 56 to 62 ft (145 records).
- Spot 38.5494, -121.356; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.5494&lng=-121.356&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Carpenter Hill, 831 ft: [source](https://www.wikidata.org/wiki/Q5045711). Land 18 miles either side, southwest to northeast.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 14 records here that month.
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark), 20 records here that month.
- California scrub-jay (_Aphelocoma californica_): half its sightings 95 to 1,089 ft. [Taxon](https://www.inaturalist.org/taxa/506118), [photo](https://www.inaturalist.org/photos/13034123) (CC0, Andy Kleinhesselink), 24 records here that month.
- Marbled cellar spider (_Holocnemus pluchei_): half its sightings 148 to 896 ft. [Taxon](https://www.inaturalist.org/taxa/211210), [photo](https://www.inaturalist.org/photos/44789502) (CC BY, Jonathan Tollin), 32 records here that month.
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark), 45 records here that month.
- American five-spotted lady beetle (_Hippodamia quinquesignata_): half its sightings 10 to 548 ft. [Taxon](https://www.inaturalist.org/taxa/221380), [photo](https://www.inaturalist.org/photos/66211230) (CC BY, Adam J. Searcy), 10 records here that month.

#### More 215: Nederland (Colorado)

- Answer 8,235 ft (published in feet): [source](https://en.wikipedia.org/wiki/Nederland%2C_Colorado); [Wikidata item](https://www.wikidata.org/wiki/Q1010528). Tiles at the spot 8,245 ft. The six's own records there: 8,212 to 8,707 ft (23 records).
- Spot 39.96194, -105.51056; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.96194&lng=-105.51056&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point North Arapaho Peak, 13,508 ft: [source](https://www.wikidata.org/wiki/Q7053957). Land 10 miles either side, northwest to southeast.
- American dipper (_Cinclus mexicanus_): half its sightings 646 to 6,184 ft. [Taxon](https://www.inaturalist.org/taxa/7643), [photo](https://www.inaturalist.org/photos/247681814) (CC BY, Jared Shorma), 2 records here that month.
- Queen Alexandra’s sulphur (_Colias alexandra_): half its sightings 4,163 to 8,622 ft. [Taxon](https://www.inaturalist.org/taxa/209721), [photo](https://www.inaturalist.org/photos/139670681) (CC0, Robbie Hannawacker), 4 records here that month.
- Mountain chickadee (_Poecile gambeli_): half its sightings 4,298 to 8,035 ft. [Taxon](https://www.inaturalist.org/taxa/144816), [photo](https://www.inaturalist.org/photos/51360603) (CC BY, Dan Johnson), 3 records here that month.
- Thicket hairstreak (_Callophrys spinetorum_): half its sightings 4,708 to 7,740 ft. [Taxon](https://www.inaturalist.org/taxa/59144), [photo](https://www.inaturalist.org/photos/216547141) (CC BY, Ben Smith), 4 records here that month.
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers), 4 records here that month.
- Fremont's squirrel (_Tamiasciurus fremonti_): half its sightings 8,005 to 9,619 ft. [Taxon](https://www.inaturalist.org/taxa/900236), [photo](https://www.inaturalist.org/photos/100716384) (CC BY, Bob Walker), 6 records here that month.

#### More 220: Fruitridge Pocket (California)

- Answer 33 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5506466); [Wikidata item](https://www.wikidata.org/wiki/Q5506466). Tiles at the spot 33 ft. The six's own records there: 26 to 36 ft (19 records).
- Spot 38.5325, -121.456; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.5325&lng=-121.456&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 24 miles either side, southwest to northeast.
- Swainson's hawk (_Buteo swainsoni_): half its sightings 591 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/5196), [photo](https://www.inaturalist.org/photos/10767538) (CC BY, Charles Swift), 3 records here that month.
- Black-tailed bumble bee (_Bombus melanopygus_): half its sightings 98 to 1,220 ft. [Taxon](https://www.inaturalist.org/taxa/130222), [photo](https://www.inaturalist.org/photos/3365708) (CC BY, John Hibbard), 3 records here that month.
- Anna's hummingbird (_Calypte anna_): half its sightings 69 to 1,017 ft. [Taxon](https://www.inaturalist.org/taxa/6317), [photo](https://www.inaturalist.org/photos/42179513) (CC BY, Jonathan Eisen), 3 records here that month.
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson), 4 records here that month.
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark), 4 records here that month.
- American crow (_Corvus brachyrhynchos_): half its sightings 36 to 643 ft. [Taxon](https://www.inaturalist.org/taxa/8021), [photo](https://www.inaturalist.org/photos/1554528) (CC BY, Laura Clark), 2 records here that month.

#### More 229: Fremont (California)

- Answer 56 ft (published in feet): [source](https://en.wikipedia.org/wiki/Fremont%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q49220). Tiles at the spot 56 ft. The six's own records there: 46 to 59 ft (25 records).
- Spot 37.54861, -121.98833; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.54861&lng=-121.98833&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Allison, 2,664 ft: [source](https://www.wikidata.org/wiki/Q6919369). Land 9 miles either side, northwest to southeast.
- Western bluebird (_Sialia mexicana_): half its sightings 197 to 2,756 ft. [Taxon](https://www.inaturalist.org/taxa/12937), [photo](https://www.inaturalist.org/photos/38307578) (CC BY, Daniel Levitis), 3 records here that month.
- Dark-eyed junco (_Junco hyemalis_): half its sightings 194 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/10094), [photo](https://www.inaturalist.org/photos/1578798) (CC BY, Laura Clark), 3 records here that month.
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas), 7 records here that month.
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark), 3 records here that month.
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark), 6 records here that month.
- Noble false widow (_Steatoda nobilis_): half its sightings 89 to 384 ft. [Taxon](https://www.inaturalist.org/taxa/366894), [photo](https://www.inaturalist.org/photos/10880398) (CC BY, Bob Miller), 3 records here that month.

#### More 238: Santa Barbara (California)

- Answer 49 ft (published in feet): [source](https://www.wikidata.org/wiki/Q159288); [Wikidata item](https://www.wikidata.org/wiki/Q159288). Tiles at the spot 118 ft. The six's own records there: 49 to 354 ft (65 records).
- Spot 34.42583, -119.71417; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.42583&lng=-119.71417&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Little Pine Mountain, 4,462 ft: [source](https://www.wikidata.org/wiki/Q18154622). Land 14 miles either side, north to south.
- Band-tailed pigeon (_Patagioenas fasciata_): half its sightings 335 to 5,623 ft. [Taxon](https://www.inaturalist.org/taxa/3108), [photo](https://www.inaturalist.org/photos/29596420) (CC0, Anne Parsons), 10 records here that month.
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard), 12 records here that month.
- California scrub-jay (_Aphelocoma californica_): half its sightings 95 to 1,089 ft. [Taxon](https://www.inaturalist.org/taxa/506118), [photo](https://www.inaturalist.org/photos/13034123) (CC0, Andy Kleinhesselink), 13 records here that month.
- Asian lady beetle (_Harmonia axyridis_): half its sightings 144 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/48484), [photo](https://www.inaturalist.org/photos/6652658) (CC BY, treehugger571), 8 records here that month.
- Red-shouldered hawk (_Buteo lineatus_): half its sightings 82 to 705 ft. [Taxon](https://www.inaturalist.org/taxa/5206), [photo](https://www.inaturalist.org/photos/12365891) (CC BY, Laura Clark), 10 records here that month.
- Steelblue lady beetle (_Halmus chalybeus_): half its sightings 59 to 289 ft. [Taxon](https://www.inaturalist.org/taxa/244625), [photo](https://www.inaturalist.org/photos/1187523) (CC BY, James Niland), 12 records here that month.

#### More 249: Mount Bielawski (California)

- Answer 3,234 ft (published in feet): [source](https://www.wikidata.org/wiki/Q6919722); [Wikidata item](https://www.wikidata.org/wiki/Q6919722). Tiles at the spot 3,232 ft. The six's own records there: 2,671 to 3,038 ft (43 records).
- Spot 37.2236, -122.093; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.2236&lng=-122.093&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Thayer, 3,479 ft: [source](https://www.wikidata.org/wiki/Q6924091). Land 12 miles either side, northwest to southeast.
- Steller's jay (_Cyanocitta stelleri_): half its sightings 292 to 6,247 ft. [Taxon](https://www.inaturalist.org/taxa/8234), [photo](https://www.inaturalist.org/photos/42731844) (CC0, no rights reserved, uploaded by Zoltán Stekkelpak), 5 records here that month.
- Merriam's chipmunk (_Neotamias merriami_): half its sightings 682 to 5,043 ft. [Taxon](https://www.inaturalist.org/taxa/197810), [photo](https://www.inaturalist.org/photos/99400809) (CC0, Anne Parsons), 7 records here that month.
- California tortoiseshell (_Nymphalis californica_): half its sightings 1,217 to 5,210 ft. [Taxon](https://www.inaturalist.org/taxa/49920), [photo](https://www.inaturalist.org/photos/39964462) (CC0, Andy Kleinhesselink), 9 records here that month.
- Convergent lady beetle (_Hippodamia convergens_): half its sightings 404 to 3,629 ft. [Taxon](https://www.inaturalist.org/taxa/48987), [photo](https://www.inaturalist.org/photos/4548592) (CC BY, Franco Folini), 5 records here that month.
- Propertius duskywing (_Erynnis propertius_): half its sightings 807 to 3,950 ft. [Taxon](https://www.inaturalist.org/taxa/59187), [photo](https://www.inaturalist.org/photos/64245430) (CC BY, Ryan Elliott), 6 records here that month.
- Variable checkerspot (_Euphydryas chalcedona_): half its sightings 705 to 2,264 ft. [Taxon](https://www.inaturalist.org/taxa/50892), [photo](https://www.inaturalist.org/photos/923989) (CC BY, John Hibbard), 11 records here that month.

#### More 269: Poon Hill (Gandaki Province, Nepal)

- Answer 10,530 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q29015634); [Wikidata item](https://www.wikidata.org/wiki/Q29015634). Tiles at the spot 10,472 ft. The six's own records there: 9,403 to 10,407 ft (11 records).
- Spot 28.40004, 83.68954; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=28.40004&lng=83.68954&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Annapurna South, 23,680 ft: [source](https://www.wikidata.org/wiki/Q20190791). Land 13 miles either side, southwest to northeast.
- Nepal sacred langur (_Semnopithecus schistaceus_): half its sightings 1,788 to 8,061 ft. [Taxon](https://www.inaturalist.org/taxa/1070741), [photo](https://www.inaturalist.org/photos/251657770) (CC BY, Jagdish Singh Negi).
- Yellow-bellied fairy-fantail (_Chelidorhynx hypoxanthus_): half its sightings 3,041 to 8,786 ft. [Taxon](https://www.inaturalist.org/taxa/793144), [photo](https://www.inaturalist.org/photos/634482929) (CC BY, Dan Vickers).
- Pink-browed rosefinch (_Carpodacus rodochroa_): half its sightings 5,594 to 9,961 ft. [Taxon](https://www.inaturalist.org/taxa/72614), [photo](https://www.inaturalist.org/photos/180945298) (CC BY, Ramnarayan K).
- Chestnut-tailed minla (_Actinodura strigula_): half its sightings 6,617 to 9,039 ft. [Taxon](https://www.inaturalist.org/taxa/339877), [photo](https://www.inaturalist.org/photos/623567020) (CC BY, Dan Vickers).
- Rufous-vented tit (_Periparus rubidiventris_): half its sightings 9,790 to 12,001 ft. [Taxon](https://www.inaturalist.org/taxa/144825), [photo](https://www.inaturalist.org/photos/523899960) (CC0, Paul Bernstorff Ehrman).
- Large-billed crow (_Corvus macrorhynchos_): half its sightings 52 to 1,332 ft. [Taxon](https://www.inaturalist.org/taxa/8026), [photo](https://www.inaturalist.org/photos/74644451) (CC BY, renjus box).

#### More 271: Mount Washburn (Yellowstone National Park, Wyoming)

- Answer 10,240 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1431845); [Wikidata item](https://www.wikidata.org/wiki/Q1431845). Tiles at the spot 10,187 ft. The six's own records there: 8,894 to 10,075 ft (22 records).
- Spot 44.7975, -110.43333; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=44.7975&lng=-110.43333&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Abiathar Peak, 10,928 ft: [source](https://www.wikidata.org/wiki/Q4667554). Land 27 miles either side, southwest to northeast.
- Mountain goat (_Oreamnos americanus_): half its sightings 3,327 to 10,420 ft. [Taxon](https://www.inaturalist.org/taxa/42414), [photo](https://www.inaturalist.org/photos/21508390) (CC BY, Ross Donihue).
- Chryxus Arctic (_Oeneis chryxus_): half its sightings 2,703 to 7,995 ft. [Taxon](https://www.inaturalist.org/taxa/117369), [photo](https://www.inaturalist.org/photos/293129443) (CC0, Robbie Hannawacker).
- Dusky grouse (_Dendragapus obscurus_): half its sightings 4,603 to 9,226 ft. [Taxon](https://www.inaturalist.org/taxa/1241), [photo](https://www.inaturalist.org/photos/467250758) (CC BY, Dan Vickers).
- Clark's nutcracker (_Nucifraga columbiana_): half its sightings 5,052 to 8,586 ft. [Taxon](https://www.inaturalist.org/taxa/8520), [photo](https://www.inaturalist.org/photos/1629081) (CC BY-SA, Mike's Birds).
- Colorado alpine (_Erebia callias_): half its sightings 9,091 to 11,932 ft. [Taxon](https://www.inaturalist.org/taxa/142956), [photo](https://www.inaturalist.org/photos/56938000) (CC BY-SA, Robert Webster).
- Mead's sulphur (_Colias meadii_): half its sightings 10,778 to 12,142 ft. [Taxon](https://www.inaturalist.org/taxa/142775), [photo](https://www.inaturalist.org/photos/56936759) (CC BY-SA, Robert Webster).

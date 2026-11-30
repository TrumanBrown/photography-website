# How high: the rounds (data report)

Built 2026-11-29 by `scripts/build-how-high.mjs` from the spots in
`scripts/how-high-spots.json`, which `scripts/how-high-spots.mjs` found.

## Counts

- Daily rotation: 120 spots from 2026-11-28, so 120 days before a repeat, 11 of them above 10,000 ft. The first 15 are the launch set, unchanged but for photos and high point labels.
- More spots: 174, 16 of them above 10,000 ft, never used by the daily rotation, so 17 days of ten before a keen player meets a repeat. It stays hidden until it holds 400.
- 294 spots in 32 countries. 59 daily and 139 More spots in the US. 883 species, each with one band and one photo everywhere it's used.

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
| 0 to 99 ft          | 30    |
| 100 to 1,999 ft     | 43    |
| 2,000 to 4,999 ft   | 34    |
| 5,000 to 7,999 ft   | 37    |
| 8,000 to 10,999 ft  | 20    |
| 11,000 to 13,999 ft | 9     |
| 14,000 ft and up    | 1     |

## Sources

- Spots: Wikidata (CC0) places with a published height (P2044) and an English Wikipedia article: towns and villages, lakes and reservoirs, mountain passes, summits, gardens, observatories, hot springs, huts and ruins.
- Heights: AWS Terrain Tiles (terrarium, zoom 14 at the spot, zoom 13 for the land, zoom 10 for species records).
- Animals: iNaturalist research-grade records. The launch set and the first six More spots came through its API, the rest from iNaturalist's own open-data release (the 2026-11-27 copy in DuckDB): one scan for every record within 2 km of each queued spot, and a random 200 of each species' records worldwide for its band. Names and lead photos still came from the API, thirty taxa a request.
- Regions: Wikidata's current claims, checked against Natural Earth's states and provinces (1:10m) at the pin.
- Photos: iNaturalist's open-data bucket, CC0, CC BY or CC BY-SA.
- Feet figures: Wikidata claims in feet, US Wikipedia infoboxes that agree with Wikidata within 5 m, and three by hand: Mount Rainier 14,410 ft (National Park Service), Pikes Peak 14,115 ft (Forest Service), Telescope Peak 11,049 ft (National Park Service).

## What the automatic checks turned down

The finder started from 128,352 Wikidata places, kept 25,117 in busy iNaturalist cells whose tiles roughly agreed with their published height, and looked for a high point round 4,763 of them. The builder then turned down 799 spots:

- fewer than four of the six bands point near the answer: 276
- fewer than six animals with two records in the busiest month: 260
- published height more than 50 m from the tiles: 211
- the six's own records sit well above or below the spot: 39
- the high point's published height and the tiles disagree by more than 120 m: 6
- no records within 2 km in the local copy: 6
- no usable photo: 1

Every check runs on every build, for every round but the launch set: the published height within 50 m of the tiles, a published 0 refused where the tiles say more than 15 m, the high point within 120 m of the tiles, at least six animals, at least four of the six bands within half their width (and 350 m) of the answer, the spot within 120 m of the middle 80% of the six's own records round it, no species whose shown name carries a word of the spot's name or region, no two spots within 5 km, the two sets sharing no spot, the region's country where the pin is (within 3 km on a border) and its state not one Natural Earth puts only in another country, and the high point label on the highest land the line draws (within 100 ft, or the nearest named summit within 2 km of the top, or no label). The tests check the built sets again.

## Photos

1324 photos looked at by eye and passed, and 736 turned down in all (with why) in `src/lib/hobbies/how-high-photos.json`. Each photo was seen on a numbered contact sheet (30 to a sheet) and its four corners at the medium copy's own size, where a name or a web address sits, with Tesseract OCR on its top and bottom fifths as a pointer.

## Known weak spots

- More spots holds 174 of the 400 it needs before it shows (`moreReady`), 16 of them above 10,000 ft. The test wants more than 8% of every set of 50 or more above 10,000 ft, so high rounds set the pace: each new batch can only add about eleven low rounds per high one.
- Answers sit within the builder's 50 m of the tiles at the pin, but 34 daily answers are more than 50 ft from the tiles there and 8 more than 120 ft (the 2026-11-29 audit: Punta Marguareis, Grazalema, Brian Head, Centennial, Montpellier, Mount Rushmore, Boerne, Romagnese). Only Grazalema and Punta Marguareis fall outside the 150 ft full-score window. A city's published height (Tokyo's 20 ft, Lahaina's 3 ft) often describes a different point than the pin.
- Bands for migratory birds lean low where winter feeder records outnumber breeding ones: dark-eyed junco, pine siskin and black-headed grosbeak. The yellow-billed pintail at Lake Tragadero (11,350 ft) has a band of 30 to 2,140 ft, true to its records but a heavy decoy.
- Fifteen rounds have no high point label: their line rises past the listed summit to land with no named summit within 2 km of its top (Machu Picchu, Monteverde, Grand Canyon Village, Canberra, Conococha Lake and ten more). The land they draw is unchanged.
- Names with "Pass" or "Col" stay, by Truman's call: a pass says mountain, not how high. So do species names with "mountain" or "alpine" in them.
- The daily set's new rounds add no spot below sea level and none above 13,290 ft. It reaches both ends only through the launch rounds (Furnace Creek, Pikes Peak).
- Regions are checked against Natural Earth's states and provinces at the pin. Border summits are where Wikidata's claims go wrong (Fellhorn read "Vorarlberg, Germany"). Eleven more such spots wait in the queue and are left out until fixed.
- US feet figures come from a Wikidata claim in feet, or the English Wikipedia infobox when it agrees with Wikidata within 5 m. Only Mount Rainier (14,410 ft), Pikes Peak (14,115 ft) and Telescope Peak (11,049 ft) were set by hand from the agency's page.
- OCR is only a pointer: at a confidence low enough to catch faint watermarks it reads texture as words in about half the photos, so every photo's four corners were looked at by eye instead.

## Audit sample

Forty rounds drawn at random (seed 20261128) from the new daily rounds and More spots, each with its sources.

#### Daily 18: Melbourne (Victoria, Australia)

- Answer 100 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q3141); [Wikidata item](https://www.wikidata.org/wiki/Q3141). Tiles at the spot 89 ft. The six's own records there: 39 to 180 ft (200 records).
- Spot -37.81417, 144.96306; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-37.81417&lng=144.96306&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Doncaster Hill, 390 ft: [source](https://www.wikidata.org/wiki/Q5295502). Land 11 miles either side, west to east.
- Pied currawong (_Strepera graculina_): half its sightings 95 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/8423), [photo](https://www.inaturalist.org/photos/289217058) (CC BY, Grady Duffy).
- Australian painted lady (_Vanessa kershawi_): half its sightings 174 to 1,253 ft. [Taxon](https://www.inaturalist.org/taxa/197077), [photo](https://www.inaturalist.org/photos/48725602) (CC BY, Jacqui Geux).
- Red wattlebird (_Anthochaera carunculata_): half its sightings 59 to 820 ft. [Taxon](https://www.inaturalist.org/taxa/12622), [photo](https://www.inaturalist.org/photos/306369713) (CC BY, Svend Hansen).
- Australian wood duck (_Chenonetta jubata_): half its sightings 72 to 646 ft. [Taxon](https://www.inaturalist.org/taxa/7176), [photo](https://www.inaturalist.org/photos/90083208) (CC0, no rights reserved).
- Magpie-lark (_Grallina cyanoleuca_): half its sightings 39 to 571 ft. [Taxon](https://www.inaturalist.org/taxa/8583), [photo](https://www.inaturalist.org/photos/327577276) (CC BY, Thomas Jaeger).
- Pacific black duck (_Anas superciliosa_): half its sightings 36 to 413 ft. [Taxon](https://www.inaturalist.org/taxa/6987), [photo](https://www.inaturalist.org/photos/84477371) (CC BY, Tim).

#### Daily 28: Tucson (Arizona)

- Answer 2,389 ft (published in feet): [source](https://en.wikipedia.org/wiki/Tucson%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q18575). Tiles at the spot 2,490 ft. The six's own records there: 2,487 to 2,493 ft (241 records).
- Spot 32.22167, -110.92639; March; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.22167&lng=-110.92639&radius=2&month=3&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Thimble Peak, 5,323 ft: [source](https://www.wikidata.org/wiki/Q7784201). Land 14 miles either side, southwest to northeast.
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark).
- Rock squirrel (_Otospermophilus variegatus_): half its sightings 2,152 to 5,636 ft. [Taxon](https://www.inaturalist.org/taxa/180008), [photo](https://www.inaturalist.org/photos/26845744) (CC BY, Clifton Ladd, C.W.B.).
- American coot (_Fulica americana_): half its sightings 43 to 2,503 ft. [Taxon](https://www.inaturalist.org/taxa/473), [photo](https://www.inaturalist.org/photos/690792) (CC BY, Ken-ichi Ueda).
- Desert spiny lizard (_Sceloporus magister_): half its sightings 1,811 to 3,812 ft. [Taxon](https://www.inaturalist.org/taxa/1673443), [photo](https://www.inaturalist.org/photos/680045662) (CC BY, Cristhian Mace).
- American wigeon (_Mareca americana_): half its sightings 23 to 1,686 ft. [Taxon](https://www.inaturalist.org/taxa/485176), [photo](https://www.inaturalist.org/photos/3240797) (CC BY, Laura Clark).
- Ring-necked duck (_Aythya collaris_): half its sightings 98 to 1,302 ft. [Taxon](https://www.inaturalist.org/taxa/7044), [photo](https://www.inaturalist.org/photos/108773955) (CC BY, Daniel Levitis).

#### Daily 36: Palo Alto (California)

- Answer 30 ft (published in feet): [source](https://www.wikidata.org/wiki/Q47265); [Wikidata item](https://www.wikidata.org/wiki/Q47265). Tiles at the spot 62 ft. The six's own records there: 36 to 79 ft (229 records).
- Spot 37.44444, -122.16; October; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.44444&lng=-122.16&radius=2&month=10&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Black Mountain, 2,812 ft: [source](https://www.wikidata.org/wiki/Q4921338). Land 11 miles either side, north to south.
- Acorn woodpecker (_Melanerpes formicivorus_): half its sightings 430 to 4,836 ft. [Taxon](https://www.inaturalist.org/taxa/18209), [photo](https://www.inaturalist.org/photos/3085) (CC BY, Dmitry Mozzherin).
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard).
- Dark-eyed junco (_Junco hyemalis_): half its sightings 194 to 1,312 ft. [Taxon](https://www.inaturalist.org/taxa/10094), [photo](https://www.inaturalist.org/photos/1578798) (CC BY, Laura Clark).
- Bold jumping spider (_Phidippus audax_): half its sightings 230 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/53809), [photo](https://www.inaturalist.org/photos/9256939) (CC0, Andy Wilson).
- Large milkweed bug (_Oncopeltus fasciatus_): half its sightings 177 to 863 ft. [Taxon](https://www.inaturalist.org/taxa/55556), [photo](https://www.inaturalist.org/photos/5873797) (CC BY, Katja Schulz).
- Eastern gray squirrel (_Sciurus carolinensis_): half its sightings 118 to 663 ft. [Taxon](https://www.inaturalist.org/taxa/46017), [photo](https://www.inaturalist.org/photos/22144449) (CC BY-SA, Diliff).

#### Daily 46: Porto (Porto District, Portugal)

- Answer 340 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q36433); [Wikidata item](https://www.wikidata.org/wiki/Q36433). Tiles at the spot 308 ft. The six's own records there: 164 to 466 ft (54 records).
- Spot 41.15, -8.61083; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=41.15&lng=-8.61083&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Serra das Flores, 1,040 ft: [source](https://www.wikidata.org/wiki/Q31798349). Land 12 miles either side, northwest to southeast.
- Coal tit (_Periparus ater_): half its sightings 364 to 2,126 ft. [Taxon](https://www.inaturalist.org/taxa/144823), [photo](https://www.inaturalist.org/photos/436734934) (CC BY, Luiz Lapa).
- Eurasian blackbird (_Turdus merula_): half its sightings 89 to 850 ft. [Taxon](https://www.inaturalist.org/taxa/12716), [photo](https://www.inaturalist.org/photos/356885346) (CC BY, Luiz Lapa).
- Garden snail (_Cornu aspersum_): half its sightings 75 to 748 ft. [Taxon](https://www.inaturalist.org/taxa/480298), [photo](https://www.inaturalist.org/photos/6146007) (CC BY, Katja Schulz).
- Muscovy duck (_Cairina moschata_): half its sightings 36 to 614 ft. [Taxon](https://www.inaturalist.org/taxa/7120), [photo](https://www.inaturalist.org/photos/54389963) (CC BY-SA, Bernard DUPONT).
- White wagtail (_Motacilla alba_): half its sightings 89 to 607 ft. [Taxon](https://www.inaturalist.org/taxa/13695), [photo](https://www.inaturalist.org/photos/5567613) (CC BY, katunchik).
- Thick-legged flower beetle (_Oedemera nobilis_): half its sightings 82 to 518 ft. [Taxon](https://www.inaturalist.org/taxa/61844), [photo](https://www.inaturalist.org/photos/40135997) (CC0, Damiano Oldoni).

#### Daily 51: Conococha Lake (Áncash Department, Peru)

- Answer 13,290 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q1800526); [Wikidata item](https://www.wikidata.org/wiki/Q1800526). Tiles at the spot 13,189 ft. The six's own records there: 13,189 to 13,189 ft (38 records).
- Spot -10.12778, -77.28333; December; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-10.12778&lng=-77.28333&radius=2&month=12&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- No high point label: no named summit stands at the line's top. Land 15 miles either side, south to north.
- Chilean flamingo (_Phoenicopterus chilensis_): half its sightings 13 to 12,546 ft. [Taxon](https://www.inaturalist.org/taxa/4258), [photo](https://www.inaturalist.org/photos/116916109) (CC0, Ruth Gutiérrez Oliveros).
- Crested duck (_Lophonetta specularioides_): half its sightings 20 to 12,362 ft. [Taxon](https://www.inaturalist.org/taxa/72994), [photo](https://www.inaturalist.org/photos/474436933) (CC BY, Martín Acosta Albarracín).
- Ash-breasted Sierra-finch (_Geospizopsis plebejus_): half its sightings 9,606 to 13,396 ft. [Taxon](https://www.inaturalist.org/taxa/558576), [photo](https://www.inaturalist.org/photos/365597987) (CC BY, capacoscar).
- Cream-winged cinclodes (_Cinclodes albiventris_): half its sightings 10,961 to 13,832 ft. [Taxon](https://www.inaturalist.org/taxa/72676), [photo](https://www.inaturalist.org/photos/196989861) (CC0, Hugo Hulsberg).
- Giant coot (_Fulica gigantea_): half its sightings 12,762 to 14,895 ft. [Taxon](https://www.inaturalist.org/taxa/489), [photo](https://www.inaturalist.org/photos/386916224) (CC BY, capacoscar).
- Puna teal (_Spatula puna_): half its sightings 11,450 to 13,386 ft. [Taxon](https://www.inaturalist.org/taxa/558432), [photo](https://www.inaturalist.org/photos/244554243) (CC BY, Nicolas Olejnik).

#### Daily 55: Socoroma (Arica y Parinacota Region, Chile)

- Answer 10,040 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q7553059); [Wikidata item](https://www.wikidata.org/wiki/Q7553059). Tiles at the spot 10,135 ft. The six's own records there: 10,046 to 10,154 ft (14 records).
- Spot -18.2636, -69.6023; March; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-18.2636&lng=-69.6023&radius=2&month=3&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Taapaca, 19,230 ft: [source](https://www.wikidata.org/wiki/Q931485). Land 14 miles either side, southwest to northeast.
- Mourning Sierra-finch (_Rhopospina fruticeti_): half its sightings 531 to 8,166 ft. [Taxon](https://www.inaturalist.org/taxa/979888), [photo](https://www.inaturalist.org/photos/333842526) (CC BY, Gabriela Cartes).
- Band-tailed seedeater (_Catamenia analis_): half its sightings 2,979 to 9,902 ft. [Taxon](https://www.inaturalist.org/taxa/10541), [photo](https://www.inaturalist.org/photos/620741937) (CC BY, capacoscar).
- Chiguanco thrush (_Turdus chiguanco_): half its sightings 3,652 to 9,449 ft. [Taxon](https://www.inaturalist.org/taxa/12780), [photo](https://www.inaturalist.org/photos/174613038) (CC BY, Esteban Poveda).
- Mountain parakeet (_Psilopsiagon aurifrons_): half its sightings 6,969 to 12,057 ft. [Taxon](https://www.inaturalist.org/taxa/73296), [photo](https://www.inaturalist.org/photos/50860121) (CC BY, Darío De la Fuente).
- Greenish yellow-finch (_Sicalis olivascens_): half its sightings 9,177 to 12,083 ft. [Taxon](https://www.inaturalist.org/taxa/9874), [photo](https://www.inaturalist.org/photos/312304449) (CC BY, CATALINA ALEJANDRA HERMOSILLA OSSANDON).
- Sparkling violetear (_Colibri coruscans_): half its sightings 7,257 to 9,662 ft. [Taxon](https://www.inaturalist.org/taxa/6072), [photo](https://www.inaturalist.org/photos/414286183) (CC BY, Esteban Poveda).

#### Daily 56: El Paso (Texas)

- Answer 3,740 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q16562); [Wikidata item](https://www.wikidata.org/wiki/Q16562). Tiles at the spot 3,720 ft. The six's own records there: 3,825 to 3,862 ft (247 records).
- Spot 31.75917, -106.48861; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=31.75917&lng=-106.48861&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point North Franklin Mountain, 7,192 ft: [source](https://www.wikidata.org/wiki/Q7055443). Land 12 miles either side, north to south.
- Texan crescent (_Anthanassa texana_): half its sightings 709 to 5,440 ft. [Taxon](https://www.inaturalist.org/taxa/132339), [photo](https://www.inaturalist.org/photos/22866455) (CC BY, Adriana Nelly Correa Sandoval).
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark).
- Common side-blotched lizard (_Uta stansburiana_): half its sightings 814 to 3,881 ft. [Taxon](https://www.inaturalist.org/taxa/36094), [photo](https://www.inaturalist.org/photos/484395442) (CC BY, William Walker).
- Checkered white (_Pontia protodice_): half its sightings 541 to 3,415 ft. [Taxon](https://www.inaturalist.org/taxa/59119), [photo](https://www.inaturalist.org/photos/14670377) (CC BY, Lisa Winnett-Pequeno).
- Two-tailed swallowtail (_Papilio multicaudata_): half its sightings 4,262 to 7,037 ft. [Taxon](https://www.inaturalist.org/taxa/68263), [photo](https://www.inaturalist.org/photos/139662065) (CC0, Robbie Hannawacker).
- Great-tailed grackle (_Quiscalus mexicanus_): half its sightings 52 to 2,359 ft. [Taxon](https://www.inaturalist.org/taxa/9607), [photo](https://www.inaturalist.org/photos/216292658) (CC BY, Anthony Batista).

#### Daily 57: Fort Collins (Colorado)

- Answer 4,997 ft (published in feet): [source](https://en.wikipedia.org/wiki/Fort_Collins%2C_Colorado); [Wikidata item](https://www.wikidata.org/wiki/Q490732). Tiles at the spot 5,010 ft. The six's own records there: 4,990 to 5,010 ft (187 records).
- Spot 40.56667, -105.08333; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.56667&lng=-105.08333&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Horsetooth Mountain, 7,259 ft: [source](https://www.wikidata.org/wiki/Q8518702). Land 8 miles either side, west to east.
- Woodhouse's toad (_Anaxyrus woodhousii_): half its sightings 1,263 to 4,728 ft. [Taxon](https://www.inaturalist.org/taxa/64989), [photo](https://www.inaturalist.org/photos/11915662) (CC BY, Katja Schulz).
- Hunt's bumble bee (_Bombus huntii_): half its sightings 2,808 to 6,240 ft. [Taxon](https://www.inaturalist.org/taxa/154043), [photo](https://www.inaturalist.org/photos/584353637) (CC BY, Trevor Reeves).
- Two-tailed swallowtail (_Papilio multicaudata_): half its sightings 4,262 to 7,037 ft. [Taxon](https://www.inaturalist.org/taxa/68263), [photo](https://www.inaturalist.org/photos/139662065) (CC0, Robbie Hannawacker).
- Taxiles skipper (_Lon taxiles_): half its sightings 5,541 to 7,927 ft. [Taxon](https://www.inaturalist.org/taxa/1081330), [photo](https://www.inaturalist.org/photos/144013307) (CC0, Robbie Hannawacker).
- Punctured tiger beetle (_Cicindelidia punctulata_): half its sightings 256 to 1,969 ft. [Taxon](https://www.inaturalist.org/taxa/1643817), [photo](https://www.inaturalist.org/photos/97638213) (CC BY, Catherine C. Galley).
- Four-spotted moth (_Tyta luctuosa_): half its sightings 351 to 1,719 ft. [Taxon](https://www.inaturalist.org/taxa/335065), [photo](https://www.inaturalist.org/photos/40843451) (CC BY, Charles Swift).

#### Daily 63: Prescott (Arizona)

- Answer 5,370 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q79931); [Wikidata item](https://www.wikidata.org/wiki/Q79931). Tiles at the spot 5,374 ft. The six's own records there: 5,348 to 5,610 ft (38 records).
- Spot 34.54002, -112.4685; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.54002&lng=-112.4685&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Union, 7,988 ft: [source](https://www.wikidata.org/wiki/Q6924259). Land 11 miles either side, northwest to southeast.
- Sonoran bumble bee (_Bombus sonorus_): half its sightings 883 to 5,600 ft. [Taxon](https://www.inaturalist.org/taxa/57690), [photo](https://www.inaturalist.org/photos/95801824) (CC BY, Juan Carlos Fonseca Mata).
- White-lined sphinx (_Hyles lineata_): half its sightings 512 to 3,944 ft. [Taxon](https://www.inaturalist.org/taxa/49348), [photo](https://www.inaturalist.org/photos/280598) (CC BY, John Hibbard).
- Pallid-winged grasshopper (_Trimerotropis pallidipennis_): half its sightings 738 to 4,094 ft. [Taxon](https://www.inaturalist.org/taxa/51493), [photo](https://www.inaturalist.org/photos/39717203) (CC BY, Bill Levine).
- Plateau fence lizard (_Sceloporus tristichus_): half its sightings 5,180 to 7,021 ft. [Taxon](https://www.inaturalist.org/taxa/116143), [photo](https://www.inaturalist.org/photos/104041215) (CC BY, Bob Walker).
- Madrean alligator lizard (_Elgaria kingii_): half its sightings 4,656 to 6,411 ft. [Taxon](https://www.inaturalist.org/taxa/32061), [photo](https://www.inaturalist.org/photos/173419326) (CC BY, Sue Carnahan).
- Acmaeodera amplicollis (_Acmaeodera amplicollis_): half its sightings 4,990 to 6,027 ft. [Taxon](https://www.inaturalist.org/taxa/475316), [photo](https://www.inaturalist.org/photos/24620510) (CC BY, Andrew Meeds).

#### Daily 65: Rio Rancho (New Mexico)

- Answer 5,280 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q33555); [Wikidata item](https://www.wikidata.org/wiki/Q33555). Tiles at the spot 5,276 ft. The six's own records there: 5,115 to 5,322 ft (19 records).
- Spot 35.23338, -106.66447; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=35.23338&lng=-106.66447&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Vulcan, 6,033 ft: [source](https://www.wikidata.org/wiki/Q7943471). Land 11 miles either side, southwest to northeast.
- Bushtit (_Psaltriparus minimus_): half its sightings 95 to 4,980 ft. [Taxon](https://www.inaturalist.org/taxa/7266), [photo](https://www.inaturalist.org/photos/23527028) (CC0, Anne Parsons).
- Common side-blotched lizard (_Uta stansburiana_): half its sightings 814 to 3,881 ft. [Taxon](https://www.inaturalist.org/taxa/36094), [photo](https://www.inaturalist.org/photos/484395442) (CC BY, William Walker).
- Gambel's quail (_Callipepla gambelii_): half its sightings 1,404 to 4,058 ft. [Taxon](https://www.inaturalist.org/taxa/1406), [photo](https://www.inaturalist.org/photos/52384322) (CC BY, Dan Killam).
- Southwestern fence lizard (_Sceloporus cowlesi_): half its sightings 4,564 to 6,995 ft. [Taxon](https://www.inaturalist.org/taxa/116137), [photo](https://www.inaturalist.org/photos/70533038) (CC0, Jodhan Fine).
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark).
- Geolycosa rafaelana (_Geolycosa rafaelana_): half its sightings 4,423 to 6,138 ft. [Taxon](https://www.inaturalist.org/taxa/702406), [photo](https://www.inaturalist.org/photos/715671729) (CC BY, Tom Kennedy).

#### Daily 69: Patagonia (Arizona)

- Answer 4,058 ft (published in feet): [source](https://en.wikipedia.org/wiki/Patagonia%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q1024689). Tiles at the spot 4,068 ft. The six's own records there: 4,042 to 4,045 ft (412 records).
- Spot 31.54167, -110.75333; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=31.54167&lng=-110.75333&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Wrightson, 9,456 ft: [source](https://en.wikipedia.org/wiki/Mount_Wrightson). Land 14 miles either side, northwest to southeast.
- Inca dove (_Columbina inca_): half its sightings 220 to 5,958 ft. [Taxon](https://www.inaturalist.org/taxa/3544), [photo](https://www.inaturalist.org/photos/2921925) (CC BY-SA, Gonzalo Zepeda Martínez).
- Black-chinned hummingbird (_Archilochus alexandri_): half its sightings 830 to 4,984 ft. [Taxon](https://www.inaturalist.org/taxa/6433), [photo](https://www.inaturalist.org/photos/14407912) (CC BY, Laura Clark).
- Broad-billed hummingbird (_Cynanthus latirostris_): half its sightings 2,467 to 6,608 ft. [Taxon](https://www.inaturalist.org/taxa/6141), [photo](https://www.inaturalist.org/photos/8167031) (CC BY-SA, Fyn Kynd).
- Gambel's quail (_Callipepla gambelii_): half its sightings 1,404 to 4,058 ft. [Taxon](https://www.inaturalist.org/taxa/1406), [photo](https://www.inaturalist.org/photos/52384322) (CC BY, Dan Killam).
- Golden-headed scallopwing (_Staphylus ceos_): half its sightings 3,632 to 4,957 ft. [Taxon](https://www.inaturalist.org/taxa/132077), [photo](https://www.inaturalist.org/photos/709947111) (CC BY, Adrienne van den Beemt).
- Arizona checkerspot (_Microtia perse_): half its sightings 3,317 to 4,560 ft. [Taxon](https://www.inaturalist.org/taxa/1640178), [photo](https://www.inaturalist.org/photos/11213042) (CC BY, Katja Schulz).

#### Daily 73: Centerville (Utah)

- Answer 4,380 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q483235); [Wikidata item](https://www.wikidata.org/wiki/Q483235). Tiles at the spot 4,272 ft. The six's own records there: 4,239 to 5,075 ft (13 records).
- Spot 40.92694, -111.88; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.92694&lng=-111.88&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Wire, 7,146 ft: [source](https://www.wikidata.org/wiki/Q8525796). Land 14 miles either side, north to south.
- Red-femured milkweed borer (_Tetraopes femoratus_): half its sightings 1,398 to 5,043 ft. [Taxon](https://www.inaturalist.org/taxa/209338), [photo](https://www.inaturalist.org/photos/570312781) (CC BY, Catherine C. Galley).
- Hunt's bumble bee (_Bombus huntii_): half its sightings 2,808 to 6,240 ft. [Taxon](https://www.inaturalist.org/taxa/154043), [photo](https://www.inaturalist.org/photos/584353637) (CC BY, Trevor Reeves).
- Desert tarantula (_Aphonopelma iodius_): half its sightings 1,198 to 4,370 ft. [Taxon](https://www.inaturalist.org/taxa/180759), [photo](https://www.inaturalist.org/photos/3118420) (CC BY, Chris A. Hamilton, Brent E. Hendrixson, Jason E. Bond).
- Western whiptail (_Aspidoscelis tigris_): half its sightings 1,175 to 4,131 ft. [Taxon](https://www.inaturalist.org/taxa/38671), [photo](https://www.inaturalist.org/photos/4055151) (CC BY, John Hibbard).
- Jagged ambush bug (_Phymata americana_): half its sightings 285 to 1,378 ft. [Taxon](https://www.inaturalist.org/taxa/119533), [photo](https://www.inaturalist.org/photos/10230975) (CC BY, Dan MacNeal).
- European mantis (_Mantis religiosa_): half its sightings 325 to 1,358 ft. [Taxon](https://www.inaturalist.org/taxa/53905), [photo](https://www.inaturalist.org/photos/2266254) (CC BY, John Hibbard).

#### Daily 77: Moab (Utah)

- Answer 4,026 ft (published in feet): [source](https://en.wikipedia.org/wiki/Moab%2C_Utah); [Wikidata item](https://www.wikidata.org/wiki/Q130134). Tiles at the spot 4,026 ft. The six's own records there: 3,973 to 4,055 ft (30 records).
- Spot 38.5725, -109.54972; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.5725&lng=-109.54972&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point The Rectory, 6,565 ft: [source](https://www.wikidata.org/wiki/Q56279451). Land 14 miles either side, southwest to northeast.
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Rock wren (_Salpinctes obsoletus_): half its sightings 1,309 to 5,135 ft. [Taxon](https://www.inaturalist.org/taxa/7486), [photo](https://www.inaturalist.org/photos/22652211) (CC0, Anne Parsons).
- Western parson spider (_Herpyllus propinquus_): half its sightings 541 to 4,045 ft. [Taxon](https://www.inaturalist.org/taxa/221218), [photo](https://www.inaturalist.org/photos/233859118) (CC BY, Jeff,Michaela Warneking).
- White-lined sphinx (_Hyles lineata_): half its sightings 512 to 3,944 ft. [Taxon](https://www.inaturalist.org/taxa/49348), [photo](https://www.inaturalist.org/photos/280598) (CC BY, John Hibbard).
- Common side-blotched lizard (_Uta stansburiana_): half its sightings 814 to 3,881 ft. [Taxon](https://www.inaturalist.org/taxa/36094), [photo](https://www.inaturalist.org/photos/484395442) (CC BY, William Walker).
- Western whiptail (_Aspidoscelis tigris_): half its sightings 1,175 to 4,131 ft. [Taxon](https://www.inaturalist.org/taxa/38671), [photo](https://www.inaturalist.org/photos/4055151) (CC BY, John Hibbard).

#### Daily 78: Bucaramanga (Santander Department, Colombia)

- Answer 3,150 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q243766); [Wikidata item](https://www.wikidata.org/wiki/Q243766). Tiles at the spot 3,241 ft. The six's own records there: 3,035 to 3,320 ft (109 records).
- Spot 7.11861, -73.11611; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=7.11861&lng=-73.11611&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cerro El Picacho, 11,480 ft: [source](https://www.wikidata.org/wiki/Q23706207). Land 12 miles either side, west to east.
- Red-tailed squirrel (_Sciurus granatensis_): half its sightings 427 to 6,358 ft. [Taxon](https://www.inaturalist.org/taxa/46010), [photo](https://www.inaturalist.org/photos/50462092) (CC BY, Aitor).
- Rusty-margined flycatcher (_Myiozetetes cayanensis_): half its sightings 387 to 4,203 ft. [Taxon](https://www.inaturalist.org/taxa/16833), [photo](https://www.inaturalist.org/photos/56253097) (CC BY, Aitor).
- Carib grackle (_Quiscalus lugubris_): half its sightings 23 to 3,402 ft. [Taxon](https://www.inaturalist.org/taxa/9600), [photo](https://www.inaturalist.org/photos/26499415) (CC BY, Nicolas Olejnik).
- Red peacock (_Anartia amathea_): half its sightings 482 to 3,268 ft. [Taxon](https://www.inaturalist.org/taxa/83652), [photo](https://www.inaturalist.org/photos/165082165) (CC0, Frank Thomas Sautter).
- Silver garden orbweaver (_Argiope argentata_): half its sightings 98 to 2,638 ft. [Taxon](https://www.inaturalist.org/taxa/67706), [photo](https://www.inaturalist.org/photos/2433558) (CC BY, Katja Schulz).
- Bicolored wren (_Campylorhynchus griseus_): half its sightings 82 to 2,451 ft. [Taxon](https://www.inaturalist.org/taxa/7483), [photo](https://www.inaturalist.org/photos/722138673) (CC BY, cello caruso-turiello).

#### Daily 87: Greer (Arizona)

- Answer 8,356 ft (published in feet): [source](https://www.wikidata.org/wiki/Q3476638); [Wikidata item](https://www.wikidata.org/wiki/Q3476638). Tiles at the spot 8,356 ft. The six's own records there: 8,353 to 8,494 ft (26 records).
- Spot 34.01, -109.45861; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.01&lng=-109.45861&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Baldy, 11,409 ft: [source](https://www.wikidata.org/wiki/Q6919585). Land 11 miles either side, southwest to northeast.
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger).
- American dipper (_Cinclus mexicanus_): half its sightings 646 to 6,184 ft. [Taxon](https://www.inaturalist.org/taxa/7643), [photo](https://www.inaturalist.org/photos/247681814) (CC BY, Jared Shorma).
- Williamson's sapsucker (_Sphyrapicus thyroideus_): half its sightings 4,488 to 8,202 ft. [Taxon](https://www.inaturalist.org/taxa/18460), [photo](https://www.inaturalist.org/photos/207903479) (CC0, no rights reserved, uploaded by Dario Taraborelli).
- Many-spotted tiger moth (_Hypsocompe permaculata_): half its sightings 5,574 to 8,107 ft. [Taxon](https://www.inaturalist.org/taxa/1605115), [photo](https://www.inaturalist.org/photos/421066265) (CC BY, Laura Gaudette).
- Blue fungus beetle (_Cypherotylus californicus_): half its sightings 6,329 to 8,320 ft. [Taxon](https://www.inaturalist.org/taxa/1095700), [photo](https://www.inaturalist.org/photos/55288583) (CC BY, Oscar Israel Rodríguez Ortiz).
- Striped glassy-wing (_Pseudohemihyalea ambigua_): half its sightings 7,251 to 8,494 ft. [Taxon](https://www.inaturalist.org/taxa/229118), [photo](https://www.inaturalist.org/photos/420979177) (CC BY, Michelle W. （鍾偉瑋）).

#### Daily 89: Brian Head (Utah)

- Answer 9,800 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q483153); [Wikidata item](https://www.wikidata.org/wiki/Q483153). Tiles at the spot 9,652 ft. The six's own records there: 9,642 to 10,121 ft (15 records).
- Spot 37.69889, -112.84472; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.69889&lng=-112.84472&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Brian Head, 11,312 ft: [source](https://www.wikidata.org/wiki/Q4964000). Land 5 miles either side, northwest to southeast.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon).
- Chryxus Arctic (_Oeneis chryxus_): half its sightings 2,703 to 7,995 ft. [Taxon](https://www.inaturalist.org/taxa/117369), [photo](https://www.inaturalist.org/photos/293129443) (CC0, Robbie Hannawacker).
- Mountain bluebird (_Sialia currucoides_): half its sightings 2,612 to 6,552 ft. [Taxon](https://www.inaturalist.org/taxa/12936), [photo](https://www.inaturalist.org/photos/369985509) (CC BY, John Krampl).
- Boisduval's blue (_Icaricia icarioides_): half its sightings 2,467 to 6,339 ft. [Taxon](https://www.inaturalist.org/taxa/520457), [photo](https://www.inaturalist.org/photos/15178560) (CC BY, Brook).
- Clark's nutcracker (_Nucifraga columbiana_): half its sightings 5,052 to 8,586 ft. [Taxon](https://www.inaturalist.org/taxa/8520), [photo](https://www.inaturalist.org/photos/1629081) (CC BY-SA, Mike's Birds).
- Uinta chipmunk (_Neotamias umbrinus_): half its sightings 7,175 to 9,026 ft. [Taxon](https://www.inaturalist.org/taxa/225757), [photo](https://www.inaturalist.org/photos/296661196) (CC BY, Matthew Gerke).

#### Daily 102: Grazalema (Andalusia, Spain)

- Answer 2,660 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q832949); [Wikidata item](https://www.wikidata.org/wiki/Q832949). Tiles at the spot 2,812 ft. The six's own records there: 2,470 to 3,619 ft (57 records).
- Spot 36.75864, -5.36924; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=36.75864&lng=-5.36924&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Simancon Peak, 5,140 ft: [source](https://www.wikidata.org/wiki/Q5646224). Land 5 miles either side, southwest to northeast.
- Andalusian wall lizard (_Podarcis vaucheri_): half its sightings 312 to 3,625 ft. [Taxon](https://www.inaturalist.org/taxa/73921), [photo](https://www.inaturalist.org/photos/219189887) (CC BY, Daniel Bulnes Roldán).
- Iberian ibex (_Capra pyrenaica_): half its sightings 1,526 to 4,426 ft. [Taxon](https://www.inaturalist.org/taxa/42350), [photo](https://www.inaturalist.org/photos/176370768) (CC BY-SA, Javier Ábalos).
- Eurasian griffon (_Gyps fulvus_): half its sightings 1,785 to 4,475 ft. [Taxon](https://www.inaturalist.org/taxa/5366), [photo](https://www.inaturalist.org/photos/130220639) (CC BY, euqirneto).
- Charissa mucidaria (_Charissa mucidaria_): half its sightings 971 to 3,189 ft. [Taxon](https://www.inaturalist.org/taxa/325525), [photo](https://www.inaturalist.org/photos/297718252) (CC BY-SA, Pieter Prins).
- Spanish festoon (_Zerynthia rumina_): half its sightings 486 to 2,310 ft. [Taxon](https://www.inaturalist.org/taxa/245872), [photo](https://www.inaturalist.org/photos/185870508) (CC0, Paulo Caseirito).
- Scopula submutata (_Scopula submutata_): half its sightings 489 to 2,231 ft. [Taxon](https://www.inaturalist.org/taxa/466832), [photo](https://www.inaturalist.org/photos/323539534) (CC0, Andreas Manz).

#### Daily 104: Sitka (Alaska)

- Answer 26 ft (published in feet): [source](https://en.wikipedia.org/wiki/Sitka%2C_Alaska); [Wikidata item](https://www.wikidata.org/wiki/Q79804). Tiles at the spot 16 ft. The six's own records there: 3 to 39 ft (495 records).
- Spot 57.05333, -135.33472; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=57.05333&lng=-135.33472&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Peak 5390, 5,390 ft: [source](https://www.wikidata.org/wiki/Q7157807). Land 16 miles either side, west to east.
- Bald eagle (_Haliaeetus leucocephalus_): half its sightings 39 to 909 ft. [Taxon](https://www.inaturalist.org/taxa/5305), [photo](https://www.inaturalist.org/photos/1493766) (CC BY, Bill Keim).
- Speckled green fruitworm moth (_Orthosia hibisci_): half its sightings 259 to 1,096 ft. [Taxon](https://www.inaturalist.org/taxa/226646), [photo](https://www.inaturalist.org/photos/7583104) (CC BY-SA, Fyn Kynd).
- Variable carpet moth (_Anticlea vasiliata_): half its sightings 262 to 1,033 ft. [Taxon](https://www.inaturalist.org/taxa/215211), [photo](https://www.inaturalist.org/photos/34419075) (CC0, Ben Keen).
- Greater white-fronted goose (_Anser albifrons_): half its sightings 20 to 581 ft. [Taxon](https://www.inaturalist.org/taxa/7019), [photo](https://www.inaturalist.org/photos/5791945) (CC BY, Laura Clark).
- Least sandpiper (_Calidris minutilla_): half its sightings 7 to 456 ft. [Taxon](https://www.inaturalist.org/taxa/3864), [photo](https://www.inaturalist.org/photos/4311474) (CC BY, Jean-Lou Justine).
- Western sandpiper (_Calidris mauri_): half its sightings 3 to 66 ft. [Taxon](https://www.inaturalist.org/taxa/3855), [photo](https://www.inaturalist.org/photos/31309965) (CC BY, Bill Levine).

#### Daily 108: Carlsbad (California)

- Answer 52 ft (published in feet): [source](https://en.wikipedia.org/wiki/Carlsbad%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q491099). Tiles at the spot 52 ft. The six's own records there: 10 to 52 ft (43 records).
- Spot 33.15827, -117.351; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.15827&lng=-117.351&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Double Peak, 1,646 ft: [source](https://www.wikidata.org/wiki/Q5299861). Land 13 miles either side, west to east.
- Common side-blotched lizard (_Uta stansburiana_): half its sightings 814 to 3,881 ft. [Taxon](https://www.inaturalist.org/taxa/36094), [photo](https://www.inaturalist.org/photos/484395442) (CC BY, William Walker).
- Pied-billed grebe (_Podilymbus podiceps_): half its sightings 56 to 1,155 ft. [Taxon](https://www.inaturalist.org/taxa/4246), [photo](https://www.inaturalist.org/photos/4391239) (CC BY, Laura Clark).
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas).
- Western mosquitofish (_Gambusia affinis_): half its sightings 141 to 843 ft. [Taxon](https://www.inaturalist.org/taxa/59115), [photo](https://www.inaturalist.org/photos/18010668) (CC BY, Bill Levine).
- American bullfrog (_Lithobates catesbeianus_): half its sightings 148 to 774 ft. [Taxon](https://www.inaturalist.org/taxa/65979), [photo](https://www.inaturalist.org/photos/4344984) (CC BY, Carrie Seltzer).
- Brown pelican (_Pelecanus occidentalis_): half its sightings 0 to 20 ft. [Taxon](https://www.inaturalist.org/taxa/4328), [photo](https://www.inaturalist.org/photos/420145) (CC BY, Jon Sullivan).

#### Daily 110: Greenbelt (Maryland)

- Answer 161 ft (published in feet): [source](https://www.wikidata.org/wiki/Q755877); [Wikidata item](https://www.wikidata.org/wiki/Q755877). Tiles at the spot 164 ft. The six's own records there: 135 to 197 ft (88 records).
- Spot 38.99467, -76.8854; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.99467&lng=-76.8854&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Saint Alban, 380 ft: [source](https://www.wikidata.org/wiki/Q31550862). Land 13 miles either side, southwest to northeast.
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas).
- Horace's duskywing (_Erynnis horatius_): half its sightings 66 to 761 ft. [Taxon](https://www.inaturalist.org/taxa/50071), [photo](https://www.inaturalist.org/photos/110779) (CC BY, Katja Schulz).
- Common whitetail (_Plathemis lydia_): half its sightings 197 to 873 ft. [Taxon](https://www.inaturalist.org/taxa/84549), [photo](https://www.inaturalist.org/photos/1685310) (CC BY, Laura Clark).
- Silver-spotted skipper (_Epargyreus clarus_): half its sightings 253 to 886 ft. [Taxon](https://www.inaturalist.org/taxa/81559), [photo](https://www.inaturalist.org/photos/60570) (CC0, no rights reserved, uploaded by Elin Pierce).
- Peck's skipper (_Polites peckius_): half its sightings 292 to 879 ft. [Taxon](https://www.inaturalist.org/taxa/133631), [photo](https://www.inaturalist.org/photos/10294501) (CC0, Andy Wilson).
- North American green frog (_Lithobates clamitans_): half its sightings 338 to 879 ft. [Taxon](https://www.inaturalist.org/taxa/65982), [photo](https://www.inaturalist.org/photos/1684780) (CC BY, Laura Clark).

#### More 13: Amado (Arizona)

- Answer 3,097 ft (published in feet): [source](https://en.wikipedia.org/wiki/Amado%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q452092). Tiles at the spot 3,117 ft. The six's own records there: 3,081 to 3,097 ft (20 records).
- Spot 31.70472, -111.06528; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=31.70472&lng=-111.06528&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Wrightson, 9,456 ft: [source](https://en.wikipedia.org/wiki/Mount_Wrightson). Land 15 miles either side, west to east.
- Bronzed cowbird (_Molothrus aeneus_): half its sightings 62 to 5,164 ft. [Taxon](https://www.inaturalist.org/taxa/10369), [photo](https://www.inaturalist.org/photos/34629908) (CC BY, Adrianh M. Orozco).
- Western kingbird (_Tyrannus verticalis_): half its sightings 459 to 3,701 ft. [Taxon](https://www.inaturalist.org/taxa/16791), [photo](https://www.inaturalist.org/photos/123007) (CC BY-SA, Bill Bouton).
- Baird's sandpiper (_Calidris bairdii_): half its sightings 89 to 2,841 ft. [Taxon](https://www.inaturalist.org/taxa/3851), [photo](https://www.inaturalist.org/photos/270871767) (CC BY, Suanne Pyle).
- Empress leilia (_Asterocampa leilia_): half its sightings 1,125 to 3,675 ft. [Taxon](https://www.inaturalist.org/taxa/148793), [photo](https://www.inaturalist.org/photos/298800191) (CC BY, Mauricio Calderón Cadena).
- Roseate spoonbill (_Platalea ajaja_): half its sightings 16 to 85 ft. [Taxon](https://www.inaturalist.org/taxa/62529), [photo](https://www.inaturalist.org/photos/1301153) (CC BY, Bill Keim).
- Western sandpiper (_Calidris mauri_): half its sightings 3 to 66 ft. [Taxon](https://www.inaturalist.org/taxa/3855), [photo](https://www.inaturalist.org/photos/31309965) (CC BY, Bill Levine).

#### More 40: Seneca Village (New York)

- Answer 90 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q2103252); [Wikidata item](https://www.wikidata.org/wiki/Q2103252). Tiles at the spot 108 ft. The six's own records there: 33 to 108 ft (1849 records).
- Spot 40.781, -73.966; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.781&lng=-73.966&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Goffle Hill, 602 ft: [source](https://www.wikidata.org/wiki/Q5577260). Land 20 miles either side, northwest to southeast.
- American robin (_Turdus migratorius_): half its sightings 230 to 1,129 ft. [Taxon](https://www.inaturalist.org/taxa/12727), [photo](https://www.inaturalist.org/photos/1548878) (CC BY, Laura Clark).
- Gray catbird (_Dumetella carolinensis_): half its sightings 95 to 876 ft. [Taxon](https://www.inaturalist.org/taxa/14995), [photo](https://www.inaturalist.org/photos/1759678) (CC BY, Laura Clark).
- Black-and-white warbler (_Mniotilta varia_): half its sightings 49 to 784 ft. [Taxon](https://www.inaturalist.org/taxa/10286), [photo](https://www.inaturalist.org/photos/51429310) (CC BY, Aitor).
- Mourning dove (_Zenaida macroura_): half its sightings 171 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/3454), [photo](https://www.inaturalist.org/photos/1552421) (CC BY, Laura Clark).
- Pond slider (_Trachemys scripta_): half its sightings 66 to 656 ft. [Taxon](https://www.inaturalist.org/taxa/39782), [photo](https://www.inaturalist.org/photos/120834277) (CC0, no rights reserved, uploaded by Glenn Berry).
- Eastern gray squirrel (_Sciurus carolinensis_): half its sightings 118 to 663 ft. [Taxon](https://www.inaturalist.org/taxa/46017), [photo](https://www.inaturalist.org/photos/22144449) (CC BY-SA, Diliff).

#### More 49: Grantwood (New Jersey)

- Answer 269 ft (published in feet): [source](https://en.wikipedia.org/wiki/Grantwood%2C_New_Jersey); [Wikidata item](https://www.wikidata.org/wiki/Q23823642). Tiles at the spot 269 ft. The six's own records there: 7 to 285 ft (14 records).
- Spot 40.82677, -73.98708; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.82677&lng=-73.98708&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Goffle Hill, 602 ft: [source](https://www.wikidata.org/wiki/Q5577260). Land 17 miles either side, northwest to southeast.
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas).
- Black swallowtail (_Papilio polyxenes_): half its sightings 243 to 955 ft. [Taxon](https://www.inaturalist.org/taxa/58523), [photo](https://www.inaturalist.org/photos/3865869) (CC BY, Laura Clark).
- Common whitetail (_Plathemis lydia_): half its sightings 197 to 873 ft. [Taxon](https://www.inaturalist.org/taxa/84549), [photo](https://www.inaturalist.org/photos/1685310) (CC BY, Laura Clark).
- Eastern tiger swallowtail (_Papilio glaucus_): half its sightings 361 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/60551), [photo](https://www.inaturalist.org/photos/1684901) (CC BY, Laura Clark).
- Brown-lipped snail (_Cepaea nemoralis_): half its sightings 89 to 597 ft. [Taxon](https://www.inaturalist.org/taxa/48586), [photo](https://www.inaturalist.org/photos/4230183) (CC BY, Kyle Copas).
- Atlantic menhaden (_Brevoortia tyrannus_): half its sightings 0 to 16 ft. [Taxon](https://www.inaturalist.org/taxa/51363), [photo](https://www.inaturalist.org/photos/14670459) (CC BY, Brian Gratwicke).

#### More 54: Sunnyvale (California)

- Answer 125 ft (published in feet): [source](https://en.wikipedia.org/wiki/Sunnyvale%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q208459). Tiles at the spot 125 ft. The six's own records there: 95 to 174 ft (60 records).
- Spot 37.36889, -122.03694; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.36889&lng=-122.03694&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Bielawski, 3,234 ft: [source](https://www.wikidata.org/wiki/Q6919722). Land 13 miles either side, south to north.
- Lesser goldfinch (_Spinus psaltria_): half its sightings 295 to 4,524 ft. [Taxon](https://www.inaturalist.org/taxa/145308), [photo](https://www.inaturalist.org/photos/21340688) (CC BY, Laura Clark).
- Horse-fly carpenter bee (_Xylocopa tabaniformis_): half its sightings 125 to 2,575 ft. [Taxon](https://www.inaturalist.org/taxa/57686), [photo](https://www.inaturalist.org/photos/479448461) (CC BY, Mauricio Calderón Cadena).
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard).
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas).
- American winter ant (_Prenolepis imparis_): half its sightings 154 to 837 ft. [Taxon](https://www.inaturalist.org/taxa/68142), [photo](https://www.inaturalist.org/photos/11626042) (CC BY, Paul Marek).
- Italian wall lizard (_Podarcis siculus_): half its sightings 23 to 568 ft. [Taxon](https://www.inaturalist.org/taxa/337045), [photo](https://www.inaturalist.org/photos/158501584) (CC BY-SA, Petar Milošević).

#### More 61: Kaysville (Utah)

- Answer 4,360 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q482516); [Wikidata item](https://www.wikidata.org/wiki/Q482516). Tiles at the spot 4,364 ft. The six's own records there: 4,311 to 4,370 ft (45 records).
- Spot 41.03306, -111.93611; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=41.03306&lng=-111.93611&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Meridian Peak, 5,975 ft: [source](https://www.wikidata.org/wiki/Q49049248). Land 18 miles either side, north to south.
- Black-headed grosbeak (_Pheucticus melanocephalus_): half its sightings 331 to 5,548 ft. [Taxon](https://www.inaturalist.org/taxa/10274), [photo](https://www.inaturalist.org/photos/836832) (CC BY-SA, Bill Bouton).
- Western terrestrial garter snake (_Thamnophis elegans_): half its sightings 1,276 to 5,643 ft. [Taxon](https://www.inaturalist.org/taxa/28398), [photo](https://www.inaturalist.org/photos/48379) (CC0, no rights reserved).
- Bullock's oriole (_Icterus bullockii_): half its sightings 673 to 4,938 ft. [Taxon](https://www.inaturalist.org/taxa/9357), [photo](https://www.inaturalist.org/photos/38354727) (CC BY, Daniel Levitis).
- Yellow-headed blackbird (_Xanthocephalus xanthocephalus_): half its sightings 919 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/10470), [photo](https://www.inaturalist.org/photos/127752605) (CC BY, John Krampl).
- Great-tailed grackle (_Quiscalus mexicanus_): half its sightings 52 to 2,359 ft. [Taxon](https://www.inaturalist.org/taxa/9607), [photo](https://www.inaturalist.org/photos/216292658) (CC BY, Anthony Batista).
- Redhead (_Aythya americana_): half its sightings 79 to 2,260 ft. [Taxon](https://www.inaturalist.org/taxa/7056), [photo](https://www.inaturalist.org/photos/101977673) (CC BY, James M. Maley).

#### More 69: Green Valley (Arizona)

- Answer 2,980 ft (published in feet): [source](https://en.wikipedia.org/wiki/Green_Valley%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q1544683). Tiles at the spot 2,940 ft. The six's own records there: 2,851 to 2,904 ft (125 records).
- Spot 31.85, -111; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=31.85&lng=-111&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Wrightson, 9,456 ft: [source](https://en.wikipedia.org/wiki/Mount_Wrightson). Land 16 miles either side, northwest to southeast.
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark).
- Curve-billed thrasher (_Toxostoma curvirostre_): half its sightings 2,441 to 6,168 ft. [Taxon](https://www.inaturalist.org/taxa/14912), [photo](https://www.inaturalist.org/photos/305618444) (CC BY, Clifton Ladd, C.W.B.).
- Gambel's quail (_Callipepla gambelii_): half its sightings 1,404 to 4,058 ft. [Taxon](https://www.inaturalist.org/taxa/1406), [photo](https://www.inaturalist.org/photos/52384322) (CC BY, Dan Killam).
- Lucy's warbler (_Leiothlypis luciae_): half its sightings 1,762 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/979755), [photo](https://www.inaturalist.org/photos/499973763) (CC BY, Dan Vickers).
- Zebra-tailed lizard (_Callisaurus draconoides_): half its sightings 712 to 2,881 ft. [Taxon](https://www.inaturalist.org/taxa/36080), [photo](https://www.inaturalist.org/photos/16039349) (CC BY, Bill Levine).
- Desert spiny lizard (_Sceloporus magister_): half its sightings 1,811 to 3,812 ft. [Taxon](https://www.inaturalist.org/taxa/1673443), [photo](https://www.inaturalist.org/photos/680045662) (CC BY, Cristhian Mace).

#### More 71: Catalina Foothills (Arizona)

- Answer 2,575 ft (published in feet): [source](https://en.wikipedia.org/wiki/Catalina_Foothills%2C_Arizona); [Wikidata item](https://www.wikidata.org/wiki/Q1050250). Tiles at the spot 2,559 ft. The six's own records there: 2,628 to 2,746 ft (51 records).
- Spot 32.29778, -110.91806; June; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.29778&lng=-110.91806&radius=2&month=6&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Lemmon, 9,171 ft: [source](https://www.wikidata.org/wiki/Q59805). Land 15 miles either side, southwest to northeast.
- Vermilion flycatcher (_Pyrocephalus rubinus_): half its sightings 541 to 5,633 ft. [Taxon](https://www.inaturalist.org/taxa/16447), [photo](https://www.inaturalist.org/photos/11042294) (CC BY, Laura Clark).
- White-winged dove (_Zenaida asiatica_): half its sightings 167 to 3,727 ft. [Taxon](https://www.inaturalist.org/taxa/3460), [photo](https://www.inaturalist.org/photos/1619324) (CC BY, Laura Clark).
- Greater earless lizard (_Cophosaurus texanus_): half its sightings 1,522 to 4,177 ft. [Taxon](https://www.inaturalist.org/taxa/36076), [photo](https://www.inaturalist.org/photos/27918823) (CC BY, Laura Clark).
- Red-spotted toad (_Anaxyrus punctatus_): half its sightings 2,077 to 4,469 ft. [Taxon](https://www.inaturalist.org/taxa/64984), [photo](https://www.inaturalist.org/photos/3912643) (CC BY, Clifton Ladd, C.W.B.).
- Desert spiny lizard (_Sceloporus magister_): half its sightings 1,811 to 3,812 ft. [Taxon](https://www.inaturalist.org/taxa/1673443), [photo](https://www.inaturalist.org/photos/680045662) (CC BY, Cristhian Mace).
- Bobcat (_Lynx rufus_): half its sightings 367 to 1,677 ft. [Taxon](https://www.inaturalist.org/taxa/41976), [photo](https://www.inaturalist.org/photos/12365881) (CC BY, Laura Clark).

#### More 73: Mount Dandenong (Dandenong Ranges National Park, Australia)

- Answer 2,040 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q16895478); [Wikidata item](https://www.wikidata.org/wiki/Q16895478). Tiles at the spot 2,054 ft. The six's own records there: 623 to 1,906 ft (120 records).
- Spot -37.82716, 145.35282; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=-37.82716&lng=145.35282&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Donna Buang, 4,100 ft: [source](https://www.wikidata.org/wiki/Q6920465). Land 23 miles either side, southwest to northeast.
- Crimson rosella (_Platycercus elegans_): half its sightings 266 to 1,903 ft. [Taxon](https://www.inaturalist.org/taxa/18921), [photo](https://www.inaturalist.org/photos/159068173) (CC BY, patrickkavanagh).
- Pied currawong (_Strepera graculina_): half its sightings 95 to 1,539 ft. [Taxon](https://www.inaturalist.org/taxa/8423), [photo](https://www.inaturalist.org/photos/289217058) (CC BY, Grady Duffy).
- Australian king parrot (_Alisterus scapularis_): half its sightings 171 to 1,509 ft. [Taxon](https://www.inaturalist.org/taxa/19196), [photo](https://www.inaturalist.org/photos/159013875) (CC BY-SA, Andy).
- Eastern yellow robin (_Eopsaltria australis_): half its sightings 105 to 1,371 ft. [Taxon](https://www.inaturalist.org/taxa/14153), [photo](https://www.inaturalist.org/photos/49040451) (CC BY, Andrew Allen).
- Grey fantail (_Rhipidura albiscapa_): half its sightings 79 to 1,188 ft. [Taxon](https://www.inaturalist.org/taxa/144737), [photo](https://www.inaturalist.org/photos/430574481) (CC BY, Elspeth Swan).
- Laughing kookaburra (_Dacelo novaeguineae_): half its sightings 98 to 912 ft. [Taxon](https://www.inaturalist.org/taxa/2413), [photo](https://www.inaturalist.org/photos/575470703) (CC BY-SA, Emanuele Santarelli).

#### More 82: Bowie (Maryland)

- Answer 154 ft (published in feet): [source](https://en.wikipedia.org/wiki/Bowie%2C_Maryland); [Wikidata item](https://www.wikidata.org/wiki/Q755142). Tiles at the spot 138 ft. The six's own records there: 102 to 180 ft (13 records).
- Spot 38.94278, -76.73028; September; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=38.94278&lng=-76.73028&radius=2&month=9&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Saint Alban, 380 ft: [source](https://www.wikidata.org/wiki/Q31550862). Land 22 miles either side, west to east.
- Variegated fritillary (_Euptoieta claudia_): half its sightings 367 to 1,283 ft. [Taxon](https://www.inaturalist.org/taxa/68244), [photo](https://www.inaturalist.org/photos/2022334) (CC BY, Laura Clark).
- White-tailed deer (_Odocoileus virginianus_): half its sightings 233 to 965 ft. [Taxon](https://www.inaturalist.org/taxa/42223), [photo](https://www.inaturalist.org/photos/1138008) (CC BY, Bill Keim).
- Locust borer (_Megacyllene robiniae_): half its sightings 203 to 866 ft. [Taxon](https://www.inaturalist.org/taxa/83802), [photo](https://www.inaturalist.org/photos/23688923) (CC BY, Jonathan Layman).
- European hornet (_Vespa crabro_): half its sightings 161 to 774 ft. [Taxon](https://www.inaturalist.org/taxa/54327), [photo](https://www.inaturalist.org/photos/29839613) (CC BY, Barry Walter).
- Dingy cutworm moth (_Feltia jaculifera_): half its sightings 571 to 1,161 ft. [Taxon](https://www.inaturalist.org/taxa/119550), [photo](https://www.inaturalist.org/photos/1376870) (CC BY, Bill Keim).
- White-marked tussock moth (_Orgyia leucostigma_): half its sightings 377 to 892 ft. [Taxon](https://www.inaturalist.org/taxa/81665), [photo](https://www.inaturalist.org/photos/5757526) (CC BY-SA, Fyn Kynd).

#### More 88: Bonita (California)

- Answer 118 ft (published in feet): [source](https://en.wikipedia.org/wiki/Bonita%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q892613). Tiles at the spot 128 ft. The six's own records there: 79 to 95 ft (88 records).
- Spot 32.67, -117.03; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=32.67&lng=-117.03&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Otay Mountain, 3,491 ft: [source](https://www.wikidata.org/wiki/Q20537228). Land 14 miles either side, northwest to southeast.
- Lesser goldfinch (_Spinus psaltria_): half its sightings 295 to 4,524 ft. [Taxon](https://www.inaturalist.org/taxa/145308), [photo](https://www.inaturalist.org/photos/21340688) (CC BY, Laura Clark).
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark).
- Pied-billed grebe (_Podilymbus podiceps_): half its sightings 56 to 1,155 ft. [Taxon](https://www.inaturalist.org/taxa/4246), [photo](https://www.inaturalist.org/photos/4391239) (CC BY, Laura Clark).
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas).
- Canada goose (_Branta canadensis_): half its sightings 72 to 823 ft. [Taxon](https://www.inaturalist.org/taxa/7089), [photo](https://www.inaturalist.org/photos/1848145) (CC BY, Reinstein Woods Nature Preserve).
- Small white (_Pieris rapae_): half its sightings 105 to 846 ft. [Taxon](https://www.inaturalist.org/taxa/55626), [photo](https://www.inaturalist.org/photos/510152) (CC BY, Jon Sullivan).

#### More 94: Highlands Ranch (Colorado)

- Answer 5,920 ft (published in feet): [source](https://www.wikidata.org/wiki/Q750935); [Wikidata item](https://www.wikidata.org/wiki/Q750935). Tiles at the spot 5,761 ft. The six's own records there: 5,604 to 5,958 ft (12 records).
- Spot 39.54444, -104.96806; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.54444&lng=-104.96806&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Green Mountain, 10,427 ft: [source](https://www.wikidata.org/wiki/Q14684539). Land 28 miles either side, southwest to northeast.
- Gopher snake (_Pituophis catenifer_): half its sightings 436 to 4,636 ft. [Taxon](https://www.inaturalist.org/taxa/29044), [photo](https://www.inaturalist.org/photos/35314117) (CC0, Nora Bales).
- Lanceolated chafer (_Phyllophaga lanceolata_): half its sightings 1,916 to 5,869 ft. [Taxon](https://www.inaturalist.org/taxa/132735), [photo](https://www.inaturalist.org/photos/403703639) (CC BY, F. LaBry).
- Red-femured milkweed borer (_Tetraopes femoratus_): half its sightings 1,398 to 5,043 ft. [Taxon](https://www.inaturalist.org/taxa/209338), [photo](https://www.inaturalist.org/photos/570312781) (CC BY, Catherine C. Galley).
- Swainson's hawk (_Buteo swainsoni_): half its sightings 591 to 4,140 ft. [Taxon](https://www.inaturalist.org/taxa/5196), [photo](https://www.inaturalist.org/photos/10767538) (CC BY, Charles Swift).
- Two-tailed swallowtail (_Papilio multicaudata_): half its sightings 4,262 to 7,037 ft. [Taxon](https://www.inaturalist.org/taxa/68263), [photo](https://www.inaturalist.org/photos/139662065) (CC0, Robbie Hannawacker).
- Colorado soldier beetle (_Chauliognathus basalis_): half its sightings 4,633 to 6,115 ft. [Taxon](https://www.inaturalist.org/taxa/472392), [photo](https://www.inaturalist.org/photos/419465750) (CC BY, F. LaBry).

#### More 106: Lakewood (California)

- Answer 46 ft (published in feet): [source](https://en.wikipedia.org/wiki/Lakewood%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q838757). Tiles at the spot 52 ft. The six's own records there: 36 to 46 ft (41 records).
- Spot 33.8475, -118.12; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.8475&lng=-118.12&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Cahuenga Peak, 1,821 ft: [source](https://en.wikipedia.org/wiki/Cahuenga_Peak). Land 27 miles either side, northwest to southeast.
- Black-headed grosbeak (_Pheucticus melanocephalus_): half its sightings 331 to 5,548 ft. [Taxon](https://www.inaturalist.org/taxa/10274), [photo](https://www.inaturalist.org/photos/836832) (CC BY-SA, Bill Bouton).
- Mourning cloak (_Nymphalis antiopa_): half its sightings 325 to 2,139 ft. [Taxon](https://www.inaturalist.org/taxa/56832), [photo](https://www.inaturalist.org/photos/549051) (CC BY, Marlo Perdicas).
- Red-tailed hawk (_Buteo jamaicensis_): half its sightings 144 to 1,280 ft. [Taxon](https://www.inaturalist.org/taxa/5212), [photo](https://www.inaturalist.org/photos/1504754) (CC BY, Bill Keim).
- Monarch (_Danaus plexippus_): half its sightings 161 to 945 ft. [Taxon](https://www.inaturalist.org/taxa/48662), [photo](https://www.inaturalist.org/photos/509064) (CC BY, Marlo Perdicas).
- Egyptian goose (_Alopochen aegyptiaca_): half its sightings 49 to 778 ft. [Taxon](https://www.inaturalist.org/taxa/72486), [photo](https://www.inaturalist.org/photos/13343366) (CC BY, Annika Lindqvist).
- Pond slider (_Trachemys scripta_): half its sightings 66 to 656 ft. [Taxon](https://www.inaturalist.org/taxa/39782), [photo](https://www.inaturalist.org/photos/120834277) (CC0, no rights reserved, uploaded by Glenn Berry).

#### More 110: Dakota Ridge (Colorado)

- Answer 5,780 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5210044); [Wikidata item](https://www.wikidata.org/wiki/Q5210044). Tiles at the spot 5,774 ft. The six's own records there: 5,682 to 5,791 ft (14 records).
- Spot 39.6192, -105.134; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.6192&lng=-105.134&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Berrian Mountain, 9,151 ft: [source](https://www.wikidata.org/wiki/Q4894686). Land 11 miles either side, southwest to northeast.
- Rufous hummingbird (_Selasphorus rufus_): half its sightings 164 to 5,039 ft. [Taxon](https://www.inaturalist.org/taxa/6363), [photo](https://www.inaturalist.org/photos/100430435) (CC BY, Christopher Zacharias).
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Lanceolated chafer (_Phyllophaga lanceolata_): half its sightings 1,916 to 5,869 ft. [Taxon](https://www.inaturalist.org/taxa/132735), [photo](https://www.inaturalist.org/photos/403703639) (CC BY, F. LaBry).
- Calliope hummingbird (_Selasphorus calliope_): half its sightings 1,955 to 5,846 ft. [Taxon](https://www.inaturalist.org/taxa/199914), [photo](https://www.inaturalist.org/photos/430145668) (CC BY, Dan Vickers).
- Broad-tailed hummingbird (_Selasphorus platycercus_): half its sightings 5,912 to 8,481 ft. [Taxon](https://www.inaturalist.org/taxa/6369), [photo](https://www.inaturalist.org/photos/442732855) (CC BY, Dan Vickers).
- Taxiles skipper (_Lon taxiles_): half its sightings 5,541 to 7,927 ft. [Taxon](https://www.inaturalist.org/taxa/1081330), [photo](https://www.inaturalist.org/photos/144013307) (CC0, Robbie Hannawacker).

#### More 127: Westminster (California)

- Answer 39 ft (published in feet): [source](https://en.wikipedia.org/wiki/Westminster%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q838759). Tiles at the spot 36 ft. The six's own records there: 33 to 46 ft (15 records).
- Spot 33.75139, -117.99389; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.75139&lng=-117.99389&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Signal Peak, 1,168 ft: [source](https://www.wikidata.org/wiki/Q7512690). Land 17 miles either side, northwest to southeast.
- Mourning cloak (_Nymphalis antiopa_): half its sightings 325 to 2,139 ft. [Taxon](https://www.inaturalist.org/taxa/56832), [photo](https://www.inaturalist.org/photos/549051) (CC BY, Marlo Perdicas).
- Hooded oriole (_Icterus cucullatus_): half its sightings 72 to 1,663 ft. [Taxon](https://www.inaturalist.org/taxa/9319), [photo](https://www.inaturalist.org/photos/13894892) (CC BY, Bill Levine).
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard).
- House sparrow (_Passer domesticus_): half its sightings 89 to 958 ft. [Taxon](https://www.inaturalist.org/taxa/13858), [photo](https://www.inaturalist.org/photos/1554488) (CC BY, Laura Clark).
- Least tern (_Sternula antillarum_): half its sightings 7 to 459 ft. [Taxon](https://www.inaturalist.org/taxa/144530), [photo](https://www.inaturalist.org/photos/9789274) (CC BY, Laura Clark).
- Forster's tern (_Sterna forsteri_): half its sightings 0 to 335 ft. [Taxon](https://www.inaturalist.org/taxa/4457), [photo](https://www.inaturalist.org/photos/83403977) (CC0, Anne Parsons).

#### More 129: Evergreen (Colorado)

- Answer 7,220 ft (published in metres, converted): [source](https://www.wikidata.org/wiki/Q2111166); [Wikidata item](https://www.wikidata.org/wiki/Q2111166). Tiles at the spot 7,320 ft. The six's own records there: 7,057 to 7,500 ft (42 records).
- Spot 39.6389, -105.336; May; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.6389&lng=-105.336&radius=2&month=5&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Berrian Mountain, 9,151 ft: [source](https://www.wikidata.org/wiki/Q4894686). Land 8 miles either side, north to south.
- Yellow-bellied marmot (_Marmota flaviventris_): half its sightings 3,547 to 9,905 ft. [Taxon](https://www.inaturalist.org/taxa/46086), [photo](https://www.inaturalist.org/photos/32635) (CC BY, Alan Vernon).
- Pygmy nuthatch (_Sitta pygmaea_): half its sightings 1,562 to 7,385 ft. [Taxon](https://www.inaturalist.org/taxa/14816), [photo](https://www.inaturalist.org/photos/439572696) (CC BY, JD Flores).
- Wapiti (_Cervus canadensis_): half its sightings 1,004 to 6,588 ft. [Taxon](https://www.inaturalist.org/taxa/204114), [photo](https://www.inaturalist.org/photos/47786042) (CC BY-SA, Fluff Berger).
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- Black-billed magpie (_Pica hudsonia_): half its sightings 2,178 to 6,109 ft. [Taxon](https://www.inaturalist.org/taxa/143853), [photo](https://www.inaturalist.org/photos/209864875) (CC BY, Bob Virag).
- Pine siskin (_Spinus pinus_): half its sightings 322 to 3,743 ft. [Taxon](https://www.inaturalist.org/taxa/145304), [photo](https://www.inaturalist.org/photos/1568353) (CC BY, Bill Keim).

#### More 133: Sierra Madre (California)

- Answer 827 ft (published in feet): [source](https://en.wikipedia.org/wiki/Sierra_Madre%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q174026). Tiles at the spot 866 ft. The six's own records there: 633 to 1,463 ft (52 records).
- Spot 34.16472, -118.05083; April; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=34.16472&lng=-118.05083&radius=2&month=4&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Waterman Mountain, 8,041 ft: [source](https://www.wikidata.org/wiki/Q7974334). Land 16 miles either side, southwest to northeast.
- Band-tailed pigeon (_Patagioenas fasciata_): half its sightings 335 to 5,623 ft. [Taxon](https://www.inaturalist.org/taxa/3108), [photo](https://www.inaturalist.org/photos/29596420) (CC0, Anne Parsons).
- White-lined sphinx (_Hyles lineata_): half its sightings 512 to 3,944 ft. [Taxon](https://www.inaturalist.org/taxa/49348), [photo](https://www.inaturalist.org/photos/280598) (CC BY, John Hibbard).
- House finch (_Haemorhous mexicanus_): half its sightings 171 to 2,044 ft. [Taxon](https://www.inaturalist.org/taxa/199840), [photo](https://www.inaturalist.org/photos/1995971) (CC BY, Laura Clark).
- Western fence lizard (_Sceloporus occidentalis_): half its sightings 187 to 1,329 ft. [Taxon](https://www.inaturalist.org/taxa/36204), [photo](https://www.inaturalist.org/photos/723341) (CC BY, John Hibbard).
- California towhee (_Melozone crissalis_): half its sightings 72 to 814 ft. [Taxon](https://www.inaturalist.org/taxa/73044), [photo](https://www.inaturalist.org/photos/22564424) (CC BY, Bill Levine).
- Eastern fox squirrel (_Sciurus niger_): half its sightings 203 to 883 ft. [Taxon](https://www.inaturalist.org/taxa/46020), [photo](https://www.inaturalist.org/photos/2022921) (CC BY, Laura Clark).

#### More 145: Tara Hills (California)

- Answer 92 ft (published in feet): [source](https://www.wikidata.org/wiki/Q3289792); [Wikidata item](https://www.wikidata.org/wiki/Q3289792). Tiles at the spot 92 ft. The six's own records there: 82 to 105 ft (27 records).
- Spot 37.99361, -122.31639; January; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=37.99361&lng=-122.31639&radius=2&month=1&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Tamalpais, 2,579 ft: [source](https://en.wikipedia.org/wiki/Mount_Tamalpais). Land 18 miles either side, west to east.
- White-crowned sparrow (_Zonotrichia leucophrys_): half its sightings 95 to 1,752 ft. [Taxon](https://www.inaturalist.org/taxa/9176), [photo](https://www.inaturalist.org/photos/27928) (CC BY, Mike Baird).
- Canvasback (_Aythya valisineria_): half its sightings 43 to 1,447 ft. [Taxon](https://www.inaturalist.org/taxa/7057), [photo](https://www.inaturalist.org/photos/175681747) (CC BY, Daniel Levitis).
- Red-tailed hawk (_Buteo jamaicensis_): half its sightings 144 to 1,280 ft. [Taxon](https://www.inaturalist.org/taxa/5212), [photo](https://www.inaturalist.org/photos/1504754) (CC BY, Bill Keim).
- Yellow-rumped warbler (_Setophaga coronata_): half its sightings 105 to 1,224 ft. [Taxon](https://www.inaturalist.org/taxa/145245), [photo](https://www.inaturalist.org/photos/442752262) (CC BY, Dan Vickers).
- California gull (_Larus californicus_): half its sightings 3 to 1,070 ft. [Taxon](https://www.inaturalist.org/taxa/4385), [photo](https://www.inaturalist.org/photos/31632108) (CC BY, Bill Levine).
- Bufflehead (_Bucephala albeola_): half its sightings 16 to 932 ft. [Taxon](https://www.inaturalist.org/taxa/6993), [photo](https://www.inaturalist.org/photos/13398883) (CC BY, Laura Clark).

#### More 148: Indian Wells (California)

- Answer 89 ft (published in feet): [source](https://en.wikipedia.org/wiki/Indian_Wells%2C_California); [Wikidata item](https://www.wikidata.org/wiki/Q490714). Tiles at the spot 174 ft. The six's own records there: 154 to 180 ft (58 records).
- Spot 33.71583, -116.34111; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=33.71583&lng=-116.34111&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Toro Peak, 8,717 ft: [source](https://www.wikidata.org/wiki/Q7826170). Land 17 miles either side, south to north.
- Gray bird grasshopper (_Schistocerca nitens_): half its sightings 325 to 2,641 ft. [Taxon](https://www.inaturalist.org/taxa/52158), [photo](https://www.inaturalist.org/photos/15439403) (CC BY, Bill Levine).
- Queen (_Danaus gilippus_): half its sightings 128 to 2,303 ft. [Taxon](https://www.inaturalist.org/taxa/51743), [photo](https://www.inaturalist.org/photos/15937210) (CC BY, Laura Clark).
- Long-tailed brush lizard (_Urosaurus graciosus_): half its sightings 279 to 1,670 ft. [Taxon](https://www.inaturalist.org/taxa/36121), [photo](https://www.inaturalist.org/photos/82720381) (CC BY, Diana).
- Citrus cicada (_Diceroprocta apache_): half its sightings 715 to 2,047 ft. [Taxon](https://www.inaturalist.org/taxa/119925), [photo](https://www.inaturalist.org/photos/5057948) (CC BY, Jason Eckberg).
- Bobcat (_Lynx rufus_): half its sightings 367 to 1,677 ft. [Taxon](https://www.inaturalist.org/taxa/41976), [photo](https://www.inaturalist.org/photos/12365881) (CC BY, Laura Clark).
- Mediterranean house gecko (_Hemidactylus turcicus_): half its sightings 118 to 735 ft. [Taxon](https://www.inaturalist.org/taxa/34435), [photo](https://www.inaturalist.org/photos/7204236) (CC BY-SA, Meghan Cassidy).

#### More 160: Summit Lake (Lassen Volcanic National Park, California)

- Answer 6,680 ft (published in feet): [source](https://www.wikidata.org/wiki/Q7348621); [Wikidata item](https://www.wikidata.org/wiki/Q7348621). Tiles at the spot 6,680 ft. The six's own records there: 6,677 to 6,834 ft (76 records).
- Spot 40.4927, -121.423; July; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=40.4927&lng=-121.423&radius=2&month=7&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Lassen Peak, 10,457 ft: [source](https://en.wikipedia.org/wiki/Lassen_Peak). Land 5 miles either side, west to east.
- Large hellebore pug (_Eupithecia cretaceata_): half its sightings 551 to 5,942 ft. [Taxon](https://www.inaturalist.org/taxa/219800), [photo](https://www.inaturalist.org/photos/133969473) (CC0, Ben Keen).
- Pink-faced jewel beetle (_Buprestis lyrata_): half its sightings 673 to 5,758 ft. [Taxon](https://www.inaturalist.org/taxa/132091), [photo](https://www.inaturalist.org/photos/3063011) (CC BY, Katja Schulz).
- Wandering tiger moth (_Spilosoma vagans_): half its sightings 486 to 5,358 ft. [Taxon](https://www.inaturalist.org/taxa/209783), [photo](https://www.inaturalist.org/photos/299433118) (CC BY, Laura Gaudette).
- Mule deer (_Odocoileus hemionus_): half its sightings 381 to 4,810 ft. [Taxon](https://www.inaturalist.org/taxa/42220), [photo](https://www.inaturalist.org/photos/599531703) (CC BY, Wendy McCrady).
- California tortoiseshell (_Nymphalis californica_): half its sightings 1,217 to 5,210 ft. [Taxon](https://www.inaturalist.org/taxa/49920), [photo](https://www.inaturalist.org/photos/39964462) (CC0, Andy Kleinhesselink).
- Common golden-mantled ground squirrel (_Callospermophilus lateralis_): half its sightings 6,493 to 9,114 ft. [Taxon](https://www.inaturalist.org/taxa/180010), [photo](https://www.inaturalist.org/photos/4859897) (CC BY-SA, Judy Gallagher).

#### More 162: Hoosier Pass (Colorado)

- Answer 11,542 ft (published in feet): [source](https://www.wikidata.org/wiki/Q5898603); [Wikidata item](https://www.wikidata.org/wiki/Q5898603). Tiles at the spot 11,539 ft. The six's own records there: 11,529 to 12,336 ft (25 records).
- Spot 39.3617, -106.062; August; [the records within 2 km that month](https://www.inaturalist.org/observations?lat=39.3617&lng=-106.062&radius=2&month=8&quality_grade=research&iconic_taxa=Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca).
- High point Mount Lincoln, 14,280 ft: [source](https://www.wikidata.org/wiki/Q502645). Land 5 miles either side, west to east.
- Draco skipper (_Polites draco_): half its sightings 3,753 to 9,728 ft. [Taxon](https://www.inaturalist.org/taxa/228493), [photo](https://www.inaturalist.org/photos/407738952) (CC BY, Russell Pfau).
- American pika (_Ochotona princeps_): half its sightings 5,925 to 11,089 ft. [Taxon](https://www.inaturalist.org/taxa/43188), [photo](https://www.inaturalist.org/photos/576126020) (CC BY, Jared Shorma).
- Rocky Mountain parnassian (_Parnassius smintheus_): half its sightings 6,552 to 9,993 ft. [Taxon](https://www.inaturalist.org/taxa/68279), [photo](https://www.inaturalist.org/photos/85083622) (CC BY, Bob Walker).
- Shasta blue (_Icaricia shasta_): half its sightings 8,271 to 11,355 ft. [Taxon](https://www.inaturalist.org/taxa/520407), [photo](https://www.inaturalist.org/photos/221799442) (CC0, Dan Fitzgerald (Fitz)).
- Common golden-mantled ground squirrel (_Callospermophilus lateralis_): half its sightings 6,493 to 9,114 ft. [Taxon](https://www.inaturalist.org/taxa/180010), [photo](https://www.inaturalist.org/photos/4859897) (CC BY-SA, Judy Gallagher).
- Mead's sulphur (_Colias meadii_): half its sightings 10,778 to 12,142 ft. [Taxon](https://www.inaturalist.org/taxa/142775), [photo](https://www.inaturalist.org/photos/56936759) (CC BY-SA, Robert Webster).

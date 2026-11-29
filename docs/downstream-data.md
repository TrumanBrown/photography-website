# Downstream: the data behind today's drops and More drops

Built 2026-11-29 by `npm run build:downstream` (scripts/build-downstream.mjs). Plain-words summary first, then the numbers, then a sample for an independent audit.

## The counts

- Today's drops: 180 rounds, so the daily list runs 180 days from 2026-11-28 before it repeats. The first 16 are the ones that went live on launch day, in the same order.
- More drops: 410 rounds, never used by the daily list. At ten a day, a keen player meets a repeat after 41 days.
- Closed basins (It never gets there): 26 of today's drops and 48 More drops.

## Where they end

| Water | Today's drops | More drops |
| --- | --- | --- |
| Gulf of Mexico | 25 | 64 |
| Chesapeake Bay | 25 | 63 |
| Pacific Ocean | 23 | 62 |
| Atlantic Ocean | 14 | 38 |
| Long Island Sound | 14 | 37 |
| Gulf of Maine | 13 | 33 |
| Delaware Bay | 8 | 22 |
| Great Salt Lake | 7 | 17 |
| San Francisco Bay | 7 | 15 |
| Puget Sound | 14 | 7 |
| Pyramid Lake | 4 | 9 |
| Humboldt Sink | 5 | 8 |
| Albemarle Sound | 3 | 7 |
| Pamlico Sound | 2 | 6 |
| Sevier Lake | 2 | 5 |
| Salton Sea | 2 | 4 |
| Monterey Bay | 1 | 5 |
| Badwater Basin | 2 | 2 |
| Mono Lake | 2 | 1 |
| Strait of Juan de Fuca | 1 | 2 |
| Narragansett Bay | 2 | 1 |
| Carson Sink | 1 | 1 |
| Honey Lake | 1 | 1 |
| Massachusetts Bay | 1 | 0 |
| Salish Sea | 1 | 0 |

## What the spots are

| Kind | Today's drops | More drops |
| --- | --- | --- |
| summit | 91 | 119 |
| town | 47 | 159 |
| lake | 34 | 104 |
| pass | 5 | 28 |
| place | 1 | 0 |
| park | 1 | 0 |
| valley | 1 | 0 |

States: 43 of the lower 48, and the District of Columbia. None from Arizona (none routed: drains mostly to the Colorado, left out at the border); Louisiana (5 routed, none passed: its tries split down the Atchafalaya or ended in the Rigolets, which no gauge or Wikidata mouth confirms); Michigan (none routed: drains to the Great Lakes, left out); New Mexico (1 routed, none passed: drains mostly to the Rio Grande, left out at the border); North Dakota (none routed: the Red River side runs to Canada, and the Missouri side wasn't reached before routing stopped).

## How the spots were found and checked

1. Candidates: every place in the lower 48 with a GNIS feature and an English Wikipedia article, by Wikidata (GNIS ID P590): mountains and summits, passes, lakes and reservoirs, and towns of 2,500 people or more. Parks aren't in GNIS's current names file, so the only park is Grant Park from launch day. The best known of each kind in every half-degree cell made 4,297 candidates.
2. Where each drops: on a town or a lake at its GNIS point; 600 m down the north, east, south or west side of a summit or a pass, named for that side. A summit or a pass takes the side that ends somewhere rarer in the set.
3. The screen: the NHDPlus catchment under each drop (the USGS geoserver) and where its network ends. Drops that end in the Great Lakes, at the Canadian or Mexican border (the Colorado and the Rio Grande among them), inland anywhere but a known closed basin, or in Lake Pontchartrain or the Straits of Florida, were left out before any route was built.

| Screen result (drops, counting each side of a summit) | Drops |
| --- | --- |
| ends in Gulf of Mexico | 2558 |
| at the border | 1134 |
| ends in Pacific Ocean | 1026 |
| inland, not a known closed basin | 728 |
| ends in Atlantic Ocean | 381 |
| Great Lakes | 286 |
| ends in Chesapeake Bay | 260 |
| ends in San Francisco Bay | 206 |
| ends in Gulf of Maine | 166 |
| no NHDPlus catchment (a sink catchment or off the network) | 113 |
| ends in Long Island Sound | 81 |
| ends in Delaware Bay | 74 |
| ends in Puget Sound | 70 |
| ends in Great Salt Lake | 63 |
| Bay of Fundy | 48 |
| ends in Humboldt Sink | 40 |
| ends in Monterey Bay | 39 |
| ends in Sevier Lake | 34 |
| ends in Albemarle Sound | 33 |
| ends in Badwater Basin | 24 |
| ends in Pyramid Lake | 23 |
| ends in Salton Sea | 20 |
| ends in Carson Sink | 18 |
| ends in Honey Lake | 17 |
| ends in Pamlico Sound | 13 |
| ends in Massachusetts Bay | 10 |
| ends in Salish Sea | 9 |
| ends in Strait of Juan de Fuca | 8 |
| Straits of Florida | 5 |
| ends in Mono Lake | 4 |
| ends in Lake Abert | 4 |

4. The full route and every automatic check, the audit's checks made automatic. A round that fails any of them is left out:

| Check | What it compares | Rounds it rejected |
| --- | --- | --- |
| Wikidata's mouth for the last river doesn't agree | Wikidata's mouth (P403) for the last river against the sea Natural Earth puts at the end | 156 |
| No USGS gauge confirms a long stretch or the last river | every stream stretch of 30 km (19 miles) or more, and the last river, needs a gauge with its name | 132 |
| Water left unnamed after the first named stream | NHDPlus, its lakes and NHD high resolution | 109 |
| A lake that isn't on the river network | a lake's drop has to reach the lake or its outlet within 0.6 km | 51 |
| Runs through a canal, a pipe or along the coast | NHDPlus feature types; a river kept its own name through a dam or a channelized stretch is allowed | 43 |
| A USGS gauge names a different water there | the USGS gauges on the route (NLDI navigation/DM/nwissite), named by USGS field offices, against the waters on the card, in order | 34 |
| Too short for two clues | under 7 miles to the end | 34 |
| The spot doesn't match its GNIS place | the drop against its GNIS point, the side named, and Wikipedia's coordinates | 32 |
| A ditch, a drain or a canal on the card | the names on the card, whatever NHDPlus calls the channel | 27 |
| Too close to a divide to be sure of the side | points 200 m round the drop, and the NLDI raindrop trace on the 30 m flow grid | 26 |
| A gap in the route or no end | each flowline starts where the last ended, and the last is a terminal | 25 |
| A stream doesn't end at its GNIS mouth | each stream's GNIS point (its mouth) against where the route leaves it, within 8 km; the last one only has to pass within 30 km, since the route runs on to the sea's edge | 23 |
| Meets the border with Canada or Mexico | every route vertex against Natural Earth's land borders | 23 |
| NHD high resolution names the lake differently | each lake on the card against the names of the NHD high resolution lakes its stretch crosses, since NHDPlus V2 put a nearby pond's name on some big lakes | 21 |
| Couldn't be built |  | 5 |
| A historical name on the card | GNIS's names marked historical, for a feature that's gone | 2 |
| A name isn't GNIS's current name for its ID | each water's GNIS ID from NHDPlus against the 2026 GNIS national file | 2 |
| Implausibly long for the distance | more than six times the straight line from the drop to the end | 1 |

Of 1121 candidate drops built in full, 635 passed every check. A round can fail more than one, so the column adds up to more than the rounds left out.

## The second audit's rules

The second audit's findings became rules for every round, and `--repair` checked every planned day and More drop again under them. 10 days and 22 More drops failed. Each failed day took the best More drop that keeps its neighbours' waters and states apart, so the other days stay where they were (10 days refilled). 36 pass drops moved down the steepest way off their pass.

| What left a round out | Days | More drops |
| --- | --- | --- |
| The river is usually dry before its end | 4 | 8 |
| NHD high resolution names the stream differently | 2 | 4 |
| Most of the water is diverted elsewhere | 1 | 4 |
| A stream doesn't end at its GNIS mouth | 2 | 2 |
| Wikidata's mouth for the last river doesn't agree | 1 | 3 |
| No way down from the pass on 3DEP | 1 | 3 |
| Meets the border with Canada or Mexico | 1 | 1 |
| A gap in the route or no end | 1 | 0 |
| A name isn't GNIS's current name for its ID | 0 | 1 |

Rules that fix a card instead of leaving the round out: a lake on the card keeps its name to its outlet (the Truckee starts at Tahoe City); a stretch under 3 km that ends at the previous stream's GNIS mouth, or a drowned channel in a reservoir, is the stream before it (the Allegheny between the Monongahela and the Ohio, Little Beaverdam Creek in Hartwell Lake); a stream's name kept past its GNIS mouth becomes the next water from that water's GNIS source (Santa Ysabel Creek into the San Dieguito River); a delta slough at the very end is the river; a name GNIS has restored in a Native language goes beside the one on the maps (General Creek (dukMéʔem wáťa)); a lake row ends at its own outlet, by NHD high resolution's lake at each flowline, so a chain of lakes gets a row each (Mooselookmeguntic, Upper and Lower Richardson Lakes); a river comes back on the card after a lake on it (the American River below Lake Natoma); and a reservoir a card note names is on the card (Schoharie Reservoir).

Notes on the card, each from a Wikipedia line the build checks:

- About a third of the Truckee is taken at Derby Dam to farms in the Lahontan Valley. (13 rounds)
- Some of the Humboldt is taken for irrigation near Lovelock, and the lake in the Humboldt Sink comes and goes. (13 rounds)
- The Sevier is used so much for irrigation that Sevier Lake is usually dry. (7 rounds)
- The Whitewater often runs on the surface in its upper canyon, but its water reaches the Salton Sea in rare floods. (4 rounds)
- The Amargosa is dry on the surface for most of its course, so the drop reaches Badwater Basin after a cloudburst. (4 rounds)
- Below Lahontan Dam much of the Carson is used for irrigation around Fallon, and only a little goes on to the Carson Sink. (2 rounds)
- Below Litchfield the Susan River runs through canals and levees built for irrigation, and Honey Lake comes and goes. (2 rounds)
- Most of Schoharie Reservoir's water goes to New York City by the Shandaken Tunnel. (2 rounds)
- Los Angeles still takes water from Lee Vining Creek for its aqueduct, but a 1994 state order keeps the creek flowing into Mono Lake, so the drop ends there. (1 round)
- Most of Rondout Reservoir's water goes to New York City by the Delaware Aqueduct. (1 round)

## The third and fourth audits' rules

The third and fourth audits' findings are rules for every round too. None of them leaves a round out: all 180 days and 410 More drops pass under them, each day where it was. What each rule changed, in rounds:

| Rule | Days | More drops | What it changed |
| --- | --- | --- | --- |
| A lake row ends at its own outlet, a row for each lake | 13 | 20 | Lower Richardson Lake no longer runs over Mooselookmeguntic and Upper Richardson, Truman Reservoir over Lake of the Ozarks, Squantz Pond over Lake Candlewood or Lake Lillinonah over Lake Zoar. The next lake gets its own row, and a river of a kilometre or more between two lakes gets its own (the Housatonic from Shepaug Dam to Lake Zoar) |
| A river comes back on the card below a lake on it | 2 | 1 | Schoharie Creek below Schoharie Reservoir, the Wanaque River below Wanaque Reservoir. Before, the river was left off below the lake |
| A drowned stream's name in a lake is the lake | 2 | 0 | Takes off a stream's row that is really a drowned channel the drop meets inside a lake: Scott Camp Creek in Lake Siskiyou, the South River's last 2 miles in Jackson Lake |
| A lake row runs as far as NHD high resolution has the lake | 10 | 17 | Where a lake starts and ends comes from NHD high resolution's outline at each flowline, not NHDPlus's marks, which miss parts of some lakes (the fourth audit). Shasta Lake now starts about 20 miles further up the Pit River arm, Tenkiller Ferry Lake runs to its dam, and the American River from Folsom Dam into Lake Natoma is the lake, so the river shows once, below it |
| A stream that ends out in a reservoir ends where it enters | 8 | 17 | Adds the reservoir the stream flows into: Folsom Lake on Pyramid Peak's card, Shasta Lake below the Pit River, Umbagog Lake below the Rapid River, Leesville Lake, Prineville Reservoir, Rollins Reservoir |
| A drop out in its own lake starts with that lake | 16 | 43 | A drop more than half a mile out in its own lake, by NHD high resolution's outline, starts with that lake, not the river's name through it: Shasta Lake instead of the Pit River, Lake Austin instead of the Colorado, Lake Talquin, Lake Entiat and Leesville Lake |
| A reservoir a card note names is on the card | 3 | 0 | Adds Schoharie Reservoir to Hunter Mountain's card, and Schoharie and Rondout Reservoirs to their own |
| A height under 50 ft is to the foot | 7 | 16 | Elizabeth City reads 3 ft, not 0 |

The search for dry rivers missed the Whitewater because it looked for dry, dries and diverted, and the Whitewater's article says "During rare floods, surface water may reach" the Salton Sea. It now also looks for rare floods, intermittent water, seldom, ephemeral and "may reach", and the last river of every closed basin was read again. That added the Whitewater's note and Honey Lake's.

The third audit's NHD high resolution scan timed out on about 90 points. It was run again on every lake row and every stream row under 3 miles between two others (477 rows), through the builder's cached fetch with retries and one request at a time per host: none failed. Of the 31 stream rows whose middle has only another name within 200 ft, nearly all are short rows at a confluence, where the creek's name is at the row's start and the bigger river's at its end (Dixie Creek, Spring River, The Cutoff, Wills Creek). The fourth audit checked the rest by hand and found them right: Lassen Peak's half-mile Deer Creek, South Fork Rock Creek on Marys Peak, Summit Creek into Crescent Lake, and the creeks whose last few hundred feet are inside a lake (Mount Shasta's Cold Creek, Scottsboro's Roseberry Creek).

Still open after the fourth audit, none of them a wrong answer:

- Lake rows that run a mile or two past where NHD high resolution ends the lake, into the next one: Lake Austin to 8 mi (Tom Miller Dam is at 6.4), Upper Richardson Lake, North Twin Lake. The outline only grows a lake row, it doesn't trim one.
- Reservoirs a river runs through with no row of their own, so cards differ: Shasta Lake on the Sacramento cards (Castle Lake, Mount Shasta, Lake Siskiyou), Lake Lillinonah and Lake Zoar on Pond Mountain, Dexter Reservoir under Lookout Point, Monksville Reservoir, Aziscohos Lake on Parmachenee, Big Cliff, Rocky Gorge, Pond in the River and Redfish Lake.
- Names a player may know differently: Lake Candlewood is GNIS's name, but the gauges, Wikipedia and Connecticut say Candlewood Lake. Vandalia Lake is Vandalia Municipal Reservoir in NHD high resolution.
- The Whitewater note opens with the upper canyon, which the valley drops (Palm Springs, Cathedral City, Palm Desert) never see.
- Goshen and Mona Reservoirs: NHD high resolution calls the route above Utah Lake Currant Creek to about 4.9 mi and Pinyon Creek only for the last half mile.
- El Capitan Lake and Lake Hodges are drinking-water reservoirs held below their spillways, with no note.
- Tidal Basin reads -1 ft (3DEP -0.9 ft) for water at about sea level.
- Two lake spots only just count as out in their lake: Peace Valley Reservoir (about 0.75 mi) and Lake Siskiyou (0.5 mi).

## What was looked at by eye

- The first 16 rounds, by hand and by the independent audit of 2026-11-28 (its fixes are in the builder).
- Forty generated rounds picked at random before the final build, each answer drawn on the map with the card beside it: the route on the map against the waters on the card, the mouth, the line under it and the spot's name. That review added three checks: a ditch or a canal on the card, a lake whose drop doesn't start in the lake or its outlet (Walden Pond has no stream out), and the line under the mouth now says only the river's mouth and its state, because Wikidata's bay for the San Diego River is Mission Bay while Wikipedia says it ends near the entrance to it.
- The audit sample below, read the same way. Bridgton's card went through "Stevens Pond" and "Sebago Lake Basin", NHDPlus V2's names for Long Lake and Sebago Lake, which no gauge or GNIS ID check could see. That added two checks: each stream's GNIS mouth against where the route leaves it, and each lake's name against NHD high resolution along the same stretch. Between them they found 43 more candidates with a wrong or unconfirmed name (Moosehead Lake as "Frog Pond", a "North Fork" with a West Virginia GNIS ID in Virginia, Eagle Lake, which Wikipedia calls endorheic, leaving down its 1923 tunnel to Willow Creek, and a card that went from the North Raccoon straight into the Des Moines with no Raccoon River), and the sample was drawn again from what was left.
- A second independent audit of 2026-11-28 drew its own 143 rounds (Python's random seed 7319, plus every closed basin and every round the build log notes) and scanned the whole file. It found 30 rounds to fix, most of them by rule: water diverted out of the basin with nothing on the card, a river that usually dries up first, rows for water the drop never flows through (the Allegheny between the Monongahela and the Ohio, a drowned creek's mouth in a lake, a stream's name kept past its mouth), the Truckee starting in the middle of Lake Tahoe, Narragansett Bay called the Atlantic, and pass drops up the flank of the next peak. Each became a rule for every round (below, and "The second audit's rules").
- A third independent audit drew another 143 (seed 4417, every note, every pass, and its own scans of every lake row against NHD high resolution) and found 13 to fix: lake names run over the next lake by the rule that a lake keeps its name to its outlet, the American River left off below Lake Natoma because a water could only be listed once, a drowned creek mouth in Lake Siskiyou, the Whitewater River's rare floods with no note, and Hunter Mountain's card leaving out the reservoir its note names. Each became a rule. The search for diversions missed the Whitewater because it looked for words like dry and diverted, not "rare floods"; it now also looks for rare floods, intermittent water and "may reach", and every closed basin's last river was read again.
- A fourth independent audit checked the 103 changed rounds, walked every lake spot's route against NHD high resolution's outline, and tested all 590 drops for one inside a lake its card doesn't start with. It found 10 to fix, from one cause: the lake rules trusted NHDPlus's marks for which flowlines are in a lake, and those miss parts of some lakes (the Pit River arm of Shasta Lake, upper Tenkiller Ferry Lake, five reservoir spots). Lakes now start and end by NHD high resolution's outline.
- Every failure reason in the build log, to find checks that were too strict (a gauge at a confluence filed on the river below it, a reservoir's gauge at its dam, GNIS renumbering a river, GNIS's own name for the Atchafalaya's lower course) or too loose (a GNIS Civil feature like "City of Seattle" for a town, a historical lake).
- The phone and laptop layouts, today's drop and More drops to the tenth, in both themes.

## Known weak spots

- Lengths of the generated rounds aren't checked against published figures, as the first 16 were. They're NHDPlus's lengths along every bend at 1:100,000, which run longer than most published lengths for a river that meanders.
- The gauges confirm each water's name and order, give or take 12 km at a confluence (30 km for a reservoir's or a mouth's gauge), not the exact point where one water becomes the next.
- The sea's name comes from Natural Earth's marine areas, agreed by Wikidata's mouth for the last river. Natural Earth draws the big bays and sounds (Chesapeake, Delaware, Long Island Sound, Puget Sound, San Francisco Bay, the Gulf of Maine, Albemarle and Pamlico) and calls the rest of the coast the Atlantic or the Pacific. Narragansett Bay is added by hand (HEADLINE_BAYS). A smaller bay (Newark Bay, Tillamook Bay) goes on the line under the sea, "in Tillamook Bay, Oregon", when Wikidata's mouth for the last river is that bay, GNIS has it within 15 km of the end, and the river's article says it flows into it.
- Four closed basins are dry beds most of the year (Humboldt Sink, Carson Sink, Sevier Lake, Badwater Basin), and much of the Sevier, the Carson and the Humboldt is taken for irrigation before it gets there. Their rounds say so on the card, with the Wikipedia line it comes from in the builder. The drop never reaches the sea either way. Natural Earth doesn't draw them, so a pin there is scored on the river's end, not on the lake bed.
- A summit's drop is 600 m from its GNIS point. On a broad top that's still near the summit, and the height on the card is the drop's (3DEP), not the summit's. A pass's drop goes down the steepest way off the pass instead, on a 60 m grid of 3DEP heights, so it's always below the pass and its side is the compass point it ends on.
- The diversions and dry rivers come from a search of the Wikipedia article of every water on every card, so a diversion no article mentions, or one on a lake with no article, isn't caught.
- A town's drop is its GNIS point, usually downtown, and runs straight to the nearest NHDPlus stream; in a city the rain really goes down a storm drain first.
- NHDPlus V2 dates from 2012: a dam removed since (the Elwha's, on launch day's Hurricane Hill) or a channel moved can still be in it.
- Only the first 16 have a hand-written fact. The rest have none rather than an unchecked one.
- Spots come only from places with an English Wikipedia article, so remote country with few articles has fewer drops, and parks aren't in GNIS's current file.

## The audit sample

Forty rounds picked at random (seed 20261129, so the same forty come back on a rebuild; the first sample used 20261128), with each one's sources:

1. Aloha, Oregon (More drops, `aloha-oregon`). Drop at 45.4943, -122.8670, 220 ft. Beaverton Creek (1 mi), Rock Creek (5 mi), Tualatin River (9 mi), Willamette River (48 mi), Columbia River (76 mi), then Pacific Ocean at the mouth of the Columbia, by Astoria, 174 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/23804898/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/23804898/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-122.8670454&y=45.4942838&units=Feet&wkid=4326) · [GNIS 1116889](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1116889) · [Wikipedia](https://en.wikipedia.org/wiki/Aloha%2C_Oregon)
2. Slipdown Mountain, east side, Texas (today's drop, `slipdown-mountain-east-side-texas`). Drop at 32.9441, -97.9063, 1,320 ft. Gourdneck Creek (0 mi), Clear Fork Trinity River (12 mi), West Fork Trinity River (60 mi), Trinity River (109 mi), then Gulf of Mexico at the mouth of the Trinity River, Texas, 564 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/1268134/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/1268134/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-97.90625&y=32.9441&units=Feet&wkid=4326) · [GNIS 1347237](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1347237) · [Wikipedia](https://en.wikipedia.org/wiki/Slipdown_Mountain)
3. Crawfish Lake, Oregon (More drops, `crawfish-lake-oregon`). Drop at 44.9352, -118.2652, 6,900 ft. Crawfish Creek (0 mi), North Fork John Day River (4 mi), John Day River (109 mi), Columbia River (292 mi), then Pacific Ocean at the mouth of the Columbia, by Astoria, 507 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/23671733/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/23671733/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-118.2652207&y=44.9351765&units=Feet&wkid=4326) · [GNIS 1140408](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1140408) · [Wikipedia](https://en.wikipedia.org/wiki/Crawfish_Lake_(Grant_County%2C_Oregon))
4. Abilene, Kansas (More drops, `abilene-kansas`). Drop at 38.9172, -97.2139, 1,160 ft. Smoky Hill River (2 mi), Kansas River (42 mi), Missouri River (222 mi), Mississippi River (582 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 1,749 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/18887332/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/18887332/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-97.2139094&y=38.9172216&units=Feet&wkid=4326) · [GNIS 476675](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/476675) · [Wikipedia](https://en.wikipedia.org/wiki/Abilene%2C_Kansas)
5. Bowling Green, Kentucky (today's drop, `bowling-green-kentucky`). Drop at 36.9903, -86.4436, 530 ft. Barren River (2 mi), Green River (32 mi), Ohio River (181 mi), Mississippi River (375 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 1,346 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/4033056/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/4033056/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-86.4436018&y=36.9903199&units=Feet&wkid=4326) · [GNIS 487744](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/487744) · [Wikipedia](https://en.wikipedia.org/wiki/Bowling_Green%2C_Kentucky)
6. Vandalia Lake, Illinois (More drops, `vandalia-lake-illinois`). Drop at 39.0044, -89.1616, 520 ft. Vandalia Lake (0 mi), Bear Creek (3 mi), Kaskaskia River (7 mi), Mississippi River (141 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 1,230 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/13868850/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/13868850/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-89.1615887&y=39.0044412&units=Feet&wkid=4326) · [GNIS 403314](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/403314) · [Wikipedia](https://en.wikipedia.org/wiki/Vandalia_Lake)
7. Provo, Utah (More drops, `provo-utah`). Drop at 40.2338, -111.6585, 4,550 ft. Mill Race (0 mi), Utah Lake (3 mi), Jordan River (23 mi), then Great Salt Lake at the foot of the Jordan River, and no further, 75 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/10376606/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/10376606/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-111.6585337&y=40.2338438&units=Feet&wkid=4326) · [GNIS 1444661](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1444661) · [Wikipedia](https://en.wikipedia.org/wiki/Provo%2C_Utah) · [closed basin](https://en.wikipedia.org/wiki/Great_Salt_Lake)
8. Princeton Meadows, New Jersey (More drops, `princeton-meadows-new-jersey`). Drop at 40.3318, -74.5638, 100 ft. Cranbury Brook (0 mi), Millstone River (3 mi), Raritan River (23 mi), then Atlantic Ocean at the mouth of the Raritan River, New Jersey, 45 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/166177702/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/166177702/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-74.5637662&y=40.3317745&units=Feet&wkid=4326) · [GNIS 1852613](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1852613) · [Wikipedia](https://en.wikipedia.org/wiki/Princeton_Meadows%2C_New_Jersey)
9. Parmachenee Lake, Maine (today's drop, `parmachenee-lake-maine`). Drop at 45.1521, -70.9863, 1,620 ft. Parmachenee Lake (0 mi), Magalloway River (0 mi), Androscoggin River (35 mi), Kennebec River (213 mi), then Gulf of Maine at the mouth of the Kennebec River, Maine, 231 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/19333329/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/19333329/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-70.986337&y=45.1520591&units=Feet&wkid=4326) · [GNIS 573011](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/573011) · [Wikipedia](https://en.wikipedia.org/wiki/Parmachenee_Lake)
10. Sunapee Lake, New Hampshire (More drops, `sunapee-lake-new-hampshire`). Drop at 43.3808, -72.0541, 1,090 ft. Sunapee Lake (0 mi), Sugar River (2 mi), Connecticut River (28 mi), then Long Island Sound at Old Saybrook, Connecticut, 225 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/9331274/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/9331274/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-72.0541359&y=43.3808278&units=Feet&wkid=4326) · [GNIS 871340](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/871340) · [Wikipedia](https://en.wikipedia.org/wiki/Lake_Sunapee)
11. Whoopee Hill, east side, Kentucky (More drops, `whoopee-hill-east-side-kentucky`). Drop at 37.5038, -86.8943, 530 ft. Crooked Pond (0 mi), Rough River (1 mi), Green River (39 mi), Ohio River (110 mi), Mississippi River (304 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 1,274 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/11621428/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/11621428/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-86.89428&y=37.50385&units=Feet&wkid=4326) · [GNIS 506705](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/506705) · [Wikipedia](https://en.wikipedia.org/wiki/Whoopee_Hill)
12. Bartow, Florida (More drops, `bartow-florida`). Drop at 27.8964, -81.8431, 120 ft. Peace River (2 mi), then Gulf of Mexico at the mouth of the Peace River, Florida, 106 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/16801521/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/16801521/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-81.8431374&y=27.8964147&units=Feet&wkid=4326) · [GNIS 278138](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/278138) · [Wikipedia](https://en.wikipedia.org/wiki/Bartow%2C_Florida)
13. Great Sacandaga Lake, New York (today's drop, `great-sacandaga-lake-new-york`). Drop at 43.1417, -74.1776, 770 ft. Great Sacandaga Lake (0 mi), Sacandaga River (21 mi), Hudson River (27 mi), then Atlantic Ocean at the mouth of the Hudson River, New York, 253 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/22297474/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/22297474/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-74.1776256&y=43.1417068&units=Feet&wkid=4326) · [GNIS 973352](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/973352) · [Wikipedia](https://en.wikipedia.org/wiki/Great_Sacandaga_Lake)
14. Castle Mountain, east side, West Virginia (More drops, `castle-mountain-east-side-west-virginia`). Drop at 38.6457, -79.4109, 2,840 ft. Friends Run (2 mi), South Branch Potomac River (6 mi), Potomac River (116 mi), then Chesapeake Bay at the mouth of the Potomac River, Maryland, 406 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/8422780/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/8422780/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-79.41093&y=38.6457&units=Feet&wkid=4326) · [GNIS 1550650](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1550650) · [Wikipedia](https://en.wikipedia.org/wiki/Castle_Mountain_(Pendleton_County%2C_West_Virginia))
15. Big Birch Lake, Minnesota (More drops, `big-birch-lake-minnesota`). Drop at 45.7788, -94.7495, 1,180 ft. Big Birch Lake (0 mi), Little Birch Lake (2 mi), Sylvia Lake (5 mi), Adley Creek (6 mi), Sauk River (11 mi), Mississippi River (85 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 1,992 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/4980172/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/4980172/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-94.7494753&y=45.7788006&units=Feet&wkid=4326) · [GNIS 640079](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/640079) · [Wikipedia](https://en.wikipedia.org/wiki/Big_Birch_Lake)
16. Mount Pleasant, Utah (More drops, `mount-pleasant-utah`). Drop at 39.5469, -111.4555, 5,930 ft. Pleasant Creek (0 mi), San Pitch River (3 mi), Sevier River (52 mi), then Sevier Lake at the foot of the Sevier River, and no further, 237 mi. Card note: "The Sevier is used so much for irrigation that Sevier Lake is usually dry. Water reaches it mostly in wet years."
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/5301927/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/5301927/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-111.4554659&y=39.5469073&units=Feet&wkid=4326) · [GNIS 1430522](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1430522) · [Wikipedia](https://en.wikipedia.org/wiki/Mount_Pleasant%2C_Utah) · [closed basin](https://en.wikipedia.org/wiki/Sevier_Lake)
17. Gold Mountain, south side, Washington (More drops, `gold-mountain-south-side-washington`). Drop at 47.5432, -122.7866, 1,170 ft. Union River (2 mi), then Puget Sound at the mouth of the Union River, Washington, 9 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/24287988/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/24287988/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-122.78662&y=47.54318&units=Feet&wkid=4326) · [GNIS 1520105](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1520105) · [Wikipedia](https://en.wikipedia.org/wiki/Gold_Mountain_(Washington))
18. Loon Lake, Washington (More drops, `loon-lake-washington`). Drop at 48.0449, -117.6224, 2,390 ft. Loon Lake (0 mi), Sheep Creek (1 mi), Colville River (14 mi), Columbia River (69 mi), then Pacific Ocean at the mouth of the Columbia, by Astoria, 756 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/23046271/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/23046271/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-117.622393&y=48.0448763&units=Feet&wkid=4326) · [GNIS 1522445](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1522445) · [Wikipedia](https://en.wikipedia.org/wiki/Loon_Lake_(Washington))
19. Hancock, New York (More drops, `hancock-new-york`). Drop at 41.9540, -75.2805, 920 ft. East Branch Delaware River (0 mi), Delaware River (1 mi), then Delaware Bay at the mouth of the Delaware River, Delaware, 301 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/1752159/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/1752159/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-75.2804502&y=41.9539754&units=Feet&wkid=4326) · [GNIS 952148](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/952148) · [Wikipedia](https://en.wikipedia.org/wiki/Hancock%2C_New_York)
20. Granbury, Texas (More drops, `granbury-texas`). Drop at 32.4421, -97.7942, 740 ft. Lambert Branch (0 mi), Lake Granbury (2 mi), Brazos River (17 mi), then Gulf of Mexico at the mouth of the Brazos River, Texas, 564 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/5499288/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/5499288/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-97.7941967&y=32.4420826&units=Feet&wkid=4326) · [GNIS 1336797](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1336797) · [Wikipedia](https://en.wikipedia.org/wiki/Granbury%2C_Texas)
21. Verdi Peak, north side, Nevada (today's drop, `verdi-peak-north-side-nevada`). Drop at 40.6497, -115.3580, 10,650 ft. Talbot Creek (0 mi), Lamoille Creek (14 mi), Humboldt River (28 mi), then Humboldt Sink at the foot of the Humboldt River, and no further, 445 mi. Card note: "Some of the Humboldt is taken for irrigation near Lovelock, and the lake in the Humboldt Sink comes and goes."
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/10787144/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/10787144/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-115.35802&y=40.64972&units=Feet&wkid=4326) · [GNIS 861846](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/861846) · [Wikipedia](https://en.wikipedia.org/wiki/Verdi_Peak_(Nevada)) · [closed basin](https://en.wikipedia.org/wiki/Humboldt_Sink)
22. Lake Chillisquaque, Pennsylvania (More drops, `lake-chillisquaque-pennsylvania`). Drop at 41.1067, -76.6599, 590 ft. Lake Chillisquaque (0 mi), Middle Branch Chillisquaque Creek (0 mi), Chillisquaque Creek (2 mi), West Branch Susquehanna River (22 mi), Susquehanna River (27 mi), then Chesapeake Bay at the mouth of the Susquehanna River, Maryland, 157 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/8152501/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/8152501/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-76.6599064&y=41.1066945&units=Feet&wkid=4326) · [GNIS 1211962](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1211962) · [Wikipedia](https://en.wikipedia.org/wiki/Lake_Chillisquaque)
23. Rock Creek Butte, east side, Oregon (More drops, `rock-creek-butte-east-side-oregon`). Drop at 44.8167, -118.0960, 7,670 ft. Pine Creek (0 mi), Salmon Creek (12 mi), Powder River (15 mi), Snake River (117 mi), Columbia River (408 mi), then Pacific Ocean at the mouth of the Columbia, by Astoria, 728 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/24210071/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/24210071/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-118.09603&y=44.81667&units=Feet&wkid=4326) · [GNIS 1126169](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1126169) · [Wikipedia](https://en.wikipedia.org/wiki/Rock_Creek_Butte)
24. Alva, Oklahoma (More drops, `alva-oklahoma`). Drop at 36.8050, -98.6665, 1,350 ft. Salt Fork Arkansas River (1 mi), Arkansas River (149 mi), Mississippi River (747 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 1,344 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/21028210/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/21028210/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-98.6664737&y=36.8050308&units=Feet&wkid=4326) · [GNIS 1089605](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1089605) · [Wikipedia](https://en.wikipedia.org/wiki/Alva%2C_Oklahoma)
25. Gifford Hill, south side, New York (More drops, `gifford-hill-south-side-new-york`). Drop at 42.7721, -76.2030, 1,780 ft. Cold Brook (0 mi), West Branch Tioughnioga River (8 mi), Tioughnioga River (15 mi), Chenango River (48 mi), Susquehanna River (62 mi), then Chesapeake Bay at the mouth of the Susquehanna River, Maryland, 400 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/9422331/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/9422331/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-76.20298&y=42.77214&units=Feet&wkid=4326) · [GNIS 951080](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/951080) · [Wikipedia](https://en.wikipedia.org/wiki/Gifford_Hill_(Onondaga_County%2C_New_York))
26. Mount Dana, north side, California (today's drop, `mount-dana-north-side-california`). Drop at 37.9051, -119.2212, 11,470 ft. Tioga Lake (2 mi), Lee Vining Creek (4 mi), then Mono Lake at the foot of Lee Vining Creek, and no further, 16 mi. Card note: "Los Angeles still takes water from Lee Vining Creek for its aqueduct, but a 1994 state order keeps the creek flowing into Mono Lake, so the drop ends there."
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/20287324/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/20287324/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-119.22125&y=37.90511&units=Feet&wkid=4326) · [GNIS 1655123](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1655123) · [Wikipedia](https://en.wikipedia.org/wiki/Mount_Dana) · [closed basin](https://en.wikipedia.org/wiki/Mono_Lake)
27. Aledo, Illinois (More drops, `aledo-illinois`). Drop at 41.1998, -90.7493, 730 ft. Pike Run (1 mi), Pope Creek (5 mi), Mississippi River (21 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 1,422 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/6960133/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/6960133/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-90.7493063&y=41.1997568&units=Feet&wkid=4326) · [GNIS 403393](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/403393) · [Wikipedia](https://en.wikipedia.org/wiki/Aledo%2C_Illinois)
28. Dayton, Ohio (today's drop, `dayton-ohio`). Drop at 39.7589, -84.1916, 740 ft. Great Miami River (1 mi), Ohio River (81 mi), Mississippi River (565 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 1,535 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/3883702/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/3883702/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-84.1916069&y=39.7589478&units=Feet&wkid=4326) · [GNIS 1064514](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1064514) · [Wikipedia](https://en.wikipedia.org/wiki/Dayton%2C_Ohio)
29. Long Pond, New York (More drops, `long-pond-new-york`). Drop at 42.4193, -75.8450, 1,240 ft. Long Pond (0 mi), Pond Brook (1 mi), Genegantslet Creek (3 mi), Chenango River (13 mi), Susquehanna River (32 mi), then Chesapeake Bay at the mouth of the Susquehanna River, Maryland, 370 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/9423815/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/9423815/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-75.8450463&y=42.4193341&units=Feet&wkid=4326) · [GNIS 955909](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/955909) · [Wikipedia](https://en.wikipedia.org/wiki/Long_Pond_(Chenango_County%2C_New_York))
30. Elk Pond Mountain, east side, Virginia (More drops, `elk-pond-mountain-east-side-virginia`). Drop at 37.8124, -79.1579, 3,690 ft. Elk Pond Branch (0 mi), North Fork Piney River (1 mi), Piney River (4 mi), Tye River (20 mi), James River (36 mi), then Chesapeake Bay at the mouth of the James River, Virginia, 249 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/8548529/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/8548529/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-79.15793&y=37.81235&units=Feet&wkid=4326) · [GNIS 1483278](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1483278) · [Wikipedia](https://en.wikipedia.org/wiki/Elk_Pond_Mountain)
31. Fairfield Harbour, North Carolina (More drops, `fairfield-harbour-north-carolina`). Drop at 35.0765, -76.9636, 6 ft. Northwest Creek (1 mi), Neuse River (3 mi), then Pamlico Sound at the mouth of the Neuse River, North Carolina, 35 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/10975867/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/10975867/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-76.9635551&y=35.0765492&units=Feet&wkid=4326) · [GNIS 1024777](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1024777) · [Wikipedia](https://en.wikipedia.org/wiki/Fairfield_Harbour%2C_North_Carolina)
32. Caribou Mountain, east side, Idaho (More drops, `caribou-mountain-east-side-idaho`). Drop at 43.0934, -111.3042, 8,710 ft. Iowa Creek (4 mi), McCoy Creek (5 mi), Palisades Reservoir (15 mi), Snake River (29 mi), Columbia River (922 mi), then Pacific Ocean at the mouth of the Columbia, by Astoria, 1,241 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/24442062/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/24442062/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-111.30418&y=43.09337&units=Feet&wkid=4326) · [GNIS 378926](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/378926) · [Wikipedia](https://en.wikipedia.org/wiki/Caribou_Mountain_(Idaho))
33. Connors Lake, South Dakota (More drops, `connors-lake-south-dakota`). Drop at 44.5735, -98.1677, 1,250 ft. Foster Creek (0 mi), James River (5 mi), Missouri River (253 mi), Mississippi River (1,038 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 2,205 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/12696072/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/12696072/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-98.1677219&y=44.5734548&units=Feet&wkid=4326) · [GNIS 1254451](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1254451) · [Wikipedia](https://en.wikipedia.org/wiki/Connors_Lake_(South_Dakota))
34. Telescope Peak, east side, California (today's drop, `telescope-peak-east-side-california`). Drop at 36.1698, -117.0826, 9,820 ft. Amargosa River (16 mi), then Badwater Basin at the foot of the Amargosa River, and no further, 16 mi. Card note: "The Amargosa is dry on the surface for most of its course, so the drop reaches Badwater Basin after a cloudburst."
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/20225199/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/20225199/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-117.08258&y=36.16984&units=Feet&wkid=4326) · [GNIS 250316](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/250316) · [Wikipedia](https://en.wikipedia.org/wiki/Telescope_Peak) · [closed basin](https://en.wikipedia.org/wiki/Badwater_Basin)
35. Grafton Notch, south side, Maine (More drops, `grafton-notch-south-side-maine`). Drop at 44.5880, -70.9456, 1,480 ft. Bear River (0 mi), Androscoggin River (14 mi), Kennebec River (122 mi), then Gulf of Maine at the mouth of the Kennebec River, Maine, 140 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/6710045/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/6710045/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-70.945582&y=44.587964&units=Feet&wkid=4326) · [GNIS 567019](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/567019) · [Wikipedia](https://en.wikipedia.org/wiki/Grafton_Notch)
36. Neutaconkanut Hill, east side, Rhode Island (More drops, `neutaconkanut-hill-east-side-rhode-island`). Drop at 41.8051, -71.4654, 80 ft. Pocasset River (0 mi), Pawtuxet River (4 mi), Providence River (9 mi), then Narragansett Bay at the mouth of the Providence River, Rhode Island, 12 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/6130181/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/6130181/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-71.46535&y=41.80509&units=Feet&wkid=4326) · [GNIS 1218715](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/1218715) · [Wikipedia](https://en.wikipedia.org/wiki/Neutaconkanut_Hill)
37. Glasgow, Montana (More drops, `glasgow-montana`). Drop at 48.1970, -106.6367, 2,090 ft. Cherry Creek (0 mi), Milk River (2 mi), Missouri River (70 mi), Mississippi River (1,820 mi), then Gulf of Mexico past the Head of Passes, below Venice, Louisiana, 2,987 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/12307817/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/12307817/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-106.6367127&y=48.1969637&units=Feet&wkid=4326) · [GNIS 771793](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/771793) · [Wikipedia](https://en.wikipedia.org/wiki/Glasgow%2C_Montana)
38. Echo Summit, east side, Sierra Nevada, California (today's drop, `echo-summit-east`). Drop at 38.8150, -120.0250, 6,740 ft. Upper Truckee River (0 mi), Lake Tahoe (12 mi), Truckee River (32 mi), then Pyramid Lake at the foot of the Truckee, in Nevada, and no further, 147 mi. Card note: "About a third of the Truckee is taken at Derby Dam to farms in the Lahontan Valley. The rest of it ends in Pyramid Lake."
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/8943697/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/8943697/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-120.025&y=38.815&units=Feet&wkid=4326) · [GNIS 259792](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/259792) · [closed basin](https://en.wikipedia.org/wiki/Pyramid_Lake_(Nevada))
39. Sugarloaf Mountain, east side, Maine (today's drop, `sugarloaf-mountain-east-side-maine`). Drop at 45.0317, -70.3057, 3,310 ft. Rapid Stream (0 mi), West Branch Carrabassett River (9 mi), Carrabassett River (13 mi), Kennebec River (36 mi), then Gulf of Maine at the mouth of the Kennebec River, Maine, 139 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/3319626/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/3319626/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-70.3057&y=45.03168&units=Feet&wkid=4326) · [GNIS 576507](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/576507) · [Wikipedia](https://en.wikipedia.org/wiki/Sugarloaf_Mountain_(Maine))
40. Island Pond, New Hampshire (More drops, `island-pond-new-hampshire`). Drop at 43.0681, -72.0850, 1,280 ft. Island Pond (0 mi), North Branch River (2 mi), Contoocook River (16 mi), Merrimack River (51 mi), then Gulf of Maine at the mouth of the Merrimack River, Massachusetts, 151 mi.
   [route](https://api.water.usgs.gov/nldi/linked-data/comid/6763704/navigation/DM/flowlines?f=json&distance=9999) · [gauges](https://api.water.usgs.gov/nldi/linked-data/comid/6763704/navigation/DM/nwissite?f=json&distance=9999) · [height](https://epqs.nationalmap.gov/v1/json?x=-72.08496&y=43.0680767&units=Feet&wkid=4326) · [GNIS 867732](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/867732) · [Wikipedia](https://en.wikipedia.org/wiki/Island_Pond_(Stoddard%2C_New_Hampshire))


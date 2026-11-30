# Narrow nature: ten a day, miles and sounds (data report, 2026-11-28)

The brief asked for a daily list that runs 120 days from November 24 without a repeat and a More
lists pool of 400. Neither target was reached. The build stopped at iNaturalist's daily cap,
which three builders on one connection used up, so this is what got built, what's queued, and
how to finish it.

## What a player sees

- Every distance is in miles: "within 1,400 mi" on the cards and in the readout, the rings' tags,
  the tape on the answer line, "770 mi off" on the verdict and the postcard, and the share text.
  The verdict bands are under 250 miles (near enough), 1,000 (the right part of the world) and
  3,000 (not quite). The answer's pacing is the same as before.
- Sounds: a blip as the pin lands and on each month key, a coin and a blip as a card turns,
  ka-chunk on Lock it in, ticks on the tape, a hum through the hold on a close guess, the hit as
  the finder locks on, a thump as the banner lands, soft ticks as the score counts, a whoosh on
  Next list and a jingle on the tenth More list. A speaker key beside How to play mutes them.
- From November 30 the daily list plays ten new places before it comes back round: Singapore,
  Cape May, Krk, Ras Mohammed, Sinharaja, Christmas Island, Intervales, Roatán, Xishuangbanna and
  Corfu. Today's list and every day before it are unchanged.
- No text on the page is smaller than 13 px (card names, the full list's notes and credits, and
  the phone's "Up to" and "points" were 10.5 to 12.5 px).

## Rounds against the targets

| Set        | Before | Built now | Target       | Queued in day-list-places.json |
| ---------- | ------ | --------- | ------------ | ------------------------------ |
| Daily      | 39     | 49        | 120 (a year) | 78 more places                 |
| More lists | 68     | 68        | 400 (1,000)  | 143 more places                |

With 49 rounds the daily list runs to December 9, 2026 and comes back to list 1's round on
December 10. The 78 queued daily places take it to 127, enough for the 120 days. They have to be
built and shipped before December 10, because rounds added after the list has wrapped change the
days after the wrap. The 143 queued More places would take the pool to 211. About 40 more vetted
candidates and about 580 candidate names that haven't been looked up yet are in the work folder,
which is where the rest of the 400 would come from.

## Sources

- Clues: iNaturalist research-grade observations through its API v1, the same calls and rules as
  before: the place's species that month with two or more records, their reach from 17 rings, the
  native, introduced and endemic labels by majority of the place's flagged records.
- Facts: each species' Wikipedia article, written by hand and checked against the article text.
- Places: iNaturalist places, resolved from 1,292 names written by hand for parks, reserves and
  islands worldwide.

## What each check rejected

- Place search: 731 of the 1,292 names found nothing, nearly all parks whose iNaturalist names are
  in Spanish, Portuguese or another local language. Searching again on the bare name found about
  160 before the cap, and some wrong ones, which were dropped: Kos (found Kosovo), Vis (Viseu),
  Juneau (a Wisconsin county), Abrolhos (an Australian fish habitat), Raja Ampat (one islet),
  Changbai Mountain (a WWF ecoregion), Richmond Park (a battlefield in Virginia), Apalachicola (a
  sandhill inside it), Kogelberg (a river in it), Waitākere Ranges (its intertidal zone),
  Rarotonga (its reef area), Bonaire (a box from Bonaire to Saba), Desert National Park (found
  Little Desert in Victoria) and Souss-Massa (the whole region).
- Data: candidates needed 90 species with two records in the busiest month, 45 of them animals,
  and a boundary no bigger than 20 by 15 degrees.
- Spacing: no place within 40 km of another in its set or 100 km of one in the other. Crocker
  Range, held back since November 24, failed it beside Kinabalu and is out.
- Builder: the ten daily places all built, none skipped.
- Photos: 60 new clue photos. OCR found 2 of the 10 with writing. Reading the top and bottom
  strips found all 10 (names, a studio credit, initials, a signature, a dive photographer's logo)
  and one more on a replacement. All 11 are in day-list-photos.json, and the 10 clues use the next
  clean photo.
- Place names: "Red Sea goatfish" and "Red Sea anemonefish" showed their place, because sentence
  case lowercases "Sea" and the test only catches capitals. "Red Sea", "Christmas Island",
  "Gargano" and "Huron" are now hidden.

## What I looked at by eye

- All 60 new photos, at strip size top and bottom, the top left corners on their own, and on
  contact sheets for the scene, plus every replacement.
- Each new round's six species, their reaches, labels and record counts.
- All 47 new facts, each written from its article text and checked against it. Eight have no fact
  and the facts file says why (no article, or only taxonomy).
- The label and region of every queued place (221), against what each name resolved to.
- Play-throughs in WebKit at 375x548, 390x664, 393x660, 430x740 and 740x340 and in Chromium at
  1280x800, 1440x900, 1920x1080 and 2560x1440, light and dark: today's list, More lists to the
  tenth, a reload mid-round, `#more-lists`, and three of the new days with the clock set ahead.

## Known weak spots

- "Found nowhere else" follows iNaturalist's endemic flag, which can come from a bigger place:
  the plain parakeet is endemic to Brazil, not to Intervales, and the dapple coris to the Red Sea,
  not to Ras Mohammed. This is how every list has worked. Truman may want the label to say
  "Endemic" instead.
- Several clues have only the minimum two records there that month (the honey buzzard and
  Tristram's starling at Ras Mohammed, three at Intervales).
- Xishuangbanna is a prefecture, about 2 by 1.5 degrees, and Cape May a county.
- The full list shows "Red sea goatfish": `species-name.js` lowercases "Sea". It's shared by the
  whole site, so it's left as it is.
- At 740x340 (a phone on its side) the page scrolls by design and the verdict banner can sit
  above the top after the answer. It did the same before.
- Headless WebKit has no audio device, so `puzzle-sound.ts`'s `resume()` rejects there, which
  shows as a page error. A real phone doesn't do this, but `void c.resume()` could take a
  `.catch()`. That file is shared, so it's left for the integrator.
- Out of place's test "carry Narrow nature's written facts" fails on this branch, because 19 of
  its cards carry facts that are now in US units. Out of place has the list of ids.

## To finish the data

1. Wait for the cap to reset (likely 16:00 Pacific, UTC midnight) and make sure no other builder
   is calling iNaturalist.
2. `INAT_GAP_MS=3000 node scripts/build-day-list.mjs --append --batch 10`, repeated until the
   daily list has 127 rounds, then the same with `--extra`.
3. Write the facts the build lists as missing (daily only), `--facts`, then check every new photo
   on strip sheets and swap with `--photos`.
4. Add the two target tests back to day-list.test.ts once the data meets them: More lists holds
   400 places, and the 120 days from November 24 play 120 different rounds.

The audit file is [narrow-nature-audit-2026-11-28.md](narrow-nature-audit-2026-11-28.md): all ten
new rounds, each species linked to its records there that month, its taxon, its photo and its
fact's article.

## Update, 2026-11-29 evening: lists 86 to 113

Twenty-eight more daily lists went on the end, so the rotation now runs to February 11, 2027
before it comes back to list 1. Lists 1 to 85 are byte for byte as they were. The next lists have
to be added before February 11 (lesson 16).

| Set        | Built before | Built now | Queued, not built |
| ---------- | ------------ | --------- | ----------------- |
| Daily      | 85           | 113       | 9                 |
| More lists | 68           | 68        | 228               |

- Places: 33 new daily places and 73 new More places were queued, each resolved through
  iNaturalist's place search, read by name against what it found, and checked by box against
  every Narrow nature place and every place and home in Out of place's two files.
- Taken out of the daily queue: Midway Atoll, Orkney, Lahemaa, the Faroe Islands and the
  Curonian Spit and Riding Mountain (their last clue still reached 612 to 1,600 km), and Fire Island (shells on a
  ruler and in a hand). Lake Titicaca drew the llama and the alpaca, so the builder now leaves
  out livestock (`DOMESTIC`) and Titicaca waits near the end of the queue.
- Photos: every new clue photo was looked at on sheets at page size and on strips of its top and
  bottom edges after OCR, and every replacement too. Thirty-six went into
  day-list-photos.json (names, copyright lines, logos, hands, a bowl, photo tanks, pinned
  specimens, a studio shot). Fei's stout newt and the Ouachita studfish got wild photos picked
  by hand from the local open data.
- Facts: every new daily species has a fact written from its Wikipedia article and checked
  against it, or an empty one that says why. Two new "Found nowhere else" labels, the Kosrae
  flying fox and the Socorro mockingbird, after their articles.
- The audit sample is [narrow-nature-audit-2026-11-29.md](narrow-nature-audit-2026-11-29.md).

### What's left

1. Forillon, the Guadalupe Mountains, Vitosha and Great Sand Dunes are built in the work copy
   (`~/.cache/puzzles/narrow-nature/work/g3/mirror`) and checked, but wait at the end of the
   queue: rebuilt from the queue they pick clean photos, since the six turned down are listed,
   and Great Sand Dunes needs "Sand" hidden from its camel cricket's name first.
2. Chiricahua, Dorrigo and Lake Titicaca (with livestock now left out) are being built in the
   work copy. The Chatham Islands (its porina has only pinned specimens) and Shennongjia (its
   crab is only photographed in a bowl) need a photo picked by hand.
3. That's nine queued for seven more lists to reach 120.
4. More lists: none were built this session. Langkawi, Assateague and Mapungubwe will be
   turned down by the builder's spacing check against Penang, Cape May and Kruger.

## Update, 2026-11-29 late evening: daily to 120, More to 93

- Daily: lists 114 to 120 (Forillon, the Guadalupe Mountains, Vitosha, Great Sand Dunes, the
  Chiricahua Mountains, Dorrigo, Lake Titicaca), so the rotation runs 120 days from November 24
  without a repeat, and a test holds it to that. Lists 1 to 113 are unchanged.
- More lists: 69 to 93, from Fraser's Hill to the Badlands. More lists 1 to 68 are unchanged.
- Every new photo was looked at on page-size sheets and edge strips after OCR, and every
  replacement too. `EXCLUDED` in the builder now also leaves out Forillon's Atlantic mackerel and
  three More species with no clean photo left, and Barbados's domestic muscovy duck.
- The audit sample is [narrow-nature-audit-2026-11-29b.md](narrow-nature-audit-2026-11-29b.md):
  all 32 lists added since ce3e649, in seeded order, since there were fewer than 40.

### What's left

1. More lists 94 to 117 (Elk Island to the White Mountains) are built in the work copy and saved
   as `~/.cache/puzzles/narrow-nature/work/g3/held-x2-extra.json`. Nearly all their photos have
   been looked at on page-size sheets and 23 turned down (in day-list-photos.json). Still to do:
   the last three photos, the edge strips, a look at every replacement, hiding Iowa, Barbuda,
   Montserrat, Laurentian, Aeolian and Sonoyta, and rebuilding Barbados without the muscovy.
2. 202 More places stay queued. Langkawi, Assateague and Mapungubwe will fail the spacing check.
3. The Chatham Islands and Shennongjia wait at the end of the daily queue for hand-picked photos.
4. Out of place uses the Siberian stonechat photo 57800736, which has a faint vertical watermark;
   Narrow nature leaves it off its skip list until Out of place swaps it.

## Update, 2026-11-30: audit 4

Five must-fixes and the cheap nice-to-haves from the audit of lists 114 to 120 and More 69 to 93:
two photos (a needs-ID bumble bee, a bear in a zoo enclosure) and four weaker ones swapped for
research-grade, non-captive photos looked at at 1,024 px; "Bhutan" hidden, and neighbouring
countries and states now found automatically; facts for the acorn woodpecker, Chiguanco thrush and
Andean gull from their articles, and better ones for the southwestern fence lizard, Mexican jay and
rock squirrel. More lists no longer use Out of place's daily places, so Fraser's Hill, Rondeau,
Moreton Island, Kauai and Cuyahoga Valley came out and More runs 1 to 88. The 23 held More lists
are untouched.

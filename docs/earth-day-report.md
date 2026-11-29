# One day on Earth: data report

Built 2026-11-28 for the ten-a-day round of the daily puzzles. Plain numbers, what each check turned away, what was looked at by eye, and the known weak spots. The rules themselves are in [hobbies.md](hobbies.md#one-day-on-earth).

## What a player gets

- **Today's day**: 136 days in the daily rotation, so it runs 136 days from the launch on 2026-11-28 (to April 12, 2027) before a repeat. The first 15 are the hand-picked days that launched, unchanged in their order, with their hand-checked notes now in square miles. The other 121 were picked and written by the builder from data.
- **More days**: 1,000 days in the More pool, none of them a daily day, dealt ten a day. A keen player who plays all ten every day meets a repeat after 100 days.

|                | Target   | Stretch | Reached    |
| -------------- | -------- | ------- | ---------- |
| Daily rotation | 120 days | a year  | 136 days   |
| More pool      | 400 days | 1,000   | 1,000 days |

The daily set stops short of a year because of weight, not data. Each day ships four pictures, 25 KB each on average, and today's day lives in `public/`: 756 files and 15.7 MB for 136 days, inside the puzzle's 20 MB and 1,500 files. A year would be about 38 MB. 2023 and 2024 alone have 537 clean days with a telling place, before their close-ups are checked, so the data would allow more. The More pool lives in Blob, where weight doesn't count against the deploy: 4,530 files, 104 MB.

## Sources

- **Pictures**: NASA GIBS WMS, layer `VIIRS_NOAA20_CorrectedReflectance_TrueColor`, NOAA-20 VIIRS true color, one picture per UTC day, no key. NOAA-20 starts on GIBS on 2018-01-05. NASA imagery has no copyright; credited as NASA EOSDIS GIBS / Worldview.
- **Sea ice**: NSIDC Sea Ice Index version 4 (G02135), daily Arctic and Antarctic extent (`N_` and `S_seaice_extent_daily_v4.0.csv`) and the regional daily workbook (five-day averages by Arctic sea), downloaded 2026-11-28. https://nsidc.org/data/g02135/versions/4
- **Storms**: NOAA NCEI IBTrACS v04r01, `ibtracs.since1980.list.v04r01.csv`, downloaded 2026-11-28. Only `main` tracks (final best tracks, which cover 2018 to 2024; 2025 is still provisional and isn't used), named storms, US agency (NHC, CPHC, JTWC) one-minute winds. https://www.ncei.noaa.gov/products/international-best-track-archive
- **The sun**: the declination from NOAA's solar calculator equations (after Meeus), and solstices and equinoxes from Fred Espenak, Solstices and Equinoxes 2001 to 2100 (AstroPixels). The two agree: the computed declination at every Espenak solstice from 2018 to 2024 is 23.435 to 23.439°, and at every equinox within 0.002° of zero. https://www.astropixels.com/ephemeris/soleq2001.html
- **The picture itself**: how far the black reaches round each pole, the median latitude where each column of the whole-Earth picture stops being black.

No note on a computed day is written by hand. Each is filled in from these numbers, and each carries its source and a link.

## What the checks turned away

**Daily years (2023 and 2024)**, every day put through the checks that need no extra download:

- 730 days (no February 29). 75 have missing swaths in the whole-Earth picture, 28 of them in October 2023, when NOAA-20 lost swaths most days.
- Of the 655 clean days, 194 had a usable storm at hurricane strength, 314 had none but a sea whose ice moved by 15% of its winter cover in a month, 29 only a 50 to 63 knot storm, and 118 had no telling place at all, so none of those can be picked.
- Picking then fetched the close-ups and the poles for the days nearest each of 125 slots round the year and took the first that passed every picture's check. Four slots had no passing day within a week either side. Five picked days failed after the dark check was tightened from 45% to 30% (late November and December 2023, Hudson Bay in the polar night) and were swapped for the passing day nearest them (`--repair-daily`).
- The 15 hand days pass every automatic check, including the new ones.

**More years (2018 to 2022)**, the days the picker tried, by why they were turned away:

| Reason                        | Days |
| ----------------------------- | ---- |
| no telling place              | 221  |
| missing swaths, whole Earth   | 98   |
| telling place in the dark     | 91   |
| missing swaths, poles         | 67   |
| missing swaths, telling place | 12   |
| missing swaths, continent     | 7    |

"Missing swaths" counts black where it can't be night (outside the dark cap round each pole, with slack at its edge and at the date line), in blobs big enough to see, over 0.02% of a picture. "Telling place in the dark" is a close-up more than 30% in the polar night. A day failing on its first telling place tries the next before it's turned away.

## What the sets hold

Computed daily days (121): telling places storm 69, ice 52; by month Jan 11, Feb 10, Mar 9, Apr 10, May 11, Jun 10, Jul 10, Aug 11, Sep 11, Oct 8, Nov 8, Dec 12; years 2023 74, 2024 47.

More days (1000): telling places ice 560, storm 440; by month Jan 112, Feb 95, Mar 86, Apr 89, May 90, Jun 71, Jul 93, Aug 83, Sep 88, Oct 74, Nov 55, Dec 64; years 2019 239, 2020 212, 2018 205, 2021 174, 2022 170.

Close-up names, More: The Sea of Okhotsk 253, Hudson Bay 159, The Gulf of St. Lawrence 148, The western Pacific 139, The southern Indian Ocean 86, The eastern Pacific 72, The western Atlantic 38, The central Atlantic 20, The Arabian Sea 18, Northwest Australia 13, The Gulf of Mexico 13, The Bay of Bengal 12, The Caribbean 11, The South Pacific 5, Northern Australia 4, The central Pacific 4, The eastern Atlantic 3, Northeast Australia 2.

Continents, More: Europe 437, Asia 282, North America 281.

## What was looked at by eye

- Side-by-side crops of WebP and AVIF at several qualities and efforts, at the size a laptop's view draws them, before settling on AVIF at quality 56, effort 2, 576 x 288.
- The missing-swath check's flags painted on whole-Earth pictures for a dozen days, which is how the date line's stitch (flagged by mistake) and single missing granules over northern Europe (missed by the old check) turned up.
- The poles from GIBS's polar grids against the same poles drawn from the whole-Earth pictures, which is how the Antarctic grid's black ocean turned up.
- Contact sheets of every daily round's four pictures, and of the audit sample's, listed at the end. They caught Hudson Bay close-ups half in the polar night (the dark check went from 45% to 30%) and a tiny hurricane (Oscar, October 20, 2024) lost in a 40° box (storm boxes are sized to the storm now).
- The page in WebKit at 375 x 548, 390 x 664, 393 x 660, 430 x 740 and 740 x 340 and in Chromium at 1280 x 800, 1440 x 900, 1920 x 1080 and 2560 x 1440, both themes: today's day, then More days to the tenth, a reload in the middle of a More day, and `#more-days`. An automatic check on each step found nothing off screen, no sideways scroll and no text under 13 px.

## Known weak spots

- **Storm winds are the US agencies' one-minute winds.** JMA, IMD, BoM and Météo-France report ten-minute winds, which run lower, and Wikipedia often quotes those, so a checker may find a lower number for a typhoon or cyclone. The note's source line names the agency set and the hour used.
- **Storm words follow the basin.** "Hurricane" and "Tropical Storm" in the Atlantic and east Pacific, "Typhoon" and "Tropical Storm" in the west Pacific, "Cyclone" for every named storm in the Indian Ocean and the South Pacific, where Météo-France would call a weaker one a moderate or severe tropical storm.
- **Close-up names are coarse.** A storm's close-up is named for its IBTrACS basin and sub-basin ("The western Pacific", "The southern Indian Ocean"), which is always right but rarely specific.
- **"In the middle"** is where the storm was at the hour the satellite usually passes (about 13:25 local); a fast storm can sit a little off center.
- **Regional ice is NSIDC's region**, which for Hudson Bay takes in more than the bay itself (NSIDC's Hudson Bay region's full cover is 1.23 million km², about 476,000 sq mi).
- **The black's edge is a median.** It steps at the date line, so "about 61° N" can be a couple of degrees off for a given longitude.
- **A telling place can be under cloud.** True color can't tell cloud from ice, so a sea whose ice the note describes may show only cloud (More 58, the Gulf of St. Lawrence on April 4, 2018, is one).
- **November and December are thinner in More days** (55 and 64 days, against about 83 a month): fewer storms, and the seas that freeze then are often in the polar night.
- **Computed days have no smoke, dust or fog.** No open data source says where those were on a given day, so only the 15 hand days have them.
- **Weekly pictures left out**: October 8 and 22, 2023 had no clean day within four; the scrub holds the weeks either side a little longer.
- **The More pool's v2 pictures aren't uploaded yet.** They're in `~/.cache/puzzles/earth-day/out/v2/` and go to `hobby-media/earth-day/v2/` with `scripts/upload-earth-day.mjs`. The v1 pictures in Blob, named by date, are no longer read.

## Fixed after the independent audit

The audit (2026-11-28) found every one of its 40 sample days the right day, every sea ice figure matching NSIDC and every main storm matching IBTrACS. It found two things to fix, both done:

- **Picture names gave the date away.** Every picture was named by its date, so opening the whole Earth's tile in a new tab, or watching the network, showed the answer. Every file is now a 12-hex id (a salted SHA-256 of date and kind), mapped only in the rounds' data; the daily pictures moved to `public/earth-day/v3/` and the More pictures to `hobby-media/earth-day/v2/`. A browser check plays a round and confirms no request and nothing in the page names the date before the answer.
- **The day's other named storms were undercounted** (84 of 509 storm rounds). The count took each storm at its satellite pass and read only final tracks. It now counts every storm IBTrACS has tropical or subtropical at 34 knots or more, US or WMO agency winds, at any time that UTC day, provisional tracks included, and the source line says so. The four the audit listed: Daily 66 (November 14, 2024) now says four others (Man-yi, Bheki, Sara, and Toraji, which JMA still had at tropical-storm strength that morning), Daily 109 (September 1, 2023) five, More 126 (August 7, 2018) five with subtropical Debby, More 614 (September 20, 2020) four.
- **Sea ice rates** now say "a day that week", and the source line says how the rate is taken (the five-day average's change from three days before to three days after, per day).
- From the audit's nice-to-haves: the Gulf of St. Lawrence notes say "region", since NSIDC's region is bigger than the Gulf; "1 day from its biggest" reads "a day before its biggest"; a storm in the Gulf of Carpentaria is "Northern Australia".

## Audit sample

Forty computed rounds, drawn with a seeded shuffle (Python `random.Random(20261128)`): ten from the daily set (by list number, 1 is 2026-11-28) and thirty from the More pool (by place in `earth-day-more.json`, from 0). Each round links Worldview for that day's pictures and every source of every note.

### Daily 17: 2024-04-18

Close-ups: both poles; North America [25, -140, 65, -60]; The Sea of Okhotsk [42, 132, 62, 172]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2024-04-18-T12:00:00Z)

- The sun was overhead at 11.1° N at noon UTC, 29 days after the March equinox. The Arctic was lit all round, and black reached up to about 65° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2024-03-20 03:07 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 2.44 million sq mi and was growing by about 44,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2024-04-18); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Sea of Okhotsk had about 164,000 sq mi of ice, down from 446,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Okhotsk (2024-04-18 and 2024-03-19)](https://nsidc.org/data/g02135/versions/4)

### Daily 28: 2024-07-28

Close-ups: both poles; Europe [34, -20, 72, 56]; Hudson Bay [46, -100, 66, -60]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2024-07-28-T12:00:00Z)

- The sun was overhead at 18.8° N at noon UTC, 38 days after the June solstice. The Arctic was lit all round, and black reached up to about 59° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2024-06-20 20:51 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 2.56 million sq mi and was shrinking by about 38,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2024-07-28); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- Hudson Bay had about 53,000 sq mi of ice, down from 208,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Hudson (2024-07-28 and 2024-06-28)](https://nsidc.org/data/g02135/versions/4)

### Daily 30: 2024-03-01

Close-ups: both poles; North America [25, -140, 65, -60]; The Sea of Okhotsk [42, 132, 62, 172]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2024-03-01-T12:00:00Z)

- The sun was overhead at 7.3° S at noon UTC, 19 days before the March equinox. Black round the poles reached about 76° N and 85° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2024-03-20 03:07 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 911,000 sq mi and was growing by about 19,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2024-03-01); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Sea of Okhotsk had about 485,000 sq mi of ice, up from 340,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Okhotsk (2024-03-01 and 2024-01-31)](https://nsidc.org/data/g02135/versions/4)

### Daily 65: 2023-08-01

Close-ups: both poles; North America [25, -140, 65, -60]; The western Pacific [15, 109, 35, 149]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2023-08-01-T12:00:00Z)

- The sun was overhead at 18.0° N at noon UTC, 41 days after the June solstice. The Arctic was lit all round, and black reached up to about 60° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2023-06-21 14:58 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 2.68 million sq mi and was shrinking by about 32,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2023-08-01); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Pacific close-up is centered on Typhoon Khanun, with 145 mph winds. Tropical Storm Dora was also out, with winds up to 70 mph. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Khanun (2023207N09141) at 2023-08-01 06:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### Daily 66: 2024-11-14

Close-ups: both poles; North America [25, -140, 65, -60]; The western Pacific [12, 110, 24, 134]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2024-11-14-T12:00:00Z)

- The sun was overhead at 18.4° S at noon UTC, 37 days before the December solstice. Antarctica was lit all round, and black reached down to about 62° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the December solstice (2024-12-21 09:20 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 3.47 million sq mi and was growing by about 29,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2024-11-14); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Pacific close-up is centered on Typhoon Usagi, with 115 mph winds. Four other named storms were active that day. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Usagi (2024314N07151) at 2024-11-14 06:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### Daily 74: 2023-04-09

Close-ups: both poles; North America [25, -140, 65, -60]; The Sea of Okhotsk [42, 132, 62, 172]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2023-04-09-T12:00:00Z)

- The sun was overhead at 7.6° N at noon UTC, 20 days after the March equinox. The Arctic was lit all round, and black reached up to about 69° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2023-03-20 21:25 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 1.86 million sq mi and was growing by about 31,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2023-04-09); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Sea of Okhotsk had about 241,000 sq mi of ice, down from 423,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Okhotsk (2023-04-09 and 2023-03-10)](https://nsidc.org/data/g02135/versions/4)

### Daily 97: 2023-02-07

Close-ups: both poles; Europe [34, -20, 72, 56]; Northwest Australia [-19.5, 106, -8.5, 128]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2023-02-07-T12:00:00Z)

- The sun was overhead at 15.3° S at noon UTC, 41 days before the March equinox. Antarctica was lit all round, and black reached down to about 67° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2023-03-20 21:25 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 821,000 sq mi and was shrinking by about 10,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2023-02-07); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Northwest Australia close-up is centered on Cyclone Freddy, with 85 mph winds. Cyclone Gabrielle was also out, with winds up to 45 mph. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Freddy (2023036S12117) at 2023-02-07 06:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### Daily 109: 2023-09-01

Close-ups: both poles; North America [25, -140, 65, -60]; The western Pacific [14.5, 100, 29.5, 130]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2023-09-01-T12:00:00Z)

- The sun was overhead at 8.3° N at noon UTC, 22 days before the September equinox. The Arctic was lit all round, and black reached up to about 68° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the September equinox (2023-09-23 06:50 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 1.78 million sq mi and was shrinking by about 14,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2023-09-01); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Pacific close-up is centered on Typhoon Saola, with 130 mph winds. Five other named storms were active that day. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Saola (2023234N18128) at 2023-09-01 06:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### Daily 115: 2023-06-17

Close-ups: both poles; Europe [34, -20, 72, 56]; Hudson Bay [46, -100, 66, -60]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2023-06-17-T12:00:00Z)

- The sun was overhead at 23.4° N at noon UTC, 4 days before the June solstice. The Arctic was lit all round, and black reached up to about 54° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2023-06-21 14:58 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 4.26 million sq mi and was growing by about 31,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2023-06-17); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- Hudson Bay had about 327,000 sq mi of ice, down from 470,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Hudson (2023-06-17 and 2023-05-18)](https://nsidc.org/data/g02135/versions/4)

### Daily 129: 2024-08-11

Close-ups: both poles; Asia [20, 40, 70, 140]; Hudson Bay [46, -100, 66, -60]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2024-08-11-T12:00:00Z)

- The sun was overhead at 15.0° N at noon UTC, 42 days before the September equinox. The Arctic was lit all round, and black reached up to about 63° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the September equinox (2024-09-22 12:44 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 2.11 million sq mi and was shrinking by about 23,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2024-08-11); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- Hudson Bay had about 16,000 sq mi of ice, down from 129,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Hudson (2024-08-11 and 2024-07-12)](https://nsidc.org/data/g02135/versions/4)

### More 47: 2018-03-23

Close-ups: both poles; Europe [34, -20, 72, 56]; The southern Indian Ocean [-28, 92, -14, 120]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2018-03-23-T12:00:00Z)

- The sun was overhead at 1.1° N at noon UTC, 3 days after the March equinox. Black round the poles reached about 84° N and 76° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2018-03-20 16:15 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 1.54 million sq mi and was growing by about 49,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2018-03-23); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The southern Indian Ocean close-up is centered on Cyclone Marcus, with 110 mph winds. Two other named storms were active that day. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Marcus (2018073S09129) at 2018-03-23 06:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 58: 2018-04-04

Close-ups: both poles; Europe [34, -20, 72, 56]; The Gulf of St. Lawrence [40, -76, 54, -48]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2018-04-04-T12:00:00Z)

- The sun was overhead at 5.8° N at noon UTC, 15 days after the March equinox. The Arctic was lit all round, and black reached up to about 71° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2018-03-20 16:15 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 1.93 million sq mi and was growing by about 22,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2018-04-04); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Gulf of St. Lawrence region had about 29,000 sq mi of ice, down from 78,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: St-Lawrence (2018-04-04 and 2018-03-05)](https://nsidc.org/data/g02135/versions/4)

### More 98: 2018-06-09

Close-ups: both poles; Europe [34, -20, 72, 56]; The eastern Pacific [8.5, -129, 23.5, -99]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2018-06-09-T12:00:00Z)

- The sun was overhead at 22.9° N at noon UTC, 12 days before the June solstice. The Arctic was lit all round, and black reached up to about 54° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2018-06-21 10:07 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 4.59 million sq mi and was growing by about 46,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2018-06-09); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The eastern Pacific close-up is centered on Tropical Storm Aletta, with 70 mph winds. Tropical Storm Maliksi was also out, with winds up to 65 mph. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Aletta (2018157N14255) at 2018-06-09 21:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 126: 2018-08-07

Close-ups: both poles; Asia [20, 40, 70, 140]; The eastern Pacific [11.5, -125, 26.5, -95]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2018-08-07-T12:00:00Z)

- The sun was overhead at 16.4° N at noon UTC, 47 days after the June solstice. The Arctic was lit all round, and black reached up to about 61° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2018-06-21 10:07 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 2.41 million sq mi and was shrinking by about 31,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2018-08-07); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The eastern Pacific close-up is centered on Hurricane John, a category 2 with 105 mph winds. Five other named storms were active that day. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, John (2018218N14255) at 2018-08-07 21:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 194: 2018-12-13

Close-ups: both poles; North America [25, -140, 65, -60]; Northern Australia [-21, 124, -9, 148]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2018-12-13-T12:00:00Z)

- The sun was overhead at 23.2° S at noon UTC, 8 days before the December solstice. Antarctica was lit all round, and black reached down to about 58° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the December solstice (2018-12-21 22:22 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 4.13 million sq mi and was shrinking by about 112,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2018-12-13); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Northern Australia close-up is centered on Cyclone Owen, with 90 mph winds. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Owen (2018334S09156) at 2018-12-13 03:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 232: 2019-02-02

Close-ups: both poles; Europe [34, -20, 72, 56]; The Gulf of St. Lawrence [40, -76, 54, -48]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2019-02-02-T12:00:00Z)

- The sun was overhead at 16.8° S at noon UTC, 43 days after the December solstice. Antarctica was lit all round, and black reached down to about 65° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the December solstice (2018-12-21 22:22 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 1.14 million sq mi and was shrinking by about 10,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2019-02-02); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Gulf of St. Lawrence region had about 64,000 sq mi of ice, up from 21,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: St-Lawrence (2019-02-02 and 2019-01-03)](https://nsidc.org/data/g02135/versions/4)

### More 238: 2019-02-11

Close-ups: both poles; North America [25, -140, 65, -60]; The southern Indian Ocean [-30.5, 57, -17.5, 83]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2019-02-11-T12:00:00Z)

- The sun was overhead at 14.0° S at noon UTC, 37 days before the March equinox. Antarctica was lit all round, and black reached down to about 69° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2019-03-20 21:58 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 1.08 million sq mi and was shrinking by about 11,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2019-02-11); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The southern Indian Ocean close-up is centered on Cyclone Gelena, with 80 mph winds. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Gelena (2019035S11058) at 2019-02-11 09:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 274: 2019-04-08

Close-ups: both poles; Europe [34, -20, 72, 56]; The Gulf of St. Lawrence [40, -76, 54, -48]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2019-04-08-T12:00:00Z)

- The sun was overhead at 7.2° N at noon UTC, 19 days after the March equinox. The Arctic was lit all round, and black reached up to about 69° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2019-03-20 21:58 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 1.86 million sq mi and was growing by about 41,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2019-04-08); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Gulf of St. Lawrence region had about 32,000 sq mi of ice, down from 107,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: St-Lawrence (2019-04-08 and 2019-03-09)](https://nsidc.org/data/g02135/versions/4)

### More 347: 2019-07-25

Close-ups: both poles; Europe [34, -20, 72, 56]; Hudson Bay [46, -100, 66, -60]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2019-07-25-T12:00:00Z)

- The sun was overhead at 19.6° N at noon UTC, 34 days after the June solstice. The Arctic was lit all round, and black reached up to about 58° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2019-06-21 15:54 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 2.64 million sq mi and was shrinking by about 33,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2019-07-25); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- Hudson Bay had about 43,000 sq mi of ice, down from 340,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Hudson (2019-07-25 and 2019-06-25)](https://nsidc.org/data/g02135/versions/4)

### More 367: 2019-08-30

Close-ups: both poles; Europe [34, -20, 72, 56]; The western Atlantic [21, -78, 29, -62]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2019-08-30-T12:00:00Z)

- The sun was overhead at 9.0° N at noon UTC, 24 days before the September equinox. The Arctic was lit all round, and black reached up to about 67° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the September equinox (2019-09-23 07:50 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 1.78 million sq mi and was shrinking by about 7,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2019-08-30); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Atlantic close-up is centered on Hurricane Dorian, a category 3 with 115 mph winds. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Dorian (2019236N10314) at 2019-08-30 18:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 368: 2019-09-01

Close-ups: both poles; Asia [20, 40, 70, 140]; The western Atlantic [22, -87, 32, -67]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2019-09-01-T12:00:00Z)

- The sun was overhead at 8.3° N at noon UTC, 22 days before the September equinox. The Arctic was lit all round, and black reached up to about 68° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the September equinox (2019-09-23 07:50 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 1.76 million sq mi and was shrinking by about 14,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2019-09-01); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Atlantic close-up is centered on Hurricane Dorian, a category 5 with 185 mph winds. Tropical Storm Juliette was also out, with winds up to 60 mph. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Dorian (2019236N10314) at 2019-09-01 18:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 421: 2019-11-19

Close-ups: both poles; Europe [34, -20, 72, 56]; The western Pacific [13.5, 112, 24.5, 134]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2019-11-19-T12:00:00Z)

- The sun was overhead at 19.5° S at noon UTC, 33 days before the December solstice. Antarctica was lit all round, and black reached down to about 61° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the December solstice (2019-12-22 04:19 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 5.73 million sq mi and was shrinking by about 45,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2019-11-19); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Pacific close-up is centered on Typhoon Kalmaegi, with 100 mph winds. Tropical Storm Sebastien was also out, with winds up to 45 mph. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Kalmaegi (2019314N14136) at 2019-11-19 06:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 429: 2019-11-30

Close-ups: both poles; Europe [34, -20, 72, 56]; The western Pacific [6, 120, 22, 152]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2019-11-30-T12:00:00Z)

- The sun was overhead at 21.6° S at noon UTC, 22 days before the December solstice. Antarctica was lit all round, and black reached down to about 58° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the December solstice (2019-12-22 04:19 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 5.14 million sq mi and was shrinking by about 60,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2019-11-30); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Pacific close-up is centered on Typhoon Kammuri, with 75 mph winds. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Kammuri (2019329N09160) at 2019-11-30 03:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 430: 2019-12-01

Close-ups: both poles; Europe [34, -20, 72, 56]; The western Pacific [5.5, 115, 20.5, 145]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2019-12-01-T12:00:00Z)

- The sun was overhead at 21.8° S at noon UTC, 21 days before the December solstice. Antarctica was lit all round, and black reached down to about 58° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the December solstice (2019-12-22 04:19 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 5.08 million sq mi and was shrinking by about 62,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2019-12-01); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Pacific close-up is centered on Tropical Storm Kammuri, with 70 mph winds. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Kammuri (2019329N09160) at 2019-12-01 06:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 494: 2020-03-04

Close-ups: both poles; Europe [34, -20, 72, 56]; The Gulf of St. Lawrence [40, -76, 54, -48]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2020-03-04-T12:00:00Z)

- The sun was overhead at 6.2° S at noon UTC, 16 days before the March equinox. Black round the poles reached about 77° N and 83° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2020-03-20 03:50 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice was a day before its biggest of 2020, covering 5.80 million sq mi. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2020-03-04), and the year's smallest and biggest five-day average](https://nsidc.org/data/g02135/versions/4)
- The Gulf of St. Lawrence region had about 85,000 sq mi of ice, up from 52,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: St-Lawrence (2020-03-04 and 2020-02-03)](https://nsidc.org/data/g02135/versions/4)

### More 506: 2020-03-22

Close-ups: both poles; Europe [34, -20, 72, 56]; The Gulf of St. Lawrence [40, -76, 54, -48]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2020-03-22-T12:00:00Z)

- The sun was overhead at 0.9° N at noon UTC, 2 days after the March equinox. Black round the poles reached about 84° N and 76° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2020-03-20 03:50 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 1.69 million sq mi and was growing by about 30,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2020-03-22); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Gulf of St. Lawrence region had about 67,000 sq mi of ice, down from 87,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: St-Lawrence (2020-03-22 and 2020-02-21)](https://nsidc.org/data/g02135/versions/4)

### More 540: 2020-05-16

Close-ups: both poles; Europe [34, -20, 72, 56]; The Sea of Okhotsk [42, 132, 62, 172]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2020-05-16-T12:00:00Z)

- The sun was overhead at 19.3° N at noon UTC, 35 days before the June solstice. The Arctic was lit all round, and black reached up to about 58° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2020-06-20 21:43 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 3.68 million sq mi and was growing by about 37,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2020-05-16); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Sea of Okhotsk had about 75,000 sq mi of ice, down from 207,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Okhotsk (2020-05-16 and 2020-04-16)](https://nsidc.org/data/g02135/versions/4)

### More 561: 2020-07-07

Close-ups: both poles; Europe [34, -20, 72, 56]; Hudson Bay [46, -100, 66, -60]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2020-07-07-T12:00:00Z)

- The sun was overhead at 22.5° N at noon UTC, 17 days after the June solstice. The Arctic was lit all round, and black reached up to about 56° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2020-06-20 21:43 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 3.34 million sq mi and was shrinking by about 61,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2020-07-07); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- Hudson Bay had about 224,000 sq mi of ice, down from 436,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Hudson (2020-07-07 and 2020-06-07)](https://nsidc.org/data/g02135/versions/4)

### More 614: 2020-09-20

Close-ups: both poles; Europe [34, -20, 72, 56]; The western Atlantic [21.5, -78, 36.5, -48]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2020-09-20-T12:00:00Z)

- The sun was overhead at 0.8° N at noon UTC, 2 days before the September equinox. Black round the poles reached about 83° N and 74° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the September equinox (2020-09-22 13:31 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 1.50 million sq mi and was growing by about 10,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2020-09-20); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Atlantic close-up is centered on Hurricane Teddy, a category 1 with 90 mph winds. Four other named storms were active that day. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Teddy (2020256N11329) at 2020-09-20 18:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 628: 2020-10-22

Close-ups: both poles; Asia [20, 40, 70, 140]; The western Atlantic [22, -81, 42, -41]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2020-10-22-T12:00:00Z)

- The sun was overhead at 11.3° S at noon UTC, 30 days after the September equinox. Black round the poles reached about 70° N and 86° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the September equinox (2020-09-22 13:31 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 2.10 million sq mi and was growing by about 22,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2020-10-22); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Atlantic close-up is centered on Hurricane Epsilon, a category 1 with 85 mph winds. Typhoon Saudel was also out, with winds up to 85 mph. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Epsilon (2020291N32305) at 2020-10-22 18:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

### More 659: 2021-01-04

Close-ups: both poles; North America [25, -140, 65, -60]; The Sea of Okhotsk [42, 132, 62, 172]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2021-01-04-T12:00:00Z)

- The sun was overhead at 22.7° S at noon UTC, 14 days after the December solstice. Antarctica was lit all round, and black reached down to about 59° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the December solstice (2020-12-21 10:03 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 2.50 million sq mi and was shrinking by about 58,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2021-01-04); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Sea of Okhotsk had about 225,000 sq mi of ice, up from 40,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Okhotsk (2021-01-04 and 2020-12-05)](https://nsidc.org/data/g02135/versions/4)

### More 671: 2021-01-19

Close-ups: both poles; North America [25, -140, 65, -60]; The Sea of Okhotsk [42, 132, 62, 172]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2021-01-19-T12:00:00Z)

- The sun was overhead at 20.2° S at noon UTC, 29 days after the December solstice. Antarctica was lit all round, and black reached down to about 62° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the December solstice (2020-12-21 10:03 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 1.76 million sq mi and was shrinking by about 46,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2021-01-19); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Sea of Okhotsk had about 332,000 sq mi of ice, up from 108,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Okhotsk (2021-01-19 and 2020-12-20)](https://nsidc.org/data/g02135/versions/4)

### More 713: 2021-04-25

Close-ups: both poles; North America [25, -140, 65, -60]; The Sea of Okhotsk [42, 132, 62, 172]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2021-04-25-T12:00:00Z)

- The sun was overhead at 13.4° N at noon UTC, 36 days after the March equinox. The Arctic was lit all round, and black reached up to about 63° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2021-03-20 09:37 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 3.04 million sq mi and was growing by about 38,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2021-04-25); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Sea of Okhotsk had about 224,000 sq mi of ice, down from 406,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Okhotsk (2021-04-25 and 2021-03-26)](https://nsidc.org/data/g02135/versions/4)

### More 734: 2021-05-29

Close-ups: both poles; Europe [34, -20, 72, 56]; The Sea of Okhotsk [42, 132, 62, 172]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2021-05-29-T12:00:00Z)

- The sun was overhead at 21.7° N at noon UTC, 23 days before the June solstice. The Arctic was lit all round, and black reached up to about 56° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2021-06-21 03:32 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 4.45 million sq mi and was growing by about 40,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2021-05-29); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Sea of Okhotsk had about 64,000 sq mi of ice, down from 219,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Okhotsk (2021-05-29 and 2021-04-29)](https://nsidc.org/data/g02135/versions/4)

### More 762: 2021-07-12

Close-ups: both poles; Asia [20, 40, 70, 140]; Hudson Bay [46, -100, 66, -60]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2021-07-12-T12:00:00Z)

- The sun was overhead at 21.9° N at noon UTC, 21 days after the June solstice. The Arctic was lit all round, and black reached up to about 56° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2021-06-21 03:32 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 3.10 million sq mi and was shrinking by about 42,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2021-07-12); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- Hudson Bay had about 106,000 sq mi of ice, down from 409,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Hudson (2021-07-12 and 2021-06-12)](https://nsidc.org/data/g02135/versions/4)

### More 854: 2022-02-10

Close-ups: both poles; Europe [34, -20, 72, 56]; The Gulf of St. Lawrence [40, -76, 54, -48]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2022-02-10-T12:00:00Z)

- The sun was overhead at 14.3° S at noon UTC, 38 days before the March equinox. Antarctica was lit all round, and black reached down to about 68° N. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2022-03-20 15:33 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 909,000 sq mi and was shrinking by about 19,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2022-02-10); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Gulf of St. Lawrence region had about 46,000 sq mi of ice, up from 22,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: St-Lawrence (2022-02-10 and 2022-01-11)](https://nsidc.org/data/g02135/versions/4)

### More 884: 2022-03-28

Close-ups: both poles; Asia [20, 40, 70, 140]; The Gulf of St. Lawrence [40, -76, 54, -48]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2022-03-28-T12:00:00Z)

- The sun was overhead at 3.1° N at noon UTC, 8 days after the March equinox. Black round the poles reached about 87° N and 74° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2022-03-20 15:33 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 1.37 million sq mi and was growing by about 47,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2022-03-28); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Gulf of St. Lawrence region had about 34,000 sq mi of ice, down from 64,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: St-Lawrence (2022-03-28 and 2022-02-26)](https://nsidc.org/data/g02135/versions/4)

### More 898: 2022-04-18

Close-ups: both poles; Asia [20, 40, 70, 140]; The Gulf of St. Lawrence [40, -76, 54, -48]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2022-04-18-T12:00:00Z)

- The sun was overhead at 10.9° N at noon UTC, 29 days after the March equinox. The Arctic was lit all round, and black reached up to about 65° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the March equinox (2022-03-20 15:33 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 2.32 million sq mi and was growing by about 51,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2022-04-18); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Gulf of St. Lawrence region had about 23,000 sq mi of ice, down from 55,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: St-Lawrence (2022-04-18 and 2022-03-19)](https://nsidc.org/data/g02135/versions/4)

### More 907: 2022-05-10

Close-ups: both poles; Europe [34, -20, 72, 56]; The Sea of Okhotsk [42, 132, 62, 172]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2022-05-10-T12:00:00Z)

- The sun was overhead at 17.7° N at noon UTC, 42 days before the June solstice. The Arctic was lit all round, and black reached up to about 59° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the June solstice (2022-06-21 09:14 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Antarctic sea ice covered 3.35 million sq mi and was growing by about 47,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Antarctic extent, five-day average (2022-05-10); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The Sea of Okhotsk had about 74,000 sq mi of ice, down from 224,000 sq mi a month before. Source: [NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: Okhotsk (2022-05-10 and 2022-04-10)](https://nsidc.org/data/g02135/versions/4)

### More 955: 2022-09-02

Close-ups: both poles; North America [25, -140, 65, -60]; The western Pacific [12, 105, 32, 145]. [Worldview](https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&l=VIIRS_NOAA20_CorrectedReflectance_TrueColor,Coastlines_15m&t=2022-09-02-T12:00:00Z)

- The sun was overhead at 7.8° N at noon UTC, 21 days before the September equinox. The Arctic was lit all round, and black reached up to about 68° S. Source: [The sun's declination at noon UTC from NOAA's solar equations; the September equinox (2022-09-23 01:04 UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture](https://www.astropixels.com/ephemeris/soleq2001.html)
- Arctic sea ice covered 1.98 million sq mi and was shrinking by about 15,000 sq mi a day that week. Source: [NSIDC Sea Ice Index, version 4, daily Arctic extent, five-day average (2022-09-02); the rate is the five-day average's change from three days before to three days after, per day](https://nsidc.org/data/g02135/versions/4)
- The western Pacific close-up is centered on Typhoon Hinnamnor, with 90 mph winds. Three other named storms were active that day. Source: [NOAA NCEI, IBTrACS v04r01 best tracks, Hinnamnor (2022239N22150) at 2022-09-02 06:00 UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included](https://www.ncei.noaa.gov/products/international-best-track-archive)

## Contact sheets

Every daily round, every More round and the audit sample, four pictures a round, twelve rounds a sheet, in `~/.copilot/session-state/<session>/files/more/earth-day/sheets/` (`daily-*.jpg`, `more-*.jpg`, `audit-*.jpg`).

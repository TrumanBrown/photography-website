# Out of place: where the hands come from

Built on 2026-11-28 by `scripts/build-out-of-place.mjs`. How the game plays and how to rebuild it
are in the Out of place section of [hobbies.md](hobbies.md). This page is the data: how much there
is, where it came from, what got thrown out and what's still weak. The 40 sets picked for an independent check are in [out-of-place-audit.md](out-of-place-audit.md), drawn with
Python's `random.Random(20261128)`: days 2, 8, 13, 15, 30, 46, 47, 50, 51, 59, 71, 82, 83, 90, 94,
96, 100, 111, 114 and 120, and More sets 6, 12, 16, 22, 25, 30, 35, 44, 47, 53, 54, 62, 64, 68, 77,
79, 84, 85, 92 and 101.

## How much

| Pool        | Sets | Hands | Places dealt | Species | Stowaways | Target   |
| ----------- | ---- | ----- | ------------ | ------- | --------- | -------- |
| Today's set | 120  | 600   | 99           | 1,260   | 410       | 120 days |
| More sets   | 149  | 745   | 199          | 1,061   | 491       | 400 sets |

Today's sets started on 2026-11-28. Day 120 is 2027-03-27, and after that the days go round again
from day 1 unless more are added. The first 14 days are the ones picked by hand before this build. They stay where they were, apart from one hand on day 9
(below). Days 15 to 120 were dealt by the builder.

More sets come from places the daily sets never use, so playing extras can't spoil a later day. A
browser gets ten a day. Someone who plays all ten every day sees a new set for about fifteen days,
and after that the page deals the sets they saw longest ago.

More sets 106 to 149 were added on 2026-11-29 (`out-of-place-audit.md` has a seeded sample of 40
of their hands). They keep clear of every Narrow nature place, daily and More lists, built and
queued on Narrow nature's branch that day, as places and as homes: 122 places, 202 stowaways,
792 species. Sets 1 to 105 came before that rule, and 540 of their places or homes are or touch
one of Narrow nature's More lists places (none touches a daily one). That's a repeat for a player,
never a wrong answer, and `--repair --more-lists` would deal them again.

Hands by continent, daily: North America 131, Oceania 103, South America 97, Europe 96, Africa 94,
Asia 79. More: North America 210, Europe 204, Asia 121, Oceania 97, Africa 94, South America 19.

The stowaway's home is a median 5,968 miles from the place in the daily sets and 5,812 miles in
More. The closest is 542 miles in the daily sets and 593 in More.

On 554 of the 600 daily hands the stowaway comes with a fact, Narrow nature's written facts with
the metric ones put in US units (43 of them, `FACT_US` in the builder, 25 using Narrow nature's
own converted wording). More sets show no facts.

## Sources

- The iNaturalist API (api.inaturalist.org/v1): species counts by place and month, research grade,
  animals only, and the introduced flags at each place. Then one search a place for records of its
  likeliest stowaways in a circle round it, any grade, wild or captive, any month. Every response
  is cached under `.cache/out-of-place/`.
- iNaturalist's open data taxa table (inaturalist-open-data, `taxa.csv.gz`), for the genus, family
  and order of every candidate without a request each.
- iNaturalist places for the place list (`scripts/resolve-out-of-place-places.mjs`). The 68 places
  Narrow nature uses for its More lists are the daily pool. Out of place's own come from about
  1,000 names of parks, islands and reserves (`scripts/out-of-place-candidates.mjs`), matched
  through iNaturalist's place search.
- Photos: Narrow nature's photo for any species it already has (checked by eye there), and the
  species' iNaturalist photos for the rest, from the open-data bucket only, never a licence with
  ND.
- Narrow nature's facts (`day-list-facts.json`) for the daily stowaways.
- LibreOffice's English dictionaries, to tell a place word in a name ("California quail") from an
  ordinary one.

## The rules every hand passed

- Each local has at least 2 research-grade records at the place in that month.
- The stowaway has no record of any grade, wild or captive, within a circle that takes in the
  place's whole box plus 200 miles, in any month. The first 14 days were held to a looser version
  of this from before: no research-grade and no wild record, captive allowed and shown. Six of
  their hands have captive records nearby.
- The stowaway's home is a place where it has research-grade records and isn't flagged as
  introduced.
- The stowaway is kin to the place: the same genus or family as one of its commonest species, or
  the same genus as anything recorded there. It also shares a class with one of the locals, so it
  isn't the one bird among five frogs.
- No place twice in a set, no stowaway twice in a set or on two days running, and no species with
  a photo that hasn't been checked.
- A daily stowaway is never dealt in More within 1,500 km (930 miles) of where it's dealt daily.

## What the checks threw out

Places, from 1,072 candidates (1,004 names plus Narrow nature's 68) down to 441 kept:

- 328 had fewer than 600 research-grade animal records in their busiest month.
- 238 had no match of a sensible size (3 to 900 km corner to corner) in the right country.
- 43 mostly overlapped a place already kept, or sat within 60 km of one.
- 19 touched one of Narrow nature's daily places.
- 3 by hand: a lodge's grounds, a hotel's grounds and a sea slug census.

Of the 441, the builder used 315 (it caps North America and Europe at 60 places each in More, so
they don't crowd the rest out).

Species: 48,956 animal species turned up across the places' busiest months. 6,872 could be cards: in some place's top 60 for a month, at least 250 records worldwide, and a
name that works. Of the species with at least 250 records, 7,963 were turned down for
their name: a word the dictionary didn't know in front of the last one (usually a place the page
wouldn't know to hide), a proper name, or digits and brackets.

Dealing (counted on a re-run of the deal from the first 14 days):

- 13,554 times a stowaway candidate was dropped because it had a record inside the circle.
- 12 times a candidate was dropped for having no home that passed.
- 23,296 times a hand couldn't find five locals that fit the variety rules and the dealer tried the
  next.

Photos: 126 of the 981 new photos were skipped, 13%. OCR found 50 of them (a name, a watermark, a
date). The other 76 I found by eye: writing OCR missed, a hand holding the animal, a kill, a cage
or a tank. A species whose photo was skipped is only dealt if another of its photos passed the same check.

The final check asked iNaturalist again for every hand in the first 14 days, one stowaway at a
time, and for a seeded sample of 40 dealt hands. All 40 came back with no record near the place.
One hand from the first 14 days failed (next section).

## What I looked at by eye

- All 981 photos new to Out of place, in the build's review sheets: each photo small beside its
  top and bottom fifths at full width, 48 to a sheet, plus contact sheets and full-size strips where
  something looked off. 855 passed.
- Today's set and More sets played through on phone and desktop sizes in both themes.

## The third audit's fixes (2026-11-29)

More sets 106 to 149 were held to two new rules and dealt again where they failed: every card
photo traced in the local copy to a research-grade observation of its species, and no stowaway
whose genus has research-grade records inside its circle. 199 of their 220 hands changed. The
brown goshawk and silvery blue hands were dealt again for look-alikes in the hand, and five
photos were turned away (the Panama amberwing, two named only to genus, a drawn frame, a
caterpillar). The Siberian stonechat's photo had a faint watermark; it now shows photo 489095186
everywhere, the one change to the daily sets and More sets 1 to 105. The older sets were counted,
not changed: 629 daily cards and 639 in More 1 to 105 have a photo the local copy can't trace to
a research-grade record of the species (most because the photo isn't in the local copy at all),
and 337 daily hands and 352 in More 1 to 105 have a stowaway whose genus has research-grade
records in the circle in the local copy.

## No insect stowaways (2026-12-29)

465 of the 1,345 hands had an insect or a spider as the stowaway (296 of them butterflies), and 262
had three or more in the hand. Truman found those too hard. From day 34 on, and in every More set,
the stowaway is never one and a hand has two at most. `--swap-bugs` dealt 451 hands again: 157
daily ones on 78 days and 294 in 134 More sets, 307 of them at the place they had. Every new
stowaway was read through by eye against its place, which turned away 14 pairings that iNaturalist has no
record of but that a player could fairly argue with (a common redstart in Uganda, where they winter,
`NOT_STOW_AT`), and three species across whole continents (`NOT_STOW_IN`). iNaturalist was asked again about
a sample of 40 dealt hands, and none had a record near the place. The 115 photos new to
Out of place were looked at again, whole and along their edges at full size, and all stayed.

To fill the hands without insects, a stowaway can come back more often (3 times in the daily sets,
14 days apart, and 6 in More, up from 2 and 4) and a daily local 8 times, up from 6.

## Weak spots

- More sets reached 149 of the 400 asked for. Every new species needs its photo checked by eye
  before it can be dealt, and those checks ran out of time before the pool did. On 2026-11-29,
  855 more photos were looked at on sheets of 12 near full size, with OCR on their top and bottom
  fifths, and 226 were turned away (26%, higher than before because the new places brought
  more shells, moths and reef fish: names in corners, pinned specimens with scale bars, empty
  shells, hands, tubs and aquarium glass). Dealing with only checked photos then stops early,
  because a deal that can't use a turned-away species takes another path, so the 149 are the
  sets dealt ahead with unchecked photos, cut at the first set that still had one. iNaturalist also
  throttled the address this was built from for hours ("429 normal_throttling"), shared with two
  other builders, which slowed the place surveys right down. Growing it means checking more photos
  (`npm run build:out-of-place -- --photos` lists the ones waiting) and dealing again.
- South America is thin in More: 23 of 745 hands, two of them new. Only 5 of Out of place's
  own South American places are clear of Narrow nature's places.
- Before that, South America had 21 of 520 hands. Only 28 of the 441 places are South American,
  and 16 of those went to the daily sets so that each continent has 16 there.
- Day 9 changed. Its Kgalagadi hand had a zebra finch as the stowaway, checked at 300 km round the
  park. The circle is now 200 miles past the edge (322 km), and that found a zebra finch record.
  The hand now has the saffron finch, the other stowaway picked for it by hand on 2026-11-28, with
  its home in the Pantanal.
- Locals aren't marked endemic, only introduced. The page never showed the word, and working it
  out costs two requests a species.
- The dealt hands' evidence is one search per place over its 150 likeliest stowaways. A candidate
  with no row in that search has no record at all in the circle, which is stricter than the rule,
  but it rests on the search returning everything. The 40-hand sample is the check on that.
- iNaturalist hides the exact spot of some threatened species, moving the point by up to about 20
  miles. A record just outside the circle could really be just inside it.
- Narrow nature was adding places on another branch at the same time. The new More sets were
  checked against that branch at ce3e649 (`NN_REF`); anything Narrow nature queues after that
  needs the check run again before these sets ship.
- New stowaways were screened in the local copy of iNaturalist's open data, which holds only
  records with an open photo, and each one dealt was then asked of the API once
  (`observations/quality_grades` in its circle, any grade). A stowaway the API had a record for
  was dropped. About 600 API calls in all, one every 2 seconds, with no 429s.
- The photo check is by eye on small copies. A faint watermark in the middle of a photo could
  still get through.

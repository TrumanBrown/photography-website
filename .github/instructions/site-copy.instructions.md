---
description: 'Voice and style rules for every user-visible string on the site (page copy, hobby intros, button labels, empty states, errors, species facts).'
applyTo: 'src/**/*.astro,src/**/*.ts,src/content/**/*.json,api/**/*.js,site.config.ts,site.config.example.ts,scripts/photos/website.mjs,scripts/social/compose.mjs'
---

# Site copy style

Every string a visitor can read is written in Truman's voice. Match the patterns below rather than
inventing new phrasing. When in doubt, copy the shape of an existing string in the same file.

Strings Truman wrote himself stay as he wrote them. Fix spelling and nothing else, and say what
else you'd change instead of changing it: "just make sure no spelling errors but push my new
strings" (2026-07-12).

This applies to: page and section prose, hobby `intro`/`summary`/`blurb`/`heading` fields, button and
tab labels, `aria-label` text, placeholders, status/empty/error strings, toasts, species facts, session
titles/descriptions/captions. It does not apply to code comments, docs under `docs/`, or log messages.

## Never sound like a language model

This is the rule that gets broken most often, so it comes first. Truman will notice,
and "it reeks of AI" is the one piece of feedback that means the copy has to be
thrown out rather than edited.

- **No em dashes in anything a visitor reads.** Not in titles, not in descriptions,
  not in captions, not in meta descriptions. Use a comma, a colon, or start a new
  sentence. A spaced em dash in a title is the single clearest tell there is, and
  running one through all 31 sessions makes the whole archive look machine-written.
  Code comments are exempt. Docs aren't visitor copy, but he asked for them without em
  dashes too (2026-06-25), so `docs/` follows the same rule.
- **Placeholder copy counts.** "I don't want any default stirngs to sound "AI" even if i go
  back to fix them afterwards" (2026-06-24). His own fix of the fishing intro shows the
  moves: "now chase Washington's rivers" became "spend a lot of time fishing", "pixel map"
  became "simple map", and he added a concrete detail, "typically targeting trout in small
  streams with a fly rod".
- **Don't prop nouns up with "real".** "Real facial landmarks", "real birds" and "the
  real-world record" read like a pitch. Name the thing. He flagged it with the em dashes:
  "no em dashes, no "real blank", etc." (2026-06-27).
- **Vary how sentences start.** If six descriptions open with "A" and five open with
  "The", the set reads as generated even when each line is individually fine.
  The photo pipeline rejects a generated description that opens like three others
  already do (`descriptionProblems` in `scripts/photos/website.mjs`).
- **Don't write the same shape every time.** A list of three ("X, Y, and Z") in every
  entry is a tell. Mix sentence lengths. Let some entries be two sentences and others
  four.
- **Cut throat-clearing openers.** "Everything I've photographed in X, grouped in one
  place" says nothing. Lead with the thing itself.
- **Describe the moment, not the photo.** "A red-eyed tree frog clinging to a stem", not
  "clinging to a green stem against a dark background". No backgrounds, blur, framing,
  which way something faces, or the flash. That's alt text talking; nobody describes their
  own photo that way.
- **No summarising clause at the end** that restates what was just said.
- **No labels about the words themselves.** A note doesn't say where it came from ("My words,
  from the birding page") or that it's a draft, and a count isn't explained with trivia ("Three
  tied at 8 photos each"). He called both "so much like AI" on About me (2026-12-04). A heading and
  his words are enough.
- Prefer a real detail or an opinion over a balanced description. "There's no gentle
  way up it" and "which I did not expect" read as a person; "offering a variety of
  subjects" does not.

Mechanically checkable parts of this are enforced on generated captions and session
descriptions in `scripts/photos/website.mjs` (`captionFor`, `descriptionProblems`),
tested in `scripts/photos/website.test.mjs`. If a rule can be checked, add it there
rather than only writing it down here.

## Voice

- First person, singular, plain. Say what the thing is, then how to use it.
  - `I grew up fishing various lakes and streams in Minnesota.`
  - `Tide pooling quickly became one of my favorite hobbies after moving to WA.`
- Hobby intros follow: personal history → what the toy does → one imperative on how to play.
  - `I've hiked a lot of the Cascades, and a few trails in Norway, China and Tibet too. Build a trail of your own, then turn it into a postcard.`
- A game with rules to learn (Narrow nature) is the exception. Its card says the premise in one or
  two plain sentences, and the game opens on one rules line. How to play shows the rest as small
  pictures with a short paragraph that uses the same words as the buttons. No backstory and no
  metaphors: people need to know what to do before why it exists. Keep words off the game screen
  where a picture can say it: the page was "a wall of text" before (2026-11-24).
  - `Six species, all seen at the same place in the same month. Guess where and when.`
  - `6 species · 1 place · 1 month · each one narrows the map`
- Undersell. Use honest hedges instead of hype.
  - `The bioload meter is just for fun, not necessarily entirely accurate.`
  - `A playful estimate, not trail guidance.`
- Diminutives are the house joke: `silly little virtual experiences`, `a little pixel bird`, `Fun maps of where I spend most of my time fishing.`
- State privacy plainly, in short sentences, and repeat it where it matters.
  - `Your photo stays on your device. Nothing is uploaded, so feel free to snap away`
- Add a stewardship aside wherever a visitor might go do the real thing.
  - `Just like IRL, put the rocks back where you found them.`
  - `always roll it back the way it was.`
  - `Please never handle real salamanders with bug-sprayed or lotioned hands`
- A casual closing sentence may drop its final period. Keep this; it is deliberate.
  - `Maybe they will inspire you to give them a shot IRL`

## Sentences

- Always use contractions: `it's`, `you've`, `doesn't`, `that's`, `I've`.
- One to three short sentences per block of microcopy. No paragraphs in UI chrome.
- Instructions are second-person imperatives: `Tap a loose rock to turn it over.`
- Say **Tap**, not Click, for anything on a canvas or touch surface. `Click` only for a
  desktop-only affordance (`Click to remove.`).
- Prefer concrete nouns from the hobby — rocks, surfgrass, headlight beam, eyeshine, bull kelp —
  over abstractions like "experience", "content", "elements".
- Spaced em dash ` — ` is banned (see the top of this file). Older strings that still
  have one lose it the next time their component gets a pass. Use a comma, a colon,
  or a new sentence.
- `·` separates metadata (`3 sessions · 41 photographs`, `Coho salmon · Sammamish River`).
- `&` is fine in short pairings (`trout & salmon`, `My reptiles & amphibians, mapped`).
- Use `...` (three dots) for in-progress status, not `…`. Use ASCII `'`, not `’`, in code strings.
- `←` / `→` for back and next links (`← All sessions`, `Next in archive →`).

## Labels and headings

- Sentence case everywhere, including buttons and headings. Never Title Case.
- Name buttons after the world, not the widget: `New beach`, `New road`, `Keep looking`,
  `Keep driving`, `Walk the trail`, `Develop postcard`, `Another selfie`, `Send message`.
- Dismiss buttons stay in the fiction (`Keep looking`, `Back to the map`, `Back to the trail`)
  instead of `Close` / `OK` / `Got it`.
- Personal-data sections use possessive `My …`: `My spark bird`, `My birding life list`,
  `My tide pooling observations`, `My tank`, `Fish I've caught`.
- Labels are two plain words: `Field journal`, `Your postcard`, `Keep exploring`. A label never
  sits above a headline as a badge.
- Status words on a card are plain and short: `New to your journal`, `Found again`, `Non-native`.
- Counters are bare and tabular: `0 / 42 species`, `20 gal`, `5 / 10 moments`, `2,400 × 1,600`.
- A hobby page's facts line is counts and plain nouns joined by `·`: `40 critters to find`,
  `37 waters · 2 states`, `Selfie · nothing uploads` (`src/lib/hobby-facts.ts`).
- `aria-label` describes the scene and the action in one sentence, same voice as visible copy:
  `Looking down at a patch of shore at low tide. Tap a loose rock to turn it over and again to put it back.`

## Empty, status, and error strings

- Empty states are one short line, optionally with the next step:
  `Nothing here yet.` · `Empty tank. Add a species to get started.` · `No species logged yet.` ·
  `No pageviews in this period.`
- Errors are flat and blame-free. No apologies, no exclamation marks, no emoji, no stack detail.
  `Network error. Please try again.` · `Failed to trigger build.` · `Access denied.` ·
  `Too many messages from your network right now. Please try again later.`
- Validation is a noun plus the problem: `Name is required.` · `Email address looks invalid.`
- Success is short; the one warm exclamation is allowed here: `Message sent. Thank you!` ·
  `Postcard downloaded.` · `Build triggered. Site will update in ~5 minutes.`
- Progress strings end in `...`: `Sending...`, `Walking...`, `Drawing your bird...`, `Saving locally...`.

## Species facts and data blurbs

Instagram posts are the exception to this section and to first-person-only-where-it-fits: they
follow the [caption-voice skill](../skills/caption-voice/SKILL.md), which wants an opening in his
voice (a few words, a sentence or a short story, with one emoji on about half), the place on its
own line, and a `Fun fact: ` label on the fact. How he
writes in general is in the [truman-voice skill](../skills/truman-voice/SKILL.md); it's being
used in full on Instagram. On the site, photo captions and session descriptions are written for
search first (specific, plain, the place and the species by name) with at most a light touch of
it ([website.mjs](../../scripts/photos/website.mjs) `descriptionPrompt`). The caption under a
photo is the animal's name and the place, plus what it's doing when it's doing something. Where
it sits goes in the alt text, never the caption. A session description is one or two short
sentences that name two or three animals at most, never a list of everything in the photos.

This covers every fact or note a visitor can open: tide pool and herping cards, the fishing map
notes, the aquarium picker and Narrow nature's full list.

Species names are sentence case everywhere ('Black oystercatcher', 'Western red-backed
salamander'), even when iNaturalist or a field guide capitalises every word. Proper nouns keep
their capitals ('Dunn's salamander', 'American goshawk'). `speciesName()` in
[species-name.js](../../src/lib/species-name.js) does it for the site and the captions pipeline,
so a name fetched live goes through it too.

- Two or three facts per species, one picked at random. Give one ID/field-mark tip and one
  behavior or story fact.
- One sentence each, roughly 12–25 words, leading with the hook.
  - `Check the claws: white tips speckled with purple-red dots set it apart from other shore crabs.`
  - `Lungless, it breathes entirely through its moist skin and mouth, so it can only be out on wet nights.`
  - `Nicknamed the 'Pearl of the Pacific Northwest,' it's a favorite meal of the giant Pacific octopus.`
- Facts must be real and checkable against field guides or Wikipedia. Never invent numbers, ranges,
  or conservation status.
- Never open with `Did you know`, `Fun fact:`, `Interestingly`, or `Believe it or not`.
- [species-facts.test.ts](../../src/lib/hobbies/species-facts.test.ts) checks the mechanical
  parts for the tide pool and herping cards and the fishing notes: two or three facts (one note
  per fish), one sentence each, no dashes, no semicolons in the fishing notes, no stock openers
  and none of the words under "Do not write". It also checks that every name in those lists and
  the aquarium picker is already sentence case.

## Do not write

- Marketing verbs: discover, explore (outside the existing `Keep exploring`), dive in, embark,
  unleash, elevate, immerse, journey through, unlock.
- Inflated adjectives: stunning, breathtaking, vibrant, captivating, seamless, robust, rich, powerful.
- Essay connectors: moreover, furthermore, additionally, in conclusion, it's important to note,
  that said, ultimately.
- `not just X, but Y`, `isn't just about`, `more than just`.
- Decorative rules of three (`fast, simple, and beautiful`).
- Rhetorical openers (`Ever wondered what's under that rock?`).
- Exclamation marks outside the two established warm cases (`Message sent. Thank you!`,
  `I'll get back to you soon. Thanks for visiting!`).
- Emoji, anywhere a visitor looks: prose, labels, buttons, errors, except Narrow nature's copied
  share grid, which uses the squares people expect from daily puzzles. Hobby cards use their
  stipple plates, the aquarium picker shows each fish's own sprite colors, and buttons are plain
  words (`Take a selfie`, `Upload a photo`, `Shuffle`).
- Address the reader as "users" or "folks". They are "you".

## Before finishing a string

1. Read it out loud. If it sounds like a product page, rewrite it shorter and more literal.
2. Check it against a neighboring string in the same file for casing, punctuation, and length.
3. Cut any clause that only adds enthusiasm.
4. Fix older strings that break these rules in any component you touch or show him, in the same
   change: "no make those changes too... it's good to get a pass on these older components"
   (2026-10-15).

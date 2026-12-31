---
name: photo-captions
description: "Mechanics of the photo captions pipeline (photos.yml, scripts/photos/catalog.mjs and its modules): one model look per photo, species from Truman's own iNaturalist observations, the private record in metadata/photos/, website captions and session descriptions merged into _session.json (his edits win), facts checked against Wikipedia, place-name typo checks, the version constants, the website hold, previews, redo and redescribe. Use when: a new session has no captions or no description; a caption or description is wrong, made up or misspelled; a species didn't come through from iNaturalist (iPhone HEIC photos, clock or time-zone slips); re-running one photo or one session; rolling out a wording change (hold website writes, preview, bump a version); a Photo captions run fails; or estimating what a re-run costs. The wording itself follows truman-voice, caption-voice and site-copy."
argument-hint: 'the photo, session or problem, e.g. "kauai-hawaii-mar-2026: birds have no species"'
---

# Photo captions

Every photo gets looked at once by a vision model, matched to Truman's own iNaturalist observation when there is one, and turned into a caption on the site, a session description, and the raw material for Instagram posts. It runs as the Photo captions workflow (`photos.yml`), started by the build when there are new photos, by the Logic App at 03:02 Pacific, and by two GitHub crons that arrive late. The site build itself never calls a model. The full write-up is [docs/photos.md](../../../docs/photos.md).

| Stage in `catalog.mjs` | What it does                                                                                                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| scan, capture          | fingerprint new files, read EXIF; HEIC, TIFF and RAW have no EXIF in their build JPEGs, so clock and camera come from the originals (never location)                                      |
| group                  | files become shots (camera, clock and subsecond); bursts are the same session within 60 s                                                                                                 |
| iNaturalist            | refresh the index of his observations, match frames by fingerprint, then by time (±5 min, research grade), learning each session's clock offset                                           |
| analyse                | one vision call per shot that needs it (`analyse.mjs`)                                                                                                                                    |
| lines, website         | caption first lines (`lines.mjs`), alt text (`captionFor`) and the shorter visible caption (`shortCaptionFor`) by code, and a description per session once every photo is analysed (`website.mjs`), merged into `_session.json` as `alt`, `caption` and `description` with an ETag (`sidecars.mjs`) |
| save, then Instagram   | the record is saved before the Instagram stage, so a failure there can't lose website work. Instagram planning is in the [instagram-posting](../instagram-posting/SKILL.md) skill         |

State is private in Blob under `metadata/photos/` (`catalog.json`, `inat-index.json`, `taxa.json`, `facts.json`). The website text lands in `originals/<prefix>/_session.json`, the same file /admin edits. Wording belongs to [truman-voice](../truman-voice/SKILL.md), [caption-voice](../caption-voice/SKILL.md), [humanizer](../humanizer/SKILL.md) and [site-copy](../../instructions/site-copy.instructions.md); this skill is about how the text gets made and shipped.

## Truman's rules for the pipeline

- **iNaturalist is the source of truth** for anything alive (2026-10-10). Never name a species by hand in copy: the pipeline rejects species names nobody verified, and a hand edit would skip that check. A wrong or missing ID gets fixed on his iNaturalist, by him.
- **Look once.** "don't run this openAI analysis twice for every image. create a master known info for each image" (2026-10-10). Everything is written from the one record.
- **Never make things up.** No guessed behaviour ("you cant infer they are breeding and releasing", 2026-10-07), no names you aren't sure of. `claims.mjs` checks what voice text may claim.
- **Captions are written for search, session descriptions are search first and then his voice, and his full voice is for Instagram.** "I care more about instagram human like... the website, the first party voice isn't as important" (2026-10-13). Alt text stays precise and names the place. Descriptions changed on 2026-11-27 (verdicts below).
- **Show drafts before changing what it writes, and never pause posting**: "don't pause any image posting, i just want to see the drafts for the final version of captions you have before you update the pipeline going forward" (2026-10-13).
- **His edits win.** Anything changed in /admin is never rewritten. Clearing the field hands it back to the pipeline.
- **Repeatable**: a new session must get its captions and description with nothing done by hand (2026-10-10).
- **Never name a precise place for an observation iNaturalist has obscured.** He approved this on 2026-10-10 ("this looks good") to protect sensitive herps, and it was built on 2026-11-27: such a photo names only its session's `location`, everywhere (`broadSession`, docs/photos.md).

## Commands

| Command                                                                                | What it does                                                                                                                      |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `npm run photos -- status`                                                             | counts: analysed, matched, conflicts, given up, descriptions and why any failed their checks                                      |
| `npm run photos -- preview [slug]`                                                     | writes `.cache/photos/preview.html`: captions and descriptions, with today's site text in grey where the next run would change it |
| `npm run photos -- redo <photo>` / `redo --session <slug>`                             | fresh vision look on the next run                                                                                                 |
| `npm run photos -- unmatch <photo>`                                                    | takes a wrong same-moment match off a photo for good; the next run looks again without it                                         |
| `npm run photos -- redescribe <slug>`                                                  | rewrites the description on the next run, unless he edited it                                                                     |
| `gh workflow run photos.yml -f limit=<n> -f dry_run=true -f overwrite=false`           | a run now; `dry_run` writes nothing to the site; `overwrite` (one run only) replaces copy that was never his                      |
| `node scripts/photos/catalog.mjs --local --provider mock [--only <slug>] [--no-write]` | local runs without Azure or a model                                                                                               |

`<photo>` is a full `session/file` id or any unique part of a filename. The CLIs need `az login` with Blob data access; `--local` uses `.cache/photos/state`.

## Fix a caption, a description or a species

- **Wording of one caption or description**: edit it in /admin. It's his from then on.
- **A fresh look at one photo**: `npm run photos -- redo DSC01234`, then `gh workflow run photos.yml` or wait for the next run. That also rewrites the session description (unless edited) and that photo's planned post.
- **A wrong or missing species**: ask Truman to fix or add the observation on iNaturalist. The next run refreshes the index, a changed taxon forces a new look, and caption, description and unpublished posts follow. Still unmatched? Check the photo has a capture time and the observation's time (whole-hour time-zone slips are allowed for close fingerprint matches), then `redo` it. `status` lists photos the model flagged as not matching their ID; those lose the name and stay off Instagram until fixed.
- **The species of something else photographed minutes apart**: if the record says `via: "moment"`, the observation is right and the match is wrong, so there's nothing for Truman to fix on iNaturalist. `npm run photos -- unmatch <photo>` drops it and records it in `notInat` so the same-moment check never offers it again. `redo` alone repeats the mistake (lesson 16).
- **A peak or lake that should be named**: put the name in the session title, location or folder name, then `redo --session <slug>`.
- **A typo from the folder name**: rename the session folder (photo-sessions). `scripts/photos/placenames.mjs` fixes swapped letters in place names, and the uploader refuses them.

## Roll out a wording or rules change

1. Record the feedback first: his rewrites go in caption-voice's "His rewrites" and `HIS_STORIES` in `scripts/photos/voice.mjs`; rules for how he writes go in truman-voice.
2. Hold the website: `gh variable set PHOTOS_HOLD_WEBSITE --body true`. Every run then writes privately only. Posting continues. For a change to descriptions only, `--body descriptions` holds just those, so captions (an approved fix, a corrected species) keep going live meanwhile.
3. Change the prompts or checks (`voice.mjs`, `lines.mjs`, `website.mjs`, `claims.mjs`, `facts.mjs`) with tests, and bump the version that re-runs what changed (below). Push.
4. `gh workflow run photos.yml`, then `npm run photos -- preview` and `npm run social -- preview`. Without Azure access on this machine (the CLI hangs on credentials), take the page the held run uploads: `gh run download <run id> -n captions-preview`. Give Truman the pages as Windows-openable links (ship-and-ci) and wait for his OK.
5. After his OK: `gh variable delete PHOTOS_HOLD_WEBSITE` and `gh workflow run photos.yml`, which writes the sidecars and redeploys.

| Constant              | File                         | A bump redoes                                                                                        |
| --------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| `ANALYSIS_VERSION`    | `analyse.mjs`                | every vision look. The only one that pays for vision again (a full pass was estimated at $10 to $15) |
| `LINE_VERSION`        | `lines.mjs`                  | every caption's first line (about 8 minutes)                                                         |
| `DESCRIPTION_VERSION` | `catalog.mjs`                | every description with no note behind it (about 15 minutes); `NOTED_VERSION` redoes the ones that are his notes |
| `FACTS_VERSION`       | `facts.mjs`                  | the facts                                                                                            |
| `CAPTURE_VERSION`     | `catalog.mjs`                | capture facts read from originals                                                                    |
| `VOICE_VERSION`       | `voice.mjs`                  | planned Instagram openings                                                                           |
| `POST_VERSION`        | `scripts/social/compose.mjs` | the poster refuses drafts older than this until they're rewritten                                    |

A run handles 300 photos by default (`limit`); the archive was about 1,250 in October 2026, so a full regeneration needs a bigger `limit` or several runs.

## A failed or missing run

- No run at all: the job needs `AZURE_OPENAI_ENDPOINT` and `AZURE_OPENAI_DEPLOYMENT` (or another provider with `PHOTOS_ENABLED=true`). The Logic App starts it daily; `gh workflow run photos.yml` starts it now.
- Model 401: the identity the workflow signs in as lacks the OpenAI role (`a6e759b`). 429s are retried.
- "Instagram stage failed; the website copy is unaffected": the run exits 1, but the redeploy still happens.
- "Couldn't update a session file": ETag conflicts after three tries, usually an admin save at the same moment. Run again.
- Run logs show counts and redacted errors only. `npm run photos -- status` shows the state.

## Truman's verdicts

- 2026-10-06: descriptions "not sound so AI", no em dashes, shown only inside the session; "don't name animals or locations if you aren't sure... keep it high level or pull from inaturalist"; the Lijiang session was missing a description.
- 2026-10-10: "how can we automate this so any future session uploads get a descripton"; the one-record design with iNaturalist as truth; "i haven't hand written any session descriptions or captions ever, so you can overwrite all of those on the first run."
- 2026-10-11: "'against a dark background'... are not how humans talk." Focus on the animal, its name and what it's doing.
- 2026-10-11: "tell me how this caption had a typo in oregon?? fix that issue."
- 2026-10-13: Kauai photos "not pulling the actual species names. I put them on inaturalist", and "make sure instagram caption pipeline doesn't have this same issue."
- 2026-10-13: website copy search-first, Instagram in his voice (`1ccb015`); "Looks good deploy those changes" after reviewing drafts (2026-10-14).
- 2026-11-09, after an audit of what read as AI: captions "yes make a good balance for captions, but use animal species name when available" (the visible caption is the name and place plus real behavior, the long line moved to `alt`); descriptions "no, just cut to more natural sounding, shorter descriptions" instead of writing trip notes (one or two sentences, `DESCRIPTION_VERSION` 8). The first held draft still opened 20 of 65 with a rotating "Saw", "Got to see", "I came across", so a description now opens on the place or the animals unless his notes say what he did.

- 2026-11-27, of the search-only descriptions: "the blcok of tex tfor each hobby still reads like AI, not like my voice. same with session descriptions." All 68 were one template, the animals "in" the place and then a sentence of weather or scenery ("Low clouds hid the upper mountain slopes"), and one named "a hiker" who might have been him. From mocks of ten (`mocks/side-projects/sessions/`, design-mocks) he picked his voice with the place and main animal still up front, over his full voice. The prompt now asks for one thing he'd point out after the place, rejects a scenery-only second sentence, a description with nothing of his in it, and anyone in the photos, and uses his notes nearly word for word (`DESCRIPTION_VERSION` 9). Only 2 of the 68 trips had notes.
- 2026-11-27, on the drafts for observations iNaturalist hides (the site review's F-01): he chose "Ship it: sensitive species and the ones I obscured myself" over sensitive species only, so the 39 photos from observations he obscured himself get the broad place too, along with the 16 sensitive ones.
- 2026-12-17, told the website had been held since 2026-11-27 with 61 captions and 68 description drafts behind it, and that the drafts leaned on one formula: "go ahead with whatever you think is best". The captions went out first under the new descriptions-only hold. The descriptions were redrafted twice (lesson 17), read against the ten targets he picked, and published at `DESCRIPTION_VERSION` 11.
- 2026-12-22, from the December site review: fix UX-2 ("every session description follows one template") and UX-5 ("36 captions describe a person"), with the replacement lines he'd read there. A description without his note is one plain sentence and stops, and Trollstigen and the Eastern Washington otters, which are his notes, stay as they are.

## Hard-won lessons

1. **A session went live with no description and no warning**, because no model was configured. Keyless Azure OpenAI and loud warnings on blank sessions followed (`9fd7ec8`).
2. **Analyse once.** Two pipelines looking at the same photos would have paid twice and disagreed. One record feeds everything (`d39eabc`).
3. **A content filter refused a harmless photo and it retried forever**, blocking its session's description. Refused photos are marked unreadable, never retried, and don't block anything (`728fec9`).
4. **Captions read like alt text** ("clinging to a green stem against a dark background"). First lines are their own text-only step, facts come from Wikipedia, and no line describes the backdrop or the pose (`24881aa`). Descriptions describe the moment, not the photo (`bf53cd6`).
5. **Folder typos spread everywhere.** "Crater Lake Oreogn" reached four captions and a hashtag (`2ac6a1c`). "Napali" against "Nā Pali" lost a fun fact until accents and spaces were folded (`dba15e8`).
6. **iPhone photos had no species.** HEIC build JPEGs carry no EXIF, so there was no capture time to match on. Capture facts now come from the originals, close matches allow whole-hour time-zone slips, and photos get a new look when a new observation appears (`773bb84`). Files rewritten by the GPS cleanup needed their EXIF parsed after its header (`5480d17`). Fourteen Kauai photos gained species.
7. **Re-read his words before turning them into a rule.** Limiting "I" openers contradicted his own "I usually start with 'I' or a verb" and was reverted (`88ec0a8`, `5994f96`). Quotas on a phrase made the model hop between synonyms, so stand-ins are banned instead (`feb1b7e`).
8. **Code fills names after the model writes**, so grammar around them needs fixing up: "this two North American river otters", "a agami heron" (`09fa609`).
9. **Search-first copy fixed an SEO regression**: seven Mount Baker photos had identical alt text and descriptions had dropped place names (`1ccb015`).
10. **27 hummingbirds got 27 pose-only lines.** Photos may share a line; poses never make one (`483f387`).
11. **A description stuck on old text** because the copy check matched a species name both shared. Species names are stripped before that check (`eb81fee`).
12. **Every documented setting must be wired into the workflow.** Three documented variables did nothing because the workflow never passed them (`1ea824a`).
13. **One line can't be both alt text and a caption.** The literal line search and screen readers want ("perched on a branch among green leaves") read as alt text under all 1,252 photos, 88% in one shape. The visible caption is now its own shorter line and the long one is `alt`. Descriptions written from those captions became species inventories (rotating "Spotted", "Came across", "Found" openers, "rested in hands", "There were also..."), so they're one or two sentences with three animals at most, open on the place or the animals, and checks reject the tells (2026-11-09). Banning an opener once it's used three times is what made the model hop synonyms; banning the whole family of "I did" openers is what stops it.
14. **The model tier was picked on his photos** (2026-10-10). On the Tapir Valley session the budget tier got 3 to 4 of 10 wrong (the tapir as "a large mammal", a frog as "a salamander", a mossy rock as "a stone wall"), and the top tier was no better than the middle one at five times the price. The middle tier (`gpt-6.1-sol`) stayed until `gpt-6.1-terra` came out at half the price. On 12 Tapir Valley photos both agreed with his iNaturalist species on all 11 that have one, terra with a little less detail, and he switched: "new caption is fine" (2026-12-31). Its Instagram openings weren't compared. To go back, set `AZURE_OPENAI_DEPLOYMENT` to `gpt-6.1-sol`, which is still deployed. Test any switch on a real session before rolling it out: `scripts/photos/compare.mjs` puts two models side by side (docs/photos.md, "Trying another model").
15. **A dead bird left a canyon photo with no caption.** Death Valley showed 57/58 captioned (2026-11-18). The same-moment check sends the photo with the iNaturalist photos of observations made within five minutes, and one was a dead northern flicker, which Azure's image filter refuses (`content_policy_violation`). The refusal was taken as the canyon photo's own, so it was given up on without a look, though it passes alone. A refusal in that check now asks about each observation alone and skips the refused ones (`sameMomentMatch` in `analyse.mjs`), so only the main look can mark a photo refused. To find what a refusal came from, replay the calls with `askJson` from `model.mjs` (the endpoint and deployment are repo variables, and `az login` is enough to call it).
16. **A frog was captioned "Rhinoceros katydid" on the Mimic insects page** (2026-12-17). Tenorio's `DSC06122` shows a frog only as a shadow through a backlit leaf. It had no observation of its own, the same-moment check showed it the katydid logged four minutes later, and the model matched them with high confidence, three times out of three on replay. The main look was then told "katydid" and agreed (`idCheck: "fits"`). A matched photo skips the same-moment check, so `redo` would have repeated it. `comparePrompt` now makes the model name image 1 on its own first and never match a silhouette or shadow (replayed: the frog turned down 3/3, ten real matches kept, pupfish and kelp crabs included), and `unmatch` takes a wrong one off for good. An audit of all 180 same-moment matches that day found no other: each was screened for burst-mates of another kind, silhouette or shadow wording and gaps over two minutes, and the flagged ones and the 29 on the animal pages were checked by eye against their observation photos.
17. **A held rollout sat for three weeks and took approved fixes with it** (2026-11-27 to 2026-12-17). The description drafts waited for his OK under `PHOTOS_HOLD_WEBSITE=true`, the preview never reached him, and the hold also stopped the broad-place captions he had approved, a snail the Crabs page called a hermit crab, and renamed species. Use `--body descriptions` when only descriptions are under review, and hand him the preview in the same turn as setting a hold. The drafts themselves ended nearly all 68 on "such a", "I love", "so cool" or "it's crazy how" about an animal's colours, because the check made every sentence after the first carry an opinion word; two of his ten targets would have failed it. Each session now gets a kind of remark from its slug (`takeFor`, like `shapeFor`), a plain judgement counts ("look even better at night"), and vague stand-ins ("a duck and dark birds") are rejected. The first redraft swapped "I like" in for capped "I love" on 13 pages and leaned on "really stands out", lesson 7 again: they're now one habit, a habit over its share is sent back with the page's own kind of remark rather than "say it another way", and a page is never turned away for the remark it was given (`fccf2f2`).
18. **The prompt taught the thing the rules forbid** (2026-12-22). The first-lines prompt had "A hiker on a ridge below Mount Rainier" as its example, the check for people only ran on descriptions, and 48 visible captions had a person in them, a few of whom look like him. The person belongs in the alt text, so the line keeps them and a second one, `shown`, is the caption. When a rule is added, read every example in the prompts against it. The fix asks again only for lines with someone in them (`needsLine` in catalog.mjs), so `LINE_VERSION` stayed put and the other 1,390 captions didn't move.
19. **Asking a model for one human touch per page makes a template** (2026-12-22). Four versions tried to vary the remark: shapes, kinds of remark, shares of each habit. Each still ended nearly every page on a remark about one detail. What he hasn't said can't be written for him, so the remark is gone.

## Gotchas

- The archive's search reads the captions (docs/product-experience.md, "Search by animal or place"). The scientific name in parentheses is what places a photo under "salamander" or "bird", and a plain caption is placed by its last noun, so a caption without either is only found by its own words (2026-12-24).
- `scripts/photos/text.mjs` and `voice.mjs` read other files by exact heading: truman-voice from `## How he writes` to `## Where it applies`, caption-voice from `## How a post reads` to `## Procedure`, and site-copy's `Never sound like a language model`, `Voice`, `Sentences` and `Do not write` sections. Renaming one silently empties a prompt.
- The website hold and `dry_run` stop only `_session.json` writes. Planned Instagram posts are still rewritten, and the live poster publishes them. To read new post openings before they go out, run the pipeline on a local copy of the state instead (instagram-posting, "Show Truman what's coming").
- `redo` also redoes the session description. A trip note (`npm run social -- note`) rewrites the description and planned openings too.
- A caption edited in /admin never updates again, even when the iNaturalist ID changes. Clear it to hand it back.
- A new session is invisible to the pipeline until a build has written `metadata/admin-index.json`.
- iNaturalist's `obscured` covers two cases: a sensitive species, hidden for everyone, and an observation he set to obscured himself (in November 2026, 26 and 81 of the matched photos). The record keeps one flag for both, and the rule treats them alike. Anything that writes about a photo goes through `sessionFor(s, session)` in catalog.mjs, never `sessionOf` directly, or the spot comes back. A photo can sit in two sessions, so the website passes the session it's writing (a trial run showed four captions taking the other session's place).
- Rate limits: the model at 50K tokens a minute (backfills slow down, and two at once share it), iNaturalist about one request a second, Wikipedia one per 1.2 s.
- Azure's image filter refuses some harmless photos on their own, and a `redo` gets the same answer: a vole in snow (`minnesota-wildlife-dec-2025/DSC01932.JPG`) and a person crouched under a palm (`costa-rica-el-zota-biological-station-sept-2026/IMG_0200.JPEG`), checked 2026-11-18. Those need a caption written in /admin.

Add new verdicts and lessons here, dated, in the commit that acts on them.

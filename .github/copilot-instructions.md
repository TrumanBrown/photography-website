# Project guidelines

## Finishing a change

When Truman asks for a change, it isn't done until it's pushed. Don't stop at local edits, and don't
ask whether to push.

1. Run the checks that cover the change. CI runs `npm test`, `npm run lint` and `npm run check`
   ([lint.yml](workflows/lint.yml)). ESLint errors under `mocks/` are local only; that folder is
   gitignored. Anything that moves also passes `node scripts/motion-check.mjs` on the built site,
   at desktop and phone sizes, before it's pushed: it has to be smooth the first time
   ([site-motion](skills/site-motion/SKILL.md#measure-it-before-it-ships)).
2. Commit on the current branch (normally `main`) with only the files the change touched. Leave
   untracked scratch files out.
3. Push, then watch the runs it starts (`gh run list`, `gh run watch`) and fix anything that fails.

A push to `main` that touches more than Markdown and `docs/` deploys the site
([build-and-deploy.yml](workflows/build-and-deploy.yml), [docs/cicd.md](../docs/cicd.md)).

Commit messages follow the existing log: a plain sentence-case summary line, then a short paragraph
or two on what changed and why.

The one exception to pushing: when Truman asks to see it first ("host it locally", "preview
first"), commit on a branch or in a worktree, serve it on a free port, give him the links, and push
when he says so ([ship-and-ci](skills/ship-and-ci/SKILL.md)).

Other Copilot sessions often work in this checkout at the same time. Stage only your own files,
never restore, stash or reset files you didn't change, and `git pull --rebase` before pushing.

## Working with Truman

- Why the site exists, in his words: "mainly a side project but I wanted to make it to host my
  photos at full res and share with friends and family easily. I also wanted to learn a new tech
  stack and get coding again" (2026-06-17). Since 2026-10-25 the repo is also a resume piece, to
  show "how I took normal "vibe coded" thing and made it into a full flegded prod website", so the
  README and docs point to trumanbrown.com.
- He owns the site "like a PM would own a product": "consistent, with a clean theme and story"
  (2026-11-09). Names, counts and wording agree across pages. Before suggesting a change, read
  that part's verdicts so a rejected idea doesn't come back.
- He works from Windows into this WSL checkout, on more than one PC, and the Linux user name
  differs between them. Give files as Windows paths from `wslpath -w <file>`
  (`\\wsl.localhost\Ubuntu\home\<user>\projects\photography-website\...`, or `C:\Users\<user>\...`
  for a file on the Windows side) and servers as `http://localhost:<port>/` links, never bare Linux
  paths. Print the whole path as text he can copy: a link that shows only the file name, or a
  `file:///C:/...` link, doesn't open from his WSL VS Code window ("i cant open them from wsl vs
  code window", 2026-11-12). It stays in WSL on every PC: a dev container or native Windows came up
  and "contairized is interesting but don't want to do that yet" (2026-10-25).
- He switches between a laptop and a desktop and wants "the same prompt to produce the same
  results on both machines" (2026-10-25). His copilot-home hook pulls this checkout
  (`git pull --ff-only`) and syncs the gitignored `mocks/` and `scripts-local/` through a private
  repo when a session starts here, and pushes those two folders when a turn ends
  ([docs/session-handoff.md](../docs/session-handoff.md#setting-up-on-a-new-machine)). If
  `~/.copilot/logs/photo-local-sync.log` says the pull failed, pull by hand before loading skills.
- When you report a change, say what a visitor sees differently, before and after, with
  screenshots for anything visual: "explain more from the customer perspective for each change"
  (2026-06-10). Check the before state yourself. A guessed "before" once had to be corrected with
  his screenshot.
- A small dependency is fine when it makes the result meaningfully better: "if some minimal
  dependencies results in a meaningfully better experience, graphics, accuracy, etc. then use
  those and just make sure to doucment exactly what you do" (2026-06-23). Component libraries are
  still ported by hand ([site-motion](skills/site-motion/SKILL.md)), and tools on his machine stay
  few ([azure-ops](skills/azure-ops/SKILL.md)).
- Update the docs a change touches in the same commit, in plain words someone rebuilding the site
  could follow.
- The repo is public. No secrets, Azure ids, personal email or the Instagram account in code,
  docs, skills or logs.
- The site has to cost him under $15 a month, and less is better (2026-12-28). He pays for it
  himself now, so the old rule about never holding a feature back for Azure's cost is over. Visitors
  still shouldn't notice a cut in speed or photo quality. Say what a new feature adds to the month's
  bill, and never add a paid call a visitor can trigger ([azure-ops](skills/azure-ops/SKILL.md)).
- When he says he's walking away, make the calls yourself from his prompts and the docs, write
  each assumption down and keep going: "if any decisions needed make them on your best judgement"
  (2026-07-08). While he's around, ask about meaningful changes and play a sound when you need
  him: `powershell.exe -NoProfile -Command "[System.Media.SystemSounds]::Exclamation.Play()"`
  (2026-10-11).
- On long work, tell him where it stands and what's blocking it without being asked: "youve been
  working for horus on this, what is the current status and what are you stuck on" (2026-10-15).

## Skills

Each part of the site with a history has a skill in [skills/](skills/): how that part works, the
procedure that works for it, Truman's verdicts, and the lessons that cost a round of rework. Load
the matching skill before changing that part, even when the change looks small.

For anything under Things to try, play the built page against
["Before he sees a puzzle or a toy"](skills/hobby-pages/SKILL.md#before-he-sees-a-puzzle-or-a-toy)
without being asked, and give that list to any subagent working there. He has said each thing on it
once: "make sure you do them without me telling you" (2026-12-29).

| Skill                                                                                                                                | For                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| [front-door](skills/front-door/SKILL.md)                                                                                             | the title screen at /, About me under it, the 3D camera, animal pages, the radar                    |
| [photo-sessions](skills/photo-sessions/SKILL.md)                                                                                     | uploading, splitting or renaming sessions, sidecars, the admin panel, builds broken by session data |
| [image-delivery](skills/image-delivery/SKILL.md)                                                                                     | full resolution, the lightbox, image sizes and priority, captions under photos, the Blob bill       |
| [session-globe](skills/session-globe/SKILL.md)                                                                                       | globe pins, the spin, the flight into a session                                                     |
| [hobby-pages](skills/hobby-pages/SKILL.md)                                                                                           | Things to try: adding or changing a hobby, species and facts, galleries, maps                       |
| [hobby-scenes](skills/hobby-scenes/SKILL.md)                                                                                         | the animation that plays when a hobby card is clicked                                               |
| [narrow-nature](skills/narrow-nature/SKILL.md)                                                                                       | the daily puzzle, its data and its map                                                              |
| [site-motion](skills/site-motion/SKILL.md)                                                                                           | every other animation and interaction, and ports from component libraries                           |
| [design-mocks](skills/design-mocks/SKILL.md)                                                                                         | mocks and design directions before anything is built                                                |
| [photo-captions](skills/photo-captions/SKILL.md)                                                                                     | the captions pipeline: species, descriptions, re-runs, rolling out changes                          |
| [instagram-posting](skills/instagram-posting/SKILL.md)                                                                               | the Instagram pipeline: planning, posts, stories, failures, the token                               |
| [ship-and-ci](skills/ship-and-ci/SKILL.md)                                                                                           | checks, commits, pushing, failed runs, CSP hashes, parallel sessions, local previews                |
| [azure-ops](skills/azure-ops/SKILL.md)                                                                                               | Bicep, identities, settings, API functions, cost, security                                          |
| [truman-voice](skills/truman-voice/SKILL.md), [caption-voice](skills/caption-voice/SKILL.md), [humanizer](skills/humanizer/SKILL.md) | anything in his voice, Instagram captions, text that sounds like AI                                 |
| [stipple-plates](skills/stipple-plates/SKILL.md)                                                                                     | the hobby card drawings                                                                             |

## Writing lessons down

Truman expects a lesson to be learned once. When he says to remember something, rejects a result,
approves one after rework, or a bug turns out to have a cause the next session could trip on, write
it into the matching skill in the same commit as the change.

- His verdicts go under "Truman's verdicts": his local date, his words, kept short.
- Lessons go under "Hard-won lessons": what went wrong, why, the rule now, and the commit.
- If a step in a procedure caused the problem, fix the step itself. Fix or delete anything a later
  change made untrue.
- A rule for every public page belongs in [instructions/](instructions/) (site-design or
  site-copy). How he writes belongs in the voice skills. Keep their headings as they are:
  `scripts/photos` reads sections of truman-voice, caption-voice and site-copy by exact heading.
- If no skill fits and the area will come up again, start one (a folder named like its `name`, and
  a description with "Use when" triggers) and add it to the table above.
- Skills are public too: no secrets, ids, account names or exact private locations.

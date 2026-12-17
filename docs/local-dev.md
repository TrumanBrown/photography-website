# Local development

> Audience: anyone who has just cloned the repo.

## Requirements

- **Node.js 22.23.4 or newer**, using the Node 22 line in [.nvmrc](../.nvmrc). On Ubuntu 24.04: install via [NodeSource](https://github.com/nodesource/distributions); on macOS via `brew install node@22`; with `nvm` use `nvm install && nvm use`.
- **npm 10+** ships with Node 22.
- (Optional) **`az` CLI** if you want to test the prebuild against a real Azure account, upload photos, or use the `photos`/`social` commands.
- (Optional) **`gh` CLI** for the bootstrap scripts and `upload-session.sh --build`.
- (Optional, only for `npm run prebuild:remote` against real RAW or HEIC photos) the converters CI installs: `dcraw_emu` from `libraw-bin` (`sudo apt install libraw-bin`) for RAW, and Python 3 with `pillow` + `pillow-heif` (`pip install pillow pillow-heif`) for iPhone HEIC.
- (Optional) **exiftool** (`sudo apt install libimage-exiftool-perl` or `brew install exiftool`), only to run `scripts/location.mjs` or `prebuild:remote` on photos that record a GPS position yourself, and for the tests that need it, which are skipped without it. Uploading doesn't need it: the build removes GPS in GitHub Actions ([security.md](security.md#photo-locations)).

## First-time setup

```bash
git clone <your-repo>
cd photography-website
npm ci            # exact dependency install from package-lock.json
npm ci --prefix api
```

### Ubuntu / WSL

Work as your normal Linux user, not `root`, and make sure that user owns the
checkout and the folder it sits in before installing dependencies. Do not use
`sudo npm`.

```bash
sudo apt-get update
sudo apt-get upgrade
sudo apt-get install --no-install-recommends libraw-bin libimage-exiftool-perl python3-venv
gh auth login --web --scopes workflow    # workflow: lets git push .github/workflows changes
gh auth setup-git
git config --global user.name "<Your Name>"
git config --global user.email "<id>+<user>@users.noreply.github.com"
az login --use-device-code
az bicep install
```

Every commit's author email is public, so commit with your GitHub noreply
address (GitHub shows it under Settings → Emails), see
[security.md](security.md#secret-hygiene).

CLI sign-ins belong to the Linux user that ran them. `az account show` can
display an account even when its cached sign-in has expired; verify a fresh
token without printing it:

```bash
az account get-access-token --resource https://storage.azure.com/ --query expiresOn -o tsv
```

After system-library updates or a change to WSL's default user, save your work
and restart the distro from Windows. Do not restart WSL while another session
is still working in it.

Copilot chat sessions belong to the Linux user too. They're kept in
`~/.copilot/session-state/`, so once WSL's default user changes from `root`,
chats started as root no longer show up in VS Code. To open one again, find
it, copy it into your own folder and reload the window:

```bash
sudo sh -c 'grep -l photography-website /root/.copilot/session-state/*/workspace.yaml'
sudo cp -a /root/.copilot/session-state/<id> ~/.copilot/session-state/
sudo chown -R "$USER:$USER" ~/.copilot/session-state/<id>
```

## Common commands

| Command                                                         | What it does                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                                   | Astro dev server with hot reload on http://localhost:4321                                                                                                                                                                                                                                       |
| `npm run build`                                                 | Production build into `dist/` (copies the Birding WASM runtime and checks CSP hashes first)                                                                                                                                                                                                     |
| `npm run preview`                                               | Serve `dist/` locally (mimics SWA)                                                                                                                                                                                                                                                              |
| `npm run check`                                                 | Verify inline CSP hashes, then type-check Astro + content schemas                                                                                                                                                                                                                               |
| `npm run check:csp`                                             | Verify the five inline scripts (two theme scripts, the lead-photo chooser, the page landing, the title screen's) match `staticwebapp.config.json`                                                                                                                                               |
| `npm test`                                                      | Run the Vitest suite: site helpers, API functions, prebuild validation, session/date logic, Blob/HTML helpers, hobby engines, and the photo + social pipelines                                                                                                                                  |
| `npm run test:watch`                                            | Same suite in watch mode while developing                                                                                                                                                                                                                                                       |
| `npm run lint`                                                  | ESLint over the whole repo (blocking in CI)                                                                                                                                                                                                                                                     |
| `node scripts/motion-check.mjs <url>`                           | Measure an animation in a real browser with the GPU (from WSL it uses Windows' Node and Brave, Edge or Chrome): the longest gap between frames on screen while something moves, what caused it, and whether it's within budget. Run it on the build for anything that moves (site-motion skill) |
| `npm run fixtures`                                              | Generate two synthetic sessions in `src/content/sessions/`                                                                                                                                                                                                                                      |
| `npm run fixtures:many`                                         | Generate ~40 synthetic sessions across 5 years (great for testing the sidebar at scale)                                                                                                                                                                                                         |
| `npm run prebuild:remote`                                       | Sync sessions from real Blob Storage (needs `AZURE_STORAGE_ACCOUNT` env and `az login`)                                                                                                                                                                                                         |
| `npm run prebuild:local`                                        | Run prebuild in local-only mode; auto-seeds fixtures if no sessions exist                                                                                                                                                                                                                       |
| `npm run photos -- <command>`                                   | Photo caption pipeline: `status`, `preview`, `redo`, `redescribe` ([photos.md](photos.md#day-to-day))                                                                                                                                                                                           |
| `npm run social -- <command>`                                   | Instagram plan: `status`, `preview`, `skip`, `approve`, `retry` ([social.md](social.md#day-to-day))                                                                                                                                                                                             |
| `node scripts/reveal-photos.mjs <hobby> candidates` then `pick` | Pick the reveal-card photos by eye from contact sheets, for `herping` or `tide-pooling` ([hobbies.md](hobbies.md#real-photos-in-the-reveal-card))                                                                                                                                               |
| `npm run build:herp-geo`, `npm run build:day-list`              | Regenerate the herping map geometry, add Day list places (`-- --append`, `--extra` for More lists, `--retag` to refresh native/introduced labels only)                                                                                                                                          |
| `npm run build:day-list-relief`                                 | Re-cut the Day list map's terrain tiles from Natural Earth ([hobbies.md](hobbies.md#the-map))                                                                                                                                                                                                   |
| `npm run build:day-list-borders`                                | Rebuild the Day list map's country and state borders from Natural Earth ([hobbies.md](hobbies.md#the-map))                                                                                                                                                                                      |
| `npm run format`                                                | Prettier write                                                                                                                                                                                                                                                                                  |
| `npm run format:check`                                          | Prettier check (currently advisory in CI)                                                                                                                                                                                                                                                       |

## Workflow you'll actually use day-to-day

```bash
# Only generate fixtures if you do not already have local sessions.
npm run fixtures      # or fixtures:many

# Run dev server
npm run dev

# In another terminal, type-check before committing
npm run check
```

The dev server hot-reloads on any file change. Component edits appear instantly; content-collection schema changes need a full restart.

Keep existing local sessions and `staging/` photos: they are gitignored, and
may include photos that have not been uploaded. A normal setup does not need
to remove them. Collection schemas and JSON glob loaders live in
`src/content.config.ts`.

## Adding a session

The easy way, drop photos in `staging/` and run the upload script:

```bash
# 1. Put your photos in a named folder under staging/
mkdir -p staging/2026-japan
cp ~/photos/japan/*.jpg staging/2026-japan/

# 2. Upload to Blob Storage and trigger a build
./scripts/upload-session.sh 2026-japan --build
```

The script handles Azure auth (auto-switches tenant via `.env`), filters to
accepted file types (JPG, HEIC, PNG, TIFF, RAW), uploads to a private inbox
(the `incoming` container), and optionally triggers the build. See [staging/README.md](../staging/README.md).
The argument must name one direct child of `staging/`; every session folder must
map to a unique public slug and contain at least one image.

Phones write where each photo was taken into the file, and anyone with a
published photo's link can download it. So uploads wait in that private inbox,
and the build removes the GPS position before publishing them to `originals`.
Only metadata changes: the published file is byte for byte the image you shot,
at full resolution, camera settings included. It all runs in GitHub Actions, so
uploading needs nothing beyond `az` (and `gh` for `--build`). Details:
[security.md](security.md#photo-locations).

The folder name becomes the session's web address, and captions read place
names from it. So the script stops on a misspelled state, country or island
(`crater-lake-oreogn-sep-2025`) and says what to rename it to. Add
`--keep-names` to upload it as it is.

### Setting session metadata

Two options:

- **Admin panel** (no code): visit `/admin`, sign in with GitHub, edit title,
  cover thumbnail, location, description, and display order in the browser.
  See [admin.md](admin.md).
- **`_session.json` sidecar**: add this file at the session's prefix root in Blob
  Storage (the admin panel writes the same file):
  ```json
  {
    "title": "Japan, Spring 2026",
    "date": "2026-03-15",
    "location": "Tokyo → Kyoto",
    "description": "Two weeks chasing cherry blossoms.",
    "cover": "DSC03421.jpg",
    "order": 5
  }
  ```

`date` must be a real `YYYY-MM-DD` calendar date. Prebuild validates the whole
sidecar and fails with the field path instead of publishing partial defaults.

`cover` picks the card thumbnail and the link-preview image. The session page
opens on a separate wide banner, which is a hard crop: upright frames lose most
of their height. Set `"banner"` to the filename you want there and it is used
as-is. Leave it out and the banner derives one: the cover when the cover is
landscape enough, otherwise the widest photograph in the session. Add an
optional `"bannerFocus"`, any CSS `object-position` such as `"center 30%"`, to
steer where that crop sits.

### Title and description conventions

Session titles follow `Place, Region, Month Year`:

```
Zhangjiajie, Hunan, April 2026
Gunn Peak, Washington, June 2026
Tortuguero night walk, Costa Rica, September 2026
```

The specific place goes first because that's the word people search for, and
the shape stays the same across the archive so the session list reads as one
set rather than thirty separate naming decisions. Keep the month in step with
the date the page displays, which prebuild derives from EXIF.

Descriptions show on the session page only. The archive's cards show the
title, date, location and photo count, so the same sentences never sit on two
pages.

A species is only ever named from your own iNaturalist observation of that
photo. Everything else gets plain words ("a tree frog", "a heron"): a wrong
species name is worse than no name at all for a naturalist audience, and it
can rank the page for something it isn't.

Changes go live on the next build. Click **Run workflow** on `Build and Deploy`
(or **Rebuild Site** in the admin panel) and they're live in about 8 minutes, or
wait for the hourly build.

Full pipeline walkthrough: [image-pipeline.md](image-pipeline.md).

### Captions and descriptions

After a build publishes new photos, the **Photo captions** workflow looks at
each one once with a vision model, matches it to your iNaturalist
observations, and writes a caption for every photo and a description for every
session into `_session.json`. A blank title or location gets drafted too. The
site rebuilds with them, usually within half an hour of the upload. Edit any of
it in `/admin` and your version stays: the pipeline never overwrites text
you've changed.

It needs a vision model. The recommended one is keyless Azure OpenAI in your
own tenant, so photos never leave it and there's no API key to leak. How
identifications work, the checks every caption and description has to pass,
and commands to preview or redo anything: [photos.md](photos.md).

### Instagram (optional)

The same pipeline can post the archive to an Instagram account: three photos a
day by default and an optional story, each photo once, with a caption written
from the photo's own record in your voice. New sessions join the plan after
their caption run, and a Logic App timer in Azure starts the posting workflow
on time, since GitHub's own schedules are best effort. Setup takes about 30
minutes, mostly on Meta's developer site, and nothing about the account goes
in the repository. Every rule, the setup and troubleshooting:
[social.md](social.md). Preview what's coming with `npm run social -- preview`.

## How the local site differs from the live site

| Behavior                  | Local dev                                                    | Production                                      |
| ------------------------- | ------------------------------------------------------------ | ----------------------------------------------- |
| Image source              | Synthetic JPEGs generated by `scripts/generate-fixtures.mjs` | Real photos in Azure Blob                       |
| Lightbox full-res URL     | The local file path                                          | Direct anonymous Blob URL                       |
| First-party analytics API | Disabled, because Astro dev does not host SWA Functions      | Active; writes cookieless rows to Table Storage |
| Security headers          | Not enforced by the dev server                               | Applied by SWA from `staticwebapp.config.json`  |
| HTTPS                     | No (`http://localhost:4321`)                                 | Yes, forced                                     |

`npm run preview` serves the production files but does **not** interpret
`staticwebapp.config.json`; validate deployed SWA headers with the commands in
[security.md](security.md#how-to-validate-after-deploy).

## What's gitignored that you'll see locally

- `node_modules/`, npm install output
- `dist/`, build output
- `.astro/`, Astro's type cache
- `.cache/`, local caches: `prebuild/` (downloaded blobs keyed by ETag), `astro/` (image variants), `photos/` and `social/` (pipeline previews and local state)
- `src/content/sessions/*`, populated by `npm run fixtures` or `npm run prebuild:*`
- `staging/*`, photos waiting to be uploaded (only `staging/README.md` is tracked)
- `public/birding/wasm/`, the MediaPipe runtime copied from `node_modules` by `npm run dev`/`build`
- `mocks/`, `scripts-local/`, throwaway design mocks and their prep scripts. They sync between Truman's PCs through a separate private repo ([session-handoff.md](session-handoff.md#7-mocks-and-scripts-local))
- `contact.json`, domain registration contact info (only relevant on the deploy machine)
- `.env*`, read by `scripts/upload-session.sh` for local Azure tenant/subscription/account overrides

## Editing `site.config.ts`

This file IS committed and IS the place to put display values that affect the rendered site, your name, copyright string, site title, domain. Don't put runtime secrets here; those go in GitHub Actions secrets.

If you change `site.config.ts`, the dev server picks it up on the next request. For production, commit + push triggers a rebuild + redeploy.

## Working on Bicep locally

```bash
az bicep build --file infra/subscription.bicep --stdout > /tmp/sub.json
```

Lint runs automatically. To preview what a real deploy would do without applying:

```bash
az login
az deployment sub what-if \
  --location westus3 \
  --template-file infra/subscription.bicep \
  --parameters @infra/main.parameters.json \
  --parameters githubOwner=<owner> githubRepo=<repo>
```

## Useful VS Code extensions

- **Astro** (`astro-build.astro-vscode`), syntax + IntelliSense for `.astro`
- **Tailwind CSS IntelliSense** (`bradlc.vscode-tailwindcss`)
- **Bicep** (`ms-azuretools.vscode-bicep`)
- **GitHub Actions** (`github.vscode-github-actions`)

A future iteration may add a `.vscode/extensions.json` recommending these automatically.

## Debugging tips

- **"Cannot find module 'astro:content'"** → run `npm run dev` once (or `npx astro sync`) to regenerate Astro's type cache.
- **Image not found errors during build** → the JSON references a file that isn't in `src/content/sessions/<slug>/images/`. Either fix the JSON's `images` array or re-run the fixtures/prebuild.
- **CSP violations in browser console (production only)** → run `npm run check:csp`, then check the relevant directive in `staticwebapp.config.json`. Don't bypass with `'unsafe-inline'` for scripts.
- **Hot reload not picking up changes** → kill the dev server and restart; Astro's content collection HMR is a little flaky on schema edits.

## Responsive product check

The representative local fixtures validate component behavior, but production
contains many more sessions and photographs. Before a product-facing release:

1. Check the homepage, both local sessions, Hobbies landing/detail pages,
   Admin's signed-out state, and a missing route at desktop, tablet, and mobile.
2. Confirm the homepage has one H1 and no horizontal overflow.
3. Confirm only the first card/gallery image has `loading="eager"` and
   `fetchpriority="high"`; later images remain lazy.
4. Test session/contact drawers and the Admin edit dialog with Tab, Shift+Tab,
   Escape, and focus restoration.
5. Use production only for representative content/network measurements; local
   fixtures intentionally contain just two small synthetic sessions.

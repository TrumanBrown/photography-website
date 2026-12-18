# Architecture: what each piece is and why

> Audience: someone who has built a website before but hasn't necessarily used Azure, Astro, or a CDN. Read this once, then skip to the specific area docs.

## The 30-second version

Photos live in **cloud storage** (Azure Blob). The website is **pre-built into a folder of HTML/CSS/JS** by a tool called **Astro**, then served from a **CDN** (Azure Static Web Apps). When you upload new photos, a **scheduled job on GitHub** notices and rebuilds the site. There is no always-on app server or CMS database; the Functions in `api/` and small Table Storage records handle the dynamic features. Cost is about $7/month ([README](../README.md#what-it-costs)).

You drop a folder of photos. The site updates itself.

```
┌────────────────┐                       ┌────────────────┐
│ GitHub repo    │ ──── git push ───────▶│ GitHub Actions │
│ (your code)    │                       │ (build robot)  │
└────────────────┘                       └────────────────┘
                                                 │
                                  reads photos   │   uploads built site
                                                 ▼
                  ┌────────────────────┐    ┌──────────────────────┐
                  │ Azure Blob Storage │    │ Azure Static Web Apps│
                  │ (your photo album) │    │ (CDN that serves it) │
                  └────────────────────┘    └──────────────────────┘
                            ▲                          │
                            │                          │ HTTPS
                            └──────────────┐           │
                              click photo  │           ▼
                              → full-res   │   ┌────────────────┐
                                           └───│ Your visitor's │
                                               │ browser        │
                                               └────────────────┘
```

---

## The complete picture

The 30-second view leaves out the parts that make the site more than static pages: the admin panel, the contact form, analytics, and the interactive hobbies. Here is the whole system and how the pieces talk to each other.

```mermaid
flowchart TB
    classDef author fill:#fde68a,stroke:#b45309,color:#3b2a06;
    classDef github fill:#e9d5ff,stroke:#7c3aed,color:#2e1065;
    classDef build fill:#bfdbfe,stroke:#1d4ed8,color:#0b2559;
    classDef azure fill:#99f6e4,stroke:#0f766e,color:#063b35;
    classDef store fill:#fed7aa,stroke:#c2410c,color:#3d1d05;
    classDef runtime fill:#bbf7d0,stroke:#15803d,color:#052e16;
    classDef third fill:#e5e7eb,stroke:#6b7280,color:#1f2937;

    subgraph AUTHOR["Author (you)"]
        direction TB
        CAM["Camera / phone photos"]
        STAGE["staging/&lt;name&gt;/ (local)"]
        CODE["Source edits<br/>(Astro, Bicep, api/)"]
    end

    subgraph GH["GitHub"]
        REPO["Repository (main)"]
        SECRETS["Actions secrets<br/>OIDC IDs + SWA token"]
    end

    subgraph CI["GitHub Actions: Build and Deploy"]
        direction TB
        PRE["prebuild.mjs<br/>2400 px build copies, RAW to JPEG,<br/>strip any GPS"]
        BUILD["astro build<br/>HTML/CSS/JS + image variants"]
        SYNCV["sync-variants.mjs<br/>move variants to Blob"]
        DEPLOY["SWA deploy<br/>dist/ + api/"]
        PRE --> BUILD --> SYNCV --> DEPLOY
    end

    subgraph AZ["Azure (resource group: rg-photography-prod)"]
        direction TB
        subgraph SA["Storage account"]
            direction TB
            INC[("incoming/ (private)")]
            ORIG[("originals/")]
            DERIV[("derivatives/")]
            VAR[("variants/")]
            META[("metadata/")]
            HMEDIA[("hobby-media/")]
            TMSG[("contactmessages")]
            TPV[("pageviews")]
            TRL[("contactratelimit")]
        end
        subgraph SWA["Static Web App + global CDN"]
            direction TB
            STATIC["Static site"]
            FCON["/api/contact"]
            FTRK["/api/track"]
            FMGR["/api/sessionmgr"]
            FOG["/api/og"]
            AUTHN["Built-in auth<br/>(GitHub OAuth + API allowlist)"]
        end
        IDENT["Build identity<br/>OIDC, blob access only"]
        MON["Log Analytics<br/>(optional storage diagnostics)"]
        DNS["App Service Domain + Azure DNS<br/>trumanbrown.com"]
    end

    subgraph VIS["Visitors"]
        BROWSER["Public visitor browser"]
        ADMIN["You, signed in at /admin"]
        APPS["Chat and social apps<br/>(link previews)"]
    end

    INAT["iNaturalist API + photo CDNs"]

    %% build-time (write path)
    CAM --> STAGE
    STAGE -- "upload scripts" --> INC
    STAGE -- "hobby display copies" --> HMEDIA
    PRE -- "publish, GPS removed" --> ORIG
    PRE -. "reads new uploads" .-> INC
    CODE -- "git push" --> REPO
    REPO -- "push / hourly cron / dispatch" --> PRE
    SECRETS -. "OIDC + deploy token" .-> CI
    PRE -- "DefaultAzureCredential (OIDC)" --> ORIG
    PRE -- "write JPEGs" --> DERIV
    PRE -- "manifest.json, build copies" --> META
    SYNCV -- "upload variants" --> VAR
    BUILD -- "birding life list, spark photo" --> INAT
    DEPLOY -- "publish" --> STATIC
    DEPLOY -- "deploy functions" --> FCON
    IDENT -. "trusts GitHub OIDC" .-> CI
    IDENT -. "Blob Data Contributor" .-> SA

    %% run-time (read path)
    BROWSER -- "HTTPS pages" --> STATIC
    BROWSER -- "lightbox full-res" --> ORIG
    BROWSER -- "responsive images" --> VAR
    BROWSER -- "hobby photos" --> HMEDIA
    BROWSER -- "POST pageview" --> FTRK
    BROWSER -- "POST message" --> FCON
    APPS -- "fetch og:image" --> FOG
    BROWSER -- "hobby grid" --> INAT
    FTRK -- "no IP, daily hash" --> TPV
    FOG -- "count the share" --> TPV
    FCON -- "store message" --> TMSG
    FCON -- "rate limit (hashed IP)" --> TRL
    ADMIN -- "GitHub sign-in" --> AUTHN
    ADMIN -- "edit / rebuild" --> FMGR
    FMGR -- "read/write _session.json" --> ORIG
    FMGR -- "admin-index.json" --> META
    FMGR -- "read messages" --> TMSG
    FMGR -- "read analytics" --> TPV
    FMGR -. "Rebuild: repository_dispatch" .-> REPO
    SA -. "optional diagnostics" .-> MON
    DNS -. "DNS + TLS" .-> STATIC

    class CAM,STAGE,CODE author;
    class REPO,SECRETS github;
    class PRE,BUILD,SYNCV,DEPLOY build;
    class STATIC,FCON,FTRK,FMGR,FOG,AUTHN,IDENT,MON,DNS azure;
    class INC,ORIG,DERIV,VAR,META,HMEDIA,TMSG,TPV,TRL store;
    class BROWSER,ADMIN,APPS runtime;
    class INAT third;
```

**How to read it.** Color marks each box's role: amber is something you do, purple is GitHub, blue is the build pipeline, teal is Azure compute and identity, orange is Azure storage, green is a visitor, and gray is a third party. Solid arrows carry data; dotted arrows carry control, auth, or telemetry.

Two phases matter, and the split is the key to the whole design:

- **Build time (write path).** Photos and code go in, and the GitHub Actions pipeline turns them into a static site, pushing the heavy images to Blob Storage. None of this runs while a visitor is on the site.
- **Run time (read path).** A visitor's browser loads static HTML from the CDN and talks to the Functions in `api/` for the only dynamic bits: recording a pageview, sending a contact message and counting link previews, and (for you, signed in) editing sessions at `/admin`.

### What happens on a build

A push to `main`, the hourly cron, a manual run (including `upload-session.sh --build`, the admin panel's Rebuild button, and the photo pipeline after it writes captions), or a `blob-changed` dispatch all kick off the same pipeline.

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Author
    participant GH as GitHub
    participant GA as Actions runner
    participant AZ as Azure Blob
    participant SWA as Static Web App
    Note over GH,GA: Triggers: push to main, hourly cron,<br/>manual dispatch, or blob-changed
    GH->>GA: Start "Build and Deploy"
    GA->>GA: npm ci (site and api/), then unit tests
    GA->>AZ: OIDC login (build identity)
    GA->>AZ: prebuild.mjs publishes incoming/ to originals/ (GPS removed),<br/>reads build copies (originals only for new photos), writes derivatives/
    GA->>GA: az logout, then astro build (HTML + responsive variants,<br/>the birding life list read from iNaturalist)
    GA->>AZ: OIDC login again, sync-variants.mjs uploads variants/
    GA->>SWA: deploy dist/ + api/ functions
    SWA-->>Dev: Live at trumanbrown.com (a median 7.6 minutes on a push)
```

### The photo and Instagram pipelines

The build never calls a model or posts anything. Two more workflows do, on their
own schedule, and only once they're switched on ([photos.md](photos.md),
[social.md](social.md)).

```mermaid
flowchart LR
    classDef github fill:#e9d5ff,stroke:#7c3aed,color:#2e1065;
    classDef azure fill:#99f6e4,stroke:#0f766e,color:#063b35;
    classDef store fill:#fed7aa,stroke:#c2410c,color:#3d1d05;
    classDef third fill:#e5e7eb,stroke:#6b7280,color:#1f2937;

    TIMER["Logic App timer<br/>half-hourly 7 am to 10:32 pm,<br/>and 3:02 am Pacific"]
    BUILD["Build and Deploy"]
    subgraph PIPE["GitHub Actions"]
        PHOTOS["Photo captions<br/>photos.yml"]
        SOCIAL["Social post<br/>social-post.yml"]
    end
    OAI["Azure OpenAI<br/>vision model, keyless"]
    subgraph STORE["Storage account"]
        ORIG[("originals/<br/>_session.json")]
        META[("metadata/, private<br/>photos/, social/")]
    end
    INAT["iNaturalist API<br/>your identifications"]
    WIKI["Wikipedia API<br/>one fact per species or place"]
    IG["Instagram API"]

    BUILD -- "new photos found" --> PHOTOS
    TIMER -- "3:02 am" --> PHOTOS
    TIMER -- "every half hour" --> SOCIAL
    PHOTOS -- "look at each photo once" --> OAI
    PHOTOS -- "match observations" --> INAT
    PHOTOS -- "facts for posts" --> WIKI
    PHOTOS -- "records, plan, written posts" --> META
    PHOTOS -- "captions, descriptions" --> ORIG
    PHOTOS -- "redeploy" --> BUILD
    SOCIAL -- "next post, history" --> META
    SOCIAL -- "image link that expires in 2 h" --> IG

    class PHOTOS,SOCIAL,BUILD github;
    class TIMER,OAI azure;
    class ORIG,META store;
    class INAT,WIKI,IG third;
```

Both sign in as the build identity, so they can reach blobs and the model and
nothing else. The model runs in your own tenant, everything it writes lands in
the private `metadata` container or in `_session.json`, and the workflow logs
show counts only. GitHub's own scheduler skipped most runs on this repository,
which is why a Logic App starts the posting workflow on time.

### Components at a glance

| Component | Where it lives | Deep dive |
| --- | --- | --- |
| Product experience principles + roadmap | Public pages/components and Admin metadata workflow | [product-experience.md](product-experience.md) |
| Photo portfolio (static pages) | `src/pages/`, `src/components/`, built by Astro into `dist/` | this doc |
| Build pipeline | `.github/workflows/build-and-deploy.yml`, `scripts/prebuild.mjs`, `scripts/sync-variants.mjs` | [cicd.md](cicd.md), [image-pipeline.md](image-pipeline.md) |
| Blob containers (`originals`, `derivatives`, `variants`, `metadata`, `hobby-media`) | Azure Storage, defined in `infra/modules/storage.bicep` | [image-pipeline.md](image-pipeline.md) |
| Front door and About me | `src/pages/index.astro` (the title screen, and About me under it at `/#about`), `src/components/TitleScreen.astro`, `src/lib/title/`, `src/components/about/AboutSheet.astro`, `src/lib/about.ts`, the 3D camera in `src/lib/camera3d.ts`, the live flight radar in `src/lib/radar.ts` and `src/lib/led-radar.ts`. The animal pages are `src/pages/animals/[slug].astro` with `src/lib/animals.ts`. The archive is `src/pages/photographs/index.astro` | [product-experience.md](product-experience.md#about-me-over-the-title-screens-photo-december-2026) |
| Contact form | `src/components/ContactForm.astro` (a sent message folds into an envelope and leaves the drawer: `src/lib/post-letter.ts`, `src/lib/postmark.ts`) + `api/contact/` (writes `contactmessages`, throttled via `contactratelimit`, emails a copy through Communication Services, `infra/modules/email.bicep`) | [security.md](security.md), [azure.md](azure.md#contact-form-email) |
| Analytics | `src/lib/analytics.ts` + `api/track/` (writes `pageviews`) | [analytics.md](analytics.md) |
| Admin panel | `src/pages/admin/`, `src/lib/admin.ts` + `api/sessionmgr/` | [admin.md](admin.md) |
| Interactive hobbies | `src/components/hobbies/`, `src/lib/hobbies/` | [hobbies.md](hobbies.md) |
| Admin auth | SWA built-in auth (GitHub OAuth), `staticwebapp.config.json` | [security.md](security.md) |
| GitHub-to-Azure trust | OIDC federation on two managed identities: the build identity (`infra/modules/identity.bicep`) and the Infra-only bootstrap identity (`scripts/setup-federated-credential.sh`) | [cicd.md](cicd.md#two-identities-least-privilege-by-job) |
| Photo captions + session descriptions | `.github/workflows/photos.yml`, `scripts/photos/`, optional Azure OpenAI (`infra/modules/ai.bicep`) | [photos.md](photos.md) |
| Instagram posting | `.github/workflows/social-post.yml`, `scripts/social/`, optional timer (`infra/modules/scheduler.bicep`) | [social.md](social.md) |
| Photo location privacy | `scripts/location.mjs`, used by the upload scripts and prebuild | [security.md](security.md#photo-locations) |
| Globe, places pages, image sitemap | `src/lib/globe.ts`, `src/lib/flight.ts`, `src/lib/open.ts`, `src/lib/scenes/`, `src/lib/landing.ts`, `src/lib/geo.ts`, `src/pages/places/`, `src/pages/image-sitemap.xml.ts` | [product-experience.md](product-experience.md#motion-that-answers-what-you-do) |
| Hobby card stipple plates | `src/components/PlateArt.astro`, drawn by the `.github/skills/stipple-plates/` agent skill | [hobbies.md](hobbies.md) |
| Optional storage diagnostics | Log Analytics, `infra/modules/monitoring.bicep` | [azure.md](azure.md) |
| Domain + DNS | App Service Domain + Azure DNS, `infra/modules/domain.bicep` | [azure.md](azure.md) |

---

## How this differs from a "normal" web server

Three eras of web architecture exist. Knowing where Astro sits explains a lot of the choices in this repo.

### Era 1: Traditional server-rendered (the WordPress / Rails / Django era)

A program (PHP, Ruby, Python) runs on a server. Every time someone visits a page:
1. The server wakes up the program.
2. The program connects to a database.
3. It runs ~10–50 queries to gather data.
4. It builds an HTML string from a template.
5. It sends the HTML back.
6. This repeats for *every visitor on every page load*.

**Pros:** content updates appear instantly (just change the database).
**Cons:** slow per request, lots of moving parts, big attack surface (PHP, MySQL, plugins, the OS, every dependency is a potential security hole), needs a server you keep alive 24/7.

### Era 2: Client-rendered Single-Page App (the early-React era)

The server sends a near-empty HTML shell plus a big JavaScript bundle. The browser:
1. Downloads the bundle (~300 KB+).
2. Parses and runs it.
3. Makes API calls to fetch the actual data.
4. Renders the page in JavaScript.

**Pros:** very dynamic feel after first load.
**Cons:** blank page until JS finishes; bad on mobile/slow connections; SEO/sharing is awkward; you still need the API backend, which has all the era-1 problems.

### Era 3: Static / Jamstack (where Astro sits)

All HTML is pre-built **once, at deploy time**, into a folder of `.html`/`.css`/`.js` files. The server's only job is to serve those files. **No code runs per request.**

When someone visits `/sessions/china-2025`:
- The CDN edge server returns the file `china-2025.html` that already exists on disk.
- That file contains `<picture>` tags pointing at already-optimized image variants.
- The browser parses, downloads images, done.
- No JavaScript is required to display the page.

**Pros:** absurdly fast, nearly free hosting, a small runtime surface (most requests are just files), and trivial scaling for the public pages.
**Cons:** content is as fresh as the last build, no per-visitor personalization.

For a mostly public photo portfolio with one owner-only admin tool, era 3 is a strong fit.

---

## What each piece in this project does

### Astro 7: the website framework

**What it is:** a tool that reads your source code (templates, components, content files) and outputs a folder of static HTML/CSS/JS. That folder is the website. Astro doesn't run when visitors arrive. It ran once, during the build.

**Why Astro specifically:**
- Ships **near-zero JavaScript** by default. Most modern frameworks (Next.js, etc.) send the entire React engine to the browser even when the page is static. Astro sends only what each page actually needs.
- Built-in **image optimization pipeline**: when you reference a photo, Astro generates WebP + JPEG variants at multiple widths and the browser picks the smallest one that fits its screen. You write zero code for this. (AVIF could be enabled too but isn't, to keep build times and stored variants down.)
- **Content collections**: describe your data shape once (sessions with title/date/location), get a type-checked API to read it. Perfect fit for "scan a folder and turn it into pages."

The JSON collections use glob loaders in `src/content.config.ts`, with filenames
kept as entry IDs so existing session and hobby URLs do not change. Tailwind v3
runs directly through PostCSS rather than the retired Astro Tailwind integration.
HTML-aware whitespace compression stays enabled to preserve the existing text.

**Alternatives considered:**
- *Hugo*: fast but image pipeline is weaker.
- *Eleventy*: simpler but more DIY.
- *Next.js*: overkill; its best features (SSR, API routes) are useless when you're static.

Full image-pipeline mechanics: [image-pipeline.md](image-pipeline.md).

### Tailwind CSS v3: styling

**What it is:** instead of writing `.card { padding: 16px }`, you compose utility classes inline: `<div class="p-4">`. At build time Tailwind scans your files, keeps only the utilities you actually used, and produces a tiny CSS file.

**Why:**
- Dark mode is one class: `dark:bg-black`. Toggle a `dark` class on `<html>`, every `dark:` rule flips.
- Final CSS is usually under 10 KB after compression.
- No imposed visual style, good for a photo site where chrome should disappear.

### PhotoSwipe v5: the lightbox

**What it is:** ~20 KB JavaScript library giving you the "click photo → fullscreen with swipe / pinch / zoom / keyboard navigation" experience.

**Why this one:** no framework dependency, accessible, touch-friendly. Loaded only on gallery pages, the home page doesn't pay for it.

**How it is wired:** each slide moves through three tiers: the already-cached grid thumbnail, a size-capped WebP bridge, then the full-size original (image data exactly as uploaded), which is fetched only for the photograph actually on screen. That keeps full resolution without making the first paint wait on a 20 MB file. Details, measurements and tradeoffs: [image-pipeline.md](image-pipeline.md#viewing-full-resolution-without-the-wait).

**Opening and sharing:** the lightbox zooms out of the thumbnail you clicked and back into it on close (an instant fade under `prefers-reduced-motion`). The photo on screen is kept in the address as `#photo-N` with `history.replaceState`, so paging through photos adds no history entries, and a page loaded with that hash opens straight to the photo. A toolbar button copies the link, or opens the device share sheet on touch screens. All of it lives in [Lightbox.astro](../src/components/Lightbox.astro).

### three.js: the camera on About me

**What it is:** the common WebGL library (MIT), used for one thing: my a6700 and its three lenses turning in 3D on About me, drawn in big pixels ([src/lib/camera3d.ts](../src/lib/camera3d.ts)).

**Why this one:** the camera is a few hundred meshes with an outline pass and a lens swap, which is a lot of raw WebGL to hand-write and keep working. three.js does the renderer, the geometry and the shader plumbing, and the page imports only the parts it uses.

**How it is wired:** About me imports it with a dynamic `import()` once the camera's panel is on screen and the browser is idle, so the title screen and every other page never download it. The download itself starts earlier, as a `modulepreload` when About me opens or its key on the title screen is pointed at, so it has arrived by the time About me is still. The build writes that script's hashed address into the panel's `data-chunk` (`addChunkRefs` in [scripts/modulepreload.mjs](../scripts/modulepreload.mjs)). Until it runs, the panel shows its first frame as a still, inlined in the page ([scripts/camera-poster.mjs](../scripts/camera-poster.mjs) makes it from the built site; run it again after changing the model, palette or framing). A tap works out which part is under the finger with three.js's `Raycaster`, and the parts' moves are plain functions of time in [src/lib/camera-moves.ts](../src/lib/camera-moves.ts). The first frame waits at most 300 ms for the shaders to compile in the background, because Safari can leave them unfinished until something is drawn, which left the camera frozen on an iPhone. The shutter is a recording of a Sony A7 III's mechanical shutter by olehenriksen on Freesound ([freesound.org/s/771255](https://freesound.org/s/771255/), CC0, so no credit is required), one shot trimmed to 0.33 s in `src/assets/about/shutter.wav` (32 KB, mono, so every browser decodes it, served as `audio/wav` by `staticwebapp.config.json`). [src/lib/camera-sound.ts](../src/lib/camera-sound.ts) fetches and decodes it with Web Audio once the camera is up and the page is idle, and plays it on each press. If the camera still hasn't drawn 8 s after it's on screen, the page reports how far it got as a script error, which shows in the admin panel's errors ([analytics.md](analytics.md)). The model is built in code from Sony's published sizes (there was no free a6700 model to download without an account). The shading is four colours from the tarn photo with a 4 x 4 ordered dither where they meet, so a surface turning towards the light changes a few pixels at a time instead of flipping colour all at once.

### Azure Blob Storage: the photo album

**What it is:** Azure's cloud file storage. Think of it as a hard drive in the cloud you access by URL. You upload files, you get back a URL per file.

Terminology:
- **Storage account** = your top-level Azure storage resource (one per project usually).
- **Container** = a top-level "folder" inside a storage account. We use six: `originals/`, `derivatives/`, `variants/`, `hobby-media/`, and the private `metadata/` and `incoming/`.
- **Blob** = a single file inside a container. Each blob has a public URL like `https://stphotographyprod.blob.core.windows.net/originals/china-2025/IMG_4421.jpg`.

**Why split images out of the website's build folder?**
1. Static Web Apps' free tier caps each deploy at 250 MB. Generated variants are moved to Blob so the site stays below it.
2. Git is terrible at binary files. After a few sessions, cloning the repo would be miserable.
3. The whole "drop a folder, site updates itself" promise depends on photos being uploadable without a code change.

Full container layout and access rules: [image-pipeline.md](image-pipeline.md), [security.md](security.md).

### Azure Static Web Apps (SWA): hosting

**What it is:** Azure's managed hosting service for static websites. Free tier gives you:
- 100 GB/month bandwidth.
- A global CDN, copies of your files cached on edge servers around the world, so a visitor in Tokyo doesn't have to fetch from `westus3`.
- Auto-provisioned, auto-renewing HTTPS certificates.
- Free custom domains.
- Free preview environments, every pull request gets its own URL automatically.

**There is no always-on server.** There's nothing to SSH into or keep alive.
SWA serves files from its CDN and invokes the managed Functions on demand.

Full Azure detail: [azure.md](azure.md).

### Azure App Service Domain + Azure DNS: your domain

**App Service Domain:** Azure's built-in domain registrar. It actually buys the `.com` from a partner (currently GoDaddy under the hood) and auto-creates the DNS infrastructure for you.

**Azure DNS:** holds your domain's records (A, CNAME, TXT) and answers DNS queries from visitors' browsers when they ask "what's the IP for `yoursite.com`?"

Why use Azure's registrar? One vendor, one bill, one set of credentials, one Bicep template. Slightly more expensive than the cheapest registrar but saves a layer of integration.

### GitHub Actions: the automation

**What it is:** GitHub's built-in CI/CD service. You write YAML files in `.github/workflows/` describing jobs (steps to run). GitHub runs them on free Linux VMs ("runners"). Triggers include: pushes to a branch, scheduled cron times, manual "Run workflow" button, external webhooks.

**Why we use it (and how) in this project:**
- The **infra workflow** deploys Bicep, only run manually, only when you change infrastructure.
- The **build-and-deploy workflow** rebuilds the site, triggered by pushes (code changes), uploads and the admin panel's Rebuild button, or an hourly cron (picks up new photos in Blob without you doing anything).
- The **lint workflow** runs tests, ESLint and type checks on pushes to `main` and on PRs, to catch broken templates before merge.
- The **photos workflow** writes captions and session descriptions with a vision model, and plans Instagram posts.
- The **social-post workflow** publishes the planned Instagram posts at set times.

Full workflow detail with annotated YAML: [cicd.md](cicd.md).

### Bicep: Infrastructure as Code

**What it is:** Microsoft's domain-specific language for describing Azure resources. Instead of clicking around in the Azure portal, you write `.bicep` files declaring what should exist. You run a command (`az deployment ...`), Azure makes reality match the files. Re-running is safe, Azure only changes what's drifted.

**Why this matters:** if you ever want to throw everything away and rebuild fresh (different subscription, different region, new account), it's one command. Without IaC, you'd be re-clicking through dozens of portal pages and inevitably forget something.

**Why Bicep specifically over Terraform / ARM / Docker:**
- *ARM* is raw JSON, painfully verbose. Bicep compiles to ARM, 1/3 the lines.
- *Terraform* is multi-cloud but needs a "state file" stored somewhere. Worth the overhead for AWS+Azure+GCP, not for a one-cloud personal project.
- *Docker + Container Apps* is overkill for static files, you'd pay for an always-on container to serve HTML.

Full Bicep tour: [iac-bicep.md](iac-bicep.md).

---

## Decisions and tradeoffs in one table

| Decision | Why | What was rejected |
|---|---|---|
| Astro (vs. Next.js, Hugo, Eleventy) | Best built-in image pipeline + near-zero JS shipped | Next.js (overkill); Hugo (weaker images); Eleventy (more DIY) |
| Static Web Apps Free (vs. Front Door, App Service, Container Apps) | Free, includes CDN + TLS + previews | Front Door (~$35/mo base); App Service (overkill); Container Apps (not needed) |
| Blob Storage (vs. images in git) | Stays under SWA Free's 250 MB app cap; no git bloat; uploads don't need a code change | Git LFS (works but defeats the "drop a folder" workflow) |
| Bicep (vs. Terraform, ARM, Pulumi) | One cloud, no state file, native Azure tooling | Terraform (state-file overhead); ARM (too verbose); Pulumi (extra runtime) |
| OIDC federation (vs. service principal secrets) | No long-lived secrets in GitHub; rotation is automatic | Service principal with `client_secret` (works but leaks if exposed) |
| Two CI identities (vs. one) | The workflows that run third-party npm code can only reach blobs; the subscription-level identity only runs the manual Infra deploy | One identity for everything (simpler, but every build would hold subscription Owner-level rights) |
| Private upload inbox, GPS removed in CI (vs. stripping on your machine, or keeping originals private) | Nothing is public until it's clean, nothing to install locally, and the lightbox still ends on the exact image you uploaded (exiftool rewrites only metadata) | Stripping in the upload script (needs exiftool and Node on every machine you upload from); private originals with re-encoded public copies (no longer the original image) |
| Hourly cron rebuild (vs. Event Grid → webhook) | Simple, free, "good enough" for personal portfolio; uploads trigger a build directly anyway | Event Grid + Azure Function (works but adds parts; trigger already wired for future) |
| Logic App timer for Instagram (vs. GitHub cron alone) | GitHub skipped most scheduled runs here; posts need set times; costs cents | GitHub cron only (kept as a backup) |
| No WAF / Front Door | Bounded Functions use throttling and allowlisted auth; a ~$35/mo edge tier is disproportionate at personal traffic | WAF would cost more than everything else combined |

---

## What's not here (and why)

- **No relational or CMS database.** Session metadata is JSON in Blob; small operational records (messages, rate limits, analytics) use Azure Table Storage.
- **No always-on application server.** SWA serves files from a CDN and invokes the Functions in `api/` only when requested.
- **No custom account system.** Visitors are public; the owner-only admin uses SWA GitHub OAuth plus a server-side username allowlist.
- **No third-party analytics SDK.** A small first-party beacon writes bounded, cookieless records to Table Storage.

See [docs/azure.md](azure.md#future-extensibility) for what to preserve so admin upload and iCloud sync can land later without rework.

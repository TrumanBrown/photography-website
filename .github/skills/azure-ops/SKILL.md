---
name: azure-ops
description: "The Azure side of the site: Bicep in infra/ and the manual Infra workflow, the two GitHub OIDC identities and their federated credentials, GitHub secrets and Static Web Apps app settings, the SWA Free app and its managed Functions in api/ (lazy SDK loading, auth through x-ms-client-principal), Blob containers and CORS, the Logic App timer, the custom domain, the monthly bill and the security posture. Use when: changing infra or running infra.yml; an API function returns 404, or HTML instead of JSON; adding an API function, a role or an app setting; OIDC login, role or token problems; investigating an Azure cost spike or the Bandwidth meter; deciding whether something is worth the money (Truman's monthly credit, performance first); domain or certificate trouble; or a security or secrets pass."
argument-hint: 'the change or question, e.g. "why is Bandwidth so high this month" or "add an API for print requests"'
---

# Azure operations

Everything runs in one resource group, `rg-photography-prod`, defined in Bicep and deployed by the manual Infra workflow (`infra.yml`). GitHub Actions signs in with OIDC, so no long-lived Azure secret exists anywhere. The reference docs are [docs/azure.md](../../../docs/azure.md), [docs/iac-bicep.md](../../../docs/iac-bicep.md), [docs/cicd.md](../../../docs/cicd.md) and [docs/security.md](../../../docs/security.md), and the long list of early Azure surprises is in [docs/session-handoff.md](../../../docs/session-handoff.md#hard-won-lessons-in-the-order-they-bit-us).

| Piece                                        | Defined in                                                              | Notes                                                                                                                                                                                                             |
| -------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage account                              | `infra/modules/storage.bicep`                                           | `originals`, `derivatives`, `variants`, `hobby-media` (read by URL, no listing), `metadata` and `incoming` (private), tables for contact messages, page views and rate limits, CORS for the site's own hosts only. `metadata/geo/` holds DB-IP's Lite databases for `/api/track`'s network lookup, refreshed monthly by the build (`scripts/sync-geo-db.mjs`) |
| Static Web App `swa-photography-prod` (Free) | `infra/modules/swa.bicep`                                               | the site plus managed Functions in `api/`. 250 MB and 15,000 files per deploy, three preview environments                                                                                                         |
| Identities                                   | `infra/modules/identity.bicep`, `scripts/setup-federated-credential.sh` | a bootstrap identity for the Infra workflow only, and a limited build identity for everything else ([why](../../../docs/cicd.md#two-identities-least-privilege-by-job))                                           |
| Azure OpenAI                                 | `infra/modules/ai.bicep`                                                | keyless, used only by the Photo captions workflow                                                                                                                                                                 |
| Logic App timer                              | `infra/modules/scheduler.bicep`                                         | starts Photo captions and Social post, because GitHub's scheduler skips runs                                                                                                                                      |
| Warm-up ping                                 | `infra/modules/warmup.bicep`                                            | a second Logic App with no secrets: `GET /api/track?warm=1` every minute, so the Functions process never idles out and the resume PDF never waits on a cold start |
| Contact email                                | `infra/modules/email.bicep`, `api/contact/notify.js`                    | Communication Services with an Azure-managed sender; emails Truman each contact message, ten an hour at most. Recipient is `CONTACT_NOTIFY_TO`, from the `CONTACT_NOTIFY_EMAIL` secret                            |
| Domain and DNS                               | `infra/modules/domain.bicep`, `scripts/bind-domain.sh`                  | custom-domain bindings are done by the script after Infra, never in Bicep                                                                                                                                         |
| API                                          | `api/contact/`, `api/track/`, `api/og/`, `api/resume/`, `api/sessionmgr/`, `api/shared/` | CommonJS, `function.json` per function, tests as `*.test.cjs`. `/Truman-Brown-Resume.pdf` is rewritten to `api/resume` (docs/analytics.md) |
| Headers and CSP                              | `staticwebapp.config.json`                                              | copied into `dist/` by the workflow; see ship-and-ci for inline-script hashes                                                                                                                                     |

Secrets and settings are listed in the [secrets cheat sheet](../../../docs/cicd.md#secrets-cheat-sheet) and docs/session-handoff.md. Runtime settings for the Functions (`AZURE_STORAGE_CONNECTION_STRING`, `ADMIN_GITHUB_USERS`, `ANALYTICS_SALT`, `GITHUB_TOKEN` for Rebuild and the timer, and `CONTACT_EMAIL_CONNECTION_STRING`, `CONTACT_EMAIL_FROM` and `CONTACT_NOTIFY_TO` for the contact email) live only as SWA app settings.

## Truman's rules

- **Performance and quality first; he has a monthly Azure credit.** "I want performance over cost efficiency always" (2026-06-27); "dont limit or bottleneck these possible features or tools based on that. I get $150 a month in azure credits and I use basically 0" (2026-09-27). Upgrading the SWA tier is on the table if it helps.
- **But cut waste nobody sees.** The build's own downloads were most of the bill, and he approved the fix because it made "no visible difference to customers" (2026-10-15). Explain any cost change very simply, in the README too.
- **No paid call a visitor can trigger.** He turned down a cloud model for the birding selfie because "a couple users could spam that and immedaitely eat my credits" (2026-06-28).
- **Pay through Azure only.** The credit covers Azure, so anything the site pays for goes on the Azure bill. When a contact inbox needed Microsoft 365 he said "I don't want to purchase anything outside of it. confine it to that if possible in anyway" (2026-06-03), and the messages went to Table Storage.
- **Nothing secret in the public repo**: no tokens, subscription, tenant or identity ids, personal email, or the Instagram account. He asked for scrubs twice (2026-10-10, 2026-10-12). Docs use placeholders for ids.
- **New secrets are yours to make, and to explain.** Create a GitHub secret or app setting a change needs without asking, then tell him its name, where it lives and what it can reach ("eplain al the secrets you've created", 2026-06-03). Add it to the secrets cheat sheet and never print the value.
- **Ask before account-level changes**: deleting resources, moving workflows to a different identity, rotating storage keys, rewriting git history.

## Change infra

1. Edit `infra/`, then `az bicep build --file infra/subscription.bicep --stdout > /dev/null`.
2. `az deployment sub what-if --location westus3 --template-file infra/subscription.bicep --parameters @infra/main.parameters.json`.
3. A new role assignment in Bicep needs its role id in `ASSIGNABLE_ROLES` in `scripts/setup-federated-credential.sh`, and that script run again first, or the bootstrap identity can't assign it.
4. Commit and push, then `gh workflow run infra.yml -f environment=prod` and watch it. The run rewrites `AZURE_STORAGE_CONNECTION_STRING` and `ANALYTICS_SALT` and keeps the other settings. If it can't write GitHub secrets, run `./scripts/bootstrap-swa-token.sh` afterwards.
5. Incremental deploys never delete. Remove retired resources and role assignments by hand, after asking.

## Add an API function

1. `api/<name>/function.json` (HTTP trigger, `authLevel: anonymous`, a flat route) and `index.js` exporting `async function (context, req)`.
2. Load Azure SDKs lazily inside a getter, as `getService()` does in `api/sessionmgr/index.js`. A top-level `require('@azure/storage-blob')` crashed the function at load, and SWA answered 404 with no logs.
3. Put the logic in its own module with a `*.test.cjs` next to it; shared helpers go in `api/shared/`. A test can't load an Azure SDK: the Lint job runs `npm test` without `api/`'s packages, so fake it the way `api/track/index.test.cjs` does.
4. A new dependency: `cd api && npm install <pkg>` and commit `api/package.json` with `api/package-lock.json`.
5. Settings go in SWA app settings and the docs, never in code. Admin-only routes reuse `auth.js` and check the `x-ms-client-principal` header; never put `allowedRoles` on `/api` routes, because SWA's 401 override is global and turns API errors into a login page.
6. Treat every header and body field as something the visitor wrote. The visitor's address comes from `clientIp()` in `api/shared/client-ip.js`, never from the first `X-Forwarded-For` entry or `X-Azure-ClientIP`, which a browser can set. An email or anything else sent to Truman from a visitor's request holds counts and fixed words only (lesson 13). A POST or PUT that records, sends or changes something checks `fromOtherSite(req)` from `api/shared/cross-site.js` first (lesson 15), and the function sets its own security and cache headers, since `globalHeaders` never reach it.
7. After the deploy, `curl -i https://trumanbrown.com/api/<name>`. A function that crashed on its first deploy can stay 404 for good: rename its folder to make SWA register it again.

## Investigate the bill

1. Find the meter in Cost Management. "Bandwidth" is data leaving the storage account: internet egress, and transfer to GitHub's runners, which are Azure VMs in other regions.
2. Split storage egress by who asked: `az monitor metrics list --resource "<storage account id>/blobServices/default" --metric Egress --interval P1D --aggregation Total --filter "Authentication eq '*'" --start-time <iso> --end-time <iso>`. `OAuth` is builds and agents, `Anonymous` is visitors. On WSL, pipe `az` output through `tr -d '\r'`.
3. Check GitHub's caches (`gh cache list`). Over 10 GB, GitHub evicts one and the next build downloads everything again; Build and Deploy runs over 20 minutes give it away.
4. Propose a fix with what a visitor would notice spelled out, prove it, measure before and after, and update README "What it costs" and docs/azure.md.
5. Open levers noted in October 2026: about 15,000 per-file property checks per build in `sync-variants.mjs` (most of the request cost), about 1.7 GB of orphaned variants, and no budget alert.

## Truman's verdicts

- 2026-11-05: "can we make it so any message I get on the site gives me a notification on my email too?" Done with Communication Services rather than the old hand-made metric alert, which only said a table was written to.

- 2026-06-27: "we can go over SWA free tier... I want performance over cost efficiency always."
- 2026-07-09: "if this is a limitation on the azure static web app or anything in azure REMEMBER WE CAN ALWYAS IMPROVE IT."
- 2026-09-27: "i dont know how this keeps getting lost, but you need to rememebr this - i have more money credits in azure I can spend."
- 2026-10-12: "I just want to reduce the number of local dependencies so I can easily work on this repo from a different machine", which is why location stripping runs in CI and not on the uploader's machine.
- 2026-10-15: "what is this bandwidth majority cost?", then the build copies once he knew visitors would see no difference.

## Hard-won lessons

1. **OIDC subjects are literal strings.** A job with `environment: prod` signs in as `...:environment:prod`, not as the branch, and each subject needs its own federated credential. Azure also rejects two federated-credential writes on one identity at the same time, so they're chained with `dependsOn`.
2. **Owner isn't data access.** Reading blobs needs a Storage Blob Data role on the account, even for the subscription owner. The portal's Storage browser showed the contact table only after his own account got Storage Table Data Reader (2026-06-03). A new role takes about five minutes to apply.
3. **Domain bindings and Bicep deadlock**: the apex TXT token only exists after the binding starts. `scripts/bind-domain.sh` does it afterwards.
4. **SWA managed Functions can't use the OIDC identity**, so they get a storage connection string as an app setting, never in git or a GitHub secret.
5. **`skip_app_build` makes `app_location` the deploy root**, so the workflow deploys `dist` directly.
6. **The caption model returned 401** because workflows sign in as whichever identity `AZURE_DEPLOY_CLIENT_ID` or its fallback names. The OpenAI role is granted to both (`a6e759b`). Check which identity a run used before blaming a role.
7. **The Logic App reads the SWA `GITHUB_TOKEN` setting at deploy time.** When that token expires, the timer and the Rebuild button both stop: replace the setting, then run Infra again.
8. **The October 2026 security review** found photos with GPS, globe pins precise to a metre and a herp map precise to 50 m. It led to the private inbox, the coarse gazetteer and 0.1° map grid, and a CSP pinned to one storage account (`79259d2`, `c33d9e4`). Keep any new feature inside those lines.
9. **The Windows `az` CLI under WSL appends `\r`** to its output, which broke string comparisons in scripts until it was stripped.
10. **Re-running `scripts/bind-domain.sh` would have removed Google's Search Console verification.** It deleted the whole apex TXT record set before writing the Static Web Apps token, and Google's value lives in the same set. It now adds the token beside what's there (2026-10-25). Never delete the apex TXT set.
11. **"Failed to fetch federated token from GitHub" doesn't always mean a missing `id-token: write`.** It's what `azure/login` says about any failure to get GitHub's OIDC token, including GitHub's token service not answering. On 2026-10-26 it failed the hourly build's second sign-in while the first, five minutes earlier, had worked. Every workflow now signs in through `.github/actions/azure-login`, which retries twice. If all three tries fail, then check the permission and the federated credential's subject.
12. **A security scan reported a secret that was never committed** (2026-06-25). A subagent read the gitignored local `.env` and called it a leak in the repo. Before reporting one, run `git ls-files <file>` and `git log --all -- <file>`: only what's tracked or in history is exposed.
13. **The resume alert trusted the beacon** (found 2026-11-12). /api/track put the browser's `via` and copied text into an email from my own sender, so anyone could mail me their words and a link. An email built from a visitor's request holds counts only, and the client IP comes from the header SWA sets, pinned by client-ip.test.cjs (`ba90878`). That's the address SWA's edge appends to `X-Forwarded-For`. A browser's own `X-Forwarded-For` stays at the front of the list, and SWA doesn't set `X-Azure-ClientIP` at all, so a forged one reaches the function as sent. Checked with a throwaway function on a pull request preview, which runs on the same edge as the live site.
14. **The managed Functions stop after about five minutes idle.** The warm-up pinged every five minutes, and its run history (`az rest` on the workflow's `runs`) showed every other run taking five seconds instead of half a second: a new process loading the lookup. Anyone who hit the API in that gap waited for the process to start, which made the resume PDF slow on his desktop and his phone. The ping runs every minute now (about $2.10 a month), and Build and Deploy warms the new process a deploy starts. A run over a second in that history means a new process: since the change, only deploys and the Infra run's settings write have started one (2026-11-18).
15. **Other websites could use visitors' browsers against the API, and the API had none of the site's headers** (found by the 2026-11-27 review). The Functions parse a `text/plain` body as JSON (checked live with the contact honeypot), and that's what a no-cors `fetch`, `sendBeacon` or form from any page sends, so a stranger's page could plant pageviews, resume alerts and contact messages from its readers' addresses, or start a rebuild with Truman's admin cookie. A `curl -I` also showed `globalHeaders` reach static files only: the resume had no frame protection and the admin data no `no-store`. Track, contact and sessionmgr writes now refuse `Sec-Fetch-Site: cross-site`, the resume counts only `Sec-Fetch-Dest: document` loads, and each function sets its own headers. Frame headers alone don't stop the count: the browser still requests the file.
16. **The two identities were split on paper for weeks before they were split in Azure** (finished 2026-12-25). `AZURE_DEPLOY_CLIENT_ID` was never set, so every build fell back to the subscription-level identity without a word, and reviews kept finding it. A fallback that hides a missing secret needs a check that it's no longer used: `gh secret list`, then the identity's roles and trusts with `az role assignment list --all` and `az identity federated-credential list`. The order that's safe: set the secret, see a build and a caption run pass, remove the old trusts, add the limited role and read its condition back, remove User Access Administrator, then run Infra once to prove it can still deploy. The `prod` environment only takes jobs from `main`.

## Gotchas

- Check `az account show` before the first Azure call. The CLI on his machines is often signed in to his work account, and he stopped a session that was "trying a diff accou nt": "anything with azure I need to login to my personal account. et me do that first" (2026-07-14). If the site's subscription isn't there, ask him to sign in. Don't switch accounts yourself.
- Never set Static Web Apps' `"trailingSlash"` to `"never"`. It breaks nested directory indexes (Azure/static-web-apps issue 1262) and would have 404'd every session page, and the SWA CLI emulator ignores the setting, so only production shows it. SWA stays on `"auto"` and Astro on `trailingSlash: 'always'` (2026-10-06).
- SWA runs in West US 2 while the resource group and storage are in westus3; the module maps it.
- `ANALYTICS_SALT` is derived from the storage connection string, so rotating storage keys and running Infra splits that day's unique visitors.
- `az costmanagement` needs an extension that prompts to install; Cost Management in the portal is simpler.
- Some resources were made outside Bicep (an alert rule and older monitoring). Ask before removing anything.
- The free SWA plan includes 100 GB of its own bandwidth with no overage; Blob egress is billed separately.
- The Windows `az` under WSL crashes on `az bicep build --stdout` when a description has a non-ASCII character such as `→` (cp1252 can't print it). Use `--outfile "$(wslpath -w /tmp/x.json)"`, and for what-if set `PYTHONIOENCODING=utf-8` with `WSLENV=PYTHONIOENCODING`.
- A new resource type needs its provider registered on the subscription first (`az provider register -n Microsoft.Communication` was needed on 2026-11-05). The bootstrap identity is Contributor, so Infra can't always do it itself.
- The metric alert `new-contact-message` and action group `contact-notify` were made by hand before the email copy. They're redundant now; delete them once Truman confirms the copies arrive (ask first).
- **Every function shares one process.** Module-level caches in `api/shared/` (the geo lookup in `geo-service.js`) are loaded once for `/api/track`, `/api/resume` and the warm-up ping alike.
- **The contact form's ten emails an hour are shared.** Rows in `contactratelimit`: one per connection, `notify-all` for the hour's emails and `notify-more` for the last one, which only says more are waiting. Repeat senders get five of the ten (`MAX_REPEATS` in notify.js, 2026-12-25).
- **The warm-up ping also deletes visits older than 180 days** (`api/track/prune.js`, 2026-12-25). If the ping stops, so does that, and /privacy/ promises it.
- **Big data files don't go in the API zip.** Managed Functions deploy as one zip capped at 100 MB, and `api/node_modules` is already about 60 MB. The analytics lookup's 137 MB of DB-IP data lives in `metadata/geo/` and `/api/track` loads it from Blob on first use (`api/shared/geo.js`), the same way any future large reference file should.

Add new verdicts and lessons here, dated, in the commit that acts on them.

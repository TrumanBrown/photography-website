# Infrastructure as Code: what Bicep is and what every file does

> Audience: someone who has used the Azure Portal but never written IaC. Read this before your first `Run workflow` on `Infra (Bicep)`.

## What "Infrastructure as Code" actually means

If you create Azure resources by clicking around the Portal, three things go wrong over time:
1. **You forget what you did.** Six months later, you can't recreate it.
2. **Tear-down + rebuild is a manual slog.** Moving to a different subscription means re-clicking dozens of pages.
3. **Changes are invisible.** No diff, no review, no rollback.

"Infrastructure as Code" means: write a text file describing what should exist, commit it to git, apply it with one command. Now your infrastructure has version history, code review, and is reproducible.

## Why Bicep specifically

| Option | What it is | Why not it |
|---|---|---|
| **ARM templates** | Microsoft's original IaC format. Raw JSON. | Painfully verbose. Bicep compiles down to ARM but is ~⅓ the lines. No reason to write raw ARM. |
| **Terraform** | Multi-cloud IaC from HashiCorp. | Requires a separate "state file" stored somewhere (typically another blob container). Adds setup complexity. Worth it if you target AWS+Azure+GCP. Overkill for one cloud. |
| **Pulumi** | IaC written in real programming languages (TS/Python/Go). | Adds a runtime dependency. Useful if you have complex logic. Overkill here. |
| **Docker + Container Apps** | Package your app in a container; run it on Azure's container service. | Static files don't need a container. You'd pay for an always-on container to serve HTML. |
| **Bicep** ✓ | Microsoft-first IaC, native to Azure. | Tracks state via Azure's own deployment history, no separate state file. Excellent VS Code tooling. Cleanest fit for "one cloud, one project, readable." |

## How Bicep deploys actually work

Bicep doesn't execute anything itself. The flow is:
1. You write `.bicep` files.
2. The `az bicep build` step compiles them to `.json` ARM templates.
3. The `az deployment ... create` command sends that JSON to Azure's deployment engine.
4. Azure compares "what you declared" against "what currently exists" and applies the diff.

Re-running with the same input does **nothing** if reality already matches. This is called "idempotent," and it's what makes it safe to run repeatedly (e.g., every time you click **Run workflow** on `Infra (Bicep)`).

---

## Repo layout

```
infra/
├── subscription.bicep        # subscription-scope: creates the resource group
├── main.bicep                # resource-group-scope: orchestrates the modules
├── main.parameters.json      # values passed into subscription.bicep
└── modules/
    ├── storage.bicep         # storage account + 6 containers + contactmessages table + CORS
    ├── swa.bicep             # Static Web App (custom domains are bound later by scripts/bind-domain.sh)
    ├── identity.bicep        # build managed identity + RBAC + GitHub OIDC
    ├── domain.bicep          # www CNAME in the DNS zone the domain purchase created
    ├── monitoring.bicep      # optional Log Analytics workspace
    ├── ai.bicep              # optional Azure OpenAI model for photo captions and descriptions
    ├── scheduler.bicep       # optional timer that starts the Instagram and photo workflows
    └── email.bicep           # optional Communication Services email for contact form copies
```

### Why a separate `subscription.bicep`

Most Bicep templates target a resource group ("resource group scope", they assume the RG already exists). But on first deploy the RG doesn't exist yet. `subscription.bicep` runs at **subscription scope**, where you can create resource groups. It creates the RG and then calls `main.bicep` scoped into that RG. This is standard practice and lets you go from zero to fully-deployed in one command.

---

## What the Bicep deploys, resource by resource

Each numbered item below is created by the modules in `infra/modules/`.

### 1. Resource group: `rg-photography-prod`

A logical folder in Azure that holds every other resource. Created by `subscription.bicep`. Deleting the RG = deleting everything in this list.

### 2. Storage account: `stphoto<env><suffix>`

Created by [`modules/storage.bicep`](../infra/modules/storage.bicep). Configured for safety + low cost:
- `Standard_LRS` (cheapest redundancy, three copies in one datacenter)
- `Hot` access tier (optimized for frequent reads)
- `allowSharedKeyAccess: true`: required for the connection string used by SWA Free managed Functions, which cannot use the build identity. The Infra workflow writes that credential directly to a masked SWA app setting. Build-time Blob access still uses Entra/OIDC.
- `minimumTlsVersion: TLS1_2`, `supportsHttpsTrafficOnly: true`, never accept plaintext or old TLS.
- 7-day blob soft-delete, accidental delete is undoable for a week.

### 3. Six blob containers and three tables

- `originals`, your uploads. Public-read on known URLs only (cannot be listed by anonymous users).
- `derivatives`, RAW→JPEG sidecars written by the build pipeline. Same access.
- `variants`, responsive WebP/JPEG build outputs plus admin thumbnails. Same access.
- `hobby-media`, full/display hobby-gallery images kept out of the photography session scanner. Same access.
- `metadata`, fully private. Holds the build manifest, the consolidated admin index, and the photo and Instagram pipelines' state (`photos/`, `social/`).
- `incoming`, fully private. New uploads wait here until a build removes any GPS position and publishes them to `originals` or `hobby-media` ([security.md](security.md#photo-locations)). The upload scripts also create it if it doesn't exist yet.
- Bicep creates the `contactmessages` table. The Functions create `pageviews` and `contactratelimit` themselves on first write.

The choice of "Blob" public-access level (vs. "Container") is deliberate, see [security.md](security.md#blob-storage-access-controls).

### 4. CORS rule

Lets browsers on `yoursite.com` make `GET`/`HEAD` requests against the Blob endpoint. **CORS = Cross-Origin Resource Sharing**, a browser security rule that blocks cross-origin `fetch()` by default. The lightbox's original-file download button uses this today.

### 5. Static Web App: `swa-photography-prod`

Created by [`modules/swa.bicep`](../infra/modules/swa.bicep). Free SKU. SWA Free is only available in a handful of regions; the module maps your chosen resource-group region (e.g. `westus3`) onto a nearby SWA-supported region automatically.

The custom-domain bindings (apex + `www`) are deliberately **not** in Bicep. The apex binding's validation needs a TXT record holding a token that only exists once the binding has started, so a single deployment deadlocks. [scripts/bind-domain.sh](../scripts/bind-domain.sh) creates both bindings after the domain is registered; SWA then issues and renews their certificates.

### 6. User-assigned managed identity: `id-photography-deploy-<env>`

Created by [`modules/identity.bicep`](../infra/modules/identity.bicep). This is the **build identity**: the build, photo and posting workflows sign in as it (the `AZURE_DEPLOY_CLIENT_ID` secret) to read originals, write derivatives, variants and the private metadata, and call the caption model.

It has two federated credentials:
- `github-main`, trusts JWTs from `repo:<owner>/<repo>:ref:refs/heads/main`. Scoped tightly to your repo + branch.
- `github-pull-request`, trusts JWTs from `repo:<owner>/<repo>:pull_request`. Needed for SWA preview deploys.

And two role assignments:
- `Storage Blob Data Contributor` on the storage account: read originals, write everything the build publishes.
- `Reader` on the resource group, so the OIDC sign-in can select the subscription.

No table role: contact messages and analytics stay out of its reach. With `enableDescribeModel` on, [`modules/ai.bicep`](../infra/modules/ai.bicep) also grants it `Cognitive Services OpenAI User` on the Azure OpenAI account (see 10).

The Infra workflow itself deploys as a different identity, `id-photography-bootstrap`, which [scripts/setup-federated-credential.sh](../scripts/setup-federated-credential.sh) creates outside Bicep with subscription-level rights and trusts only for the `prod` GitHub Environment. Why two: [cicd.md](cicd.md#two-identities-least-privilege-by-job).

### 7. App Service Domain and its DNS zone (only if `domainName` is set)

The domain itself is bought once, outside Bicep, with `az appservice domain create --accept-terms` (see the README). That purchase creates the Azure DNS zone and, by default, WHOIS privacy and auto-renew. Bicep never creates, renews or deletes the registration.

[`modules/domain.bicep`](../infra/modules/domain.bicep) only references that existing zone and adds the record that doesn't depend on SWA's validation token.

### 8. DNS records in the auto-created zone

- `A` (alias) at apex → SWA resource (created by [scripts/bind-domain.sh](../scripts/bind-domain.sh) because alias-to-SWA isn't representable in pure Bicep)
- `CNAME` `www` → SWA hostname (created by `domain.bicep`)
- `TXT` at apex → SWA validation token, proving to SWA that you own the domain (created by `bind-domain.sh`)

### 9. Optional Log Analytics workspace

Created by [`modules/monitoring.bicep`](../infra/modules/monitoring.bicep) only
when `enableDiagnostics=true`. It receives storage transaction metrics and has
a 30-day retention period plus a 1 GB/day runaway-cost cap. Visitor analytics
use the separate first-party Table Storage pipeline.

### 10. Optional Azure OpenAI account: `oai-photography-<env>-<suffix>`

Created by [`modules/ai.bicep`](../infra/modules/ai.bicep) only when
`enableDescribeModel=true`. The photo pipeline (`photos.yml`) uses it to look
at each photo once and write its caption and its session's description
([docs/photos.md](photos.md)). The site build itself never calls it.

- One model deployment, `gpt-6.1-terra`, on `DataZoneStandard`, so requests are
  processed inside the US data zone. Azure moves it to each new default version
  on its own; change `modelName`/`modelVersion` before the model's retirement
  date (October 2027 for this one).
- `disableLocalAuth: true`: API keys don't exist, so there's nothing to store or
  rotate. Callers sign in with Entra ID, which is also why the account needs its
  own custom subdomain.
- Inference-only access (`Cognitive Services OpenAI User`) for the build
  identity, `id-photography-deploy-<env>`, which `photos.yml` signs in as, and
  for `id-photography-bootstrap`, which the workflows fall back to until
  `AZURE_DEPLOY_CLIENT_ID` is set. It can call the deployment and nothing else.
- Billed per token. Capacity (50K tokens/minute) is a rate ceiling, not a charge.

### 11. Optional timer: `logic-photography-<env>-scheduler`

Created by [`modules/scheduler.bicep`](../infra/modules/scheduler.bicep) only
when `enableSocialScheduler=true`. A consumption Logic App that starts
`social-post.yml` on GitHub every 30 minutes through the posting day and
`photos.yml` once a day, because GitHub's own scheduler skips many runs
([docs/social.md](social.md#what-runs-automatically)).

- It calls GitHub's `workflow_dispatch` API with the Static Web App's
  `GITHUB_TOKEN` setting, the fine-grained token (Actions read and write on this
  repo) the admin panel's Rebuild button uses. The template reads it with
  `listAppSettings()` while deploying and passes it on as a secure parameter, so
  it never appears in the template, the outputs or the run history. Re-run the
  deploy after replacing the token.
- Deployed switched off when there's no token.
- `timeZone`, `postingHours` and `pipelineHour` set when it fires.
- About 1,000 runs a month: a few cents at most.

### 12. Optional contact email: `acs-photography-<env>-<suffix>`

Created by [`modules/email.bicep`](../infra/modules/email.bicep) only when
`enableContactEmail=true`. Three resources: an Email Communication Service
`email-photography-<env>-<suffix>`, its Azure-managed sending domain
(`AzureManagedDomain`, so there are no DNS records to add), and a Communication
Services resource linked to that domain. The contact function sends a copy of
each message through it ([docs/azure.md](azure.md#contact-form-email)).

- All three are `global` resources that keep their data in the United States.
- The `Microsoft.Communication` resource provider has to be registered on the
  subscription once (`az provider register -n Microsoft.Communication`), or
  the deploy fails.
- Open and click tracking are off.
- A fraction of a cent a message, and the function sends at most ten an hour.

### 13. Outputs

The deployment emits values your scripts/workflows need:
- `storageAccountName`, `blobEndpoint`
- `swaName`, `swaDefaultHostname`
- `managedIdentityClientId` (the `AZURE_DEPLOY_CLIENT_ID` secret), `managedIdentityPrincipalId`
- `describeEndpoint`, `describeDeployment` (empty unless `enableDescribeModel`
  is on), the values for the `AZURE_OPENAI_ENDPOINT` and
  `AZURE_OPENAI_DEPLOYMENT` repository variables
- `schedulerEnabled`: whether the timer found a token and is running
- `contactEmailResourceId`, `contactEmailSender` (empty unless
  `enableContactEmail` is on)

The Infra workflow uses these to populate repo secrets (`AZURE_STATIC_WEB_APPS_API_TOKEN`, `AZURE_STORAGE_ACCOUNT`, `AZURE_DEPLOY_CLIENT_ID`) and writes the runtime storage connection, analytics salt, initial admin and the contact email's connection, sender and recipient directly to SWA app settings.

---

### 12. The photo switch and the budget: `infra/guard.bicep`

A separate file that the subscription's owner deploys by hand, not part of `subscription.bicep`. Two metric alerts on what's downloaded from storage by the public, a Logic App that turns public access off when either fires, and a monthly budget that sends email. The Logic App's identity gets Storage Account Contributor on the one storage account. Why it's separate, and how to turn the photos back on: [azure.md](azure.md#the-photo-switch).

## How to deploy / re-deploy

### From GitHub (normal path)

GitHub → **Actions** → **Infra (Bicep)** → **Run workflow** → pick environment. Done.

### From your laptop (debugging)

```bash
az login
az deployment sub create \
  --location westus3 \
  --template-file infra/subscription.bicep \
  --parameters @infra/main.parameters.json \
  --parameters githubOwner=<owner> githubRepo=<repo>
```

### Preview what would change

```bash
az deployment sub what-if \
  --location westus3 \
  --template-file infra/subscription.bicep \
  --parameters @infra/main.parameters.json
```

This shows a diff between declared state and current state. Always good before a deploy in a long-lived environment.

### Tear it all down

```bash
az group delete --name rg-photography-prod --yes --no-wait
```

App Service Domain registration **is not** deleted by this, that's intentional; you don't want a typo to lose your domain. Delete it explicitly with `az appservice domain delete` if you really mean it.

---

## Common Bicep gotchas you may hit

- **First-time domain purchase needs interactive consent.** You cannot do it through Bicep on the first deploy; run `az appservice domain create --accept-terms` once, then Bicep can manage it.
- **Storage account name must be globally unique** across all of Azure, 3–24 lowercase chars, digits/letters only. The module appends a short `uniqueString()` suffix to make collisions essentially impossible.
- **SWA Free has region restrictions.** Not every Azure region offers SWA Free; the module maps your RG region to a supported SWA region.
- **Some warnings are intentional.** [`main.bicep`](../infra/main.bicep) declares a `domainContact` parameter that's unused inside Bicep, kept so the parameters file can carry it for the one-time `az appservice domain create` call, and [`modules/domain.bicep`](../infra/modules/domain.bicep) accepts `tags` that DNS record sets can't use. Both suppress the lint warning with `#disable-next-line no-unused-params`.

#!/usr/bin/env node
/**
 * Private helper for the photo pipeline, run on your own machine.
 *
 *   npm run photos -- status                 what's analysed, matched and written
 *   npm run photos -- preview [session]      open every photo with its caption, and each
 *                                            description, as a page in your browser; where the
 *                                            next run would change what's on the site, the
 *                                            current text is shown under the new one
 *   npm run photos -- redo <photo>           look at this photo again on the next run
 *   npm run photos -- redo --session <slug>  ...or every photo in a session
 *   npm run photos -- unmatch <photo>        take a wrong same-moment iNaturalist match off a
 *                                            photo for good; the next run looks at it again
 *   npm run photos -- redescribe <slug>      rewrite this session's description next run
 *
 * <photo> is a session/file id ("gunn-peak-june-2026/DSC01234.JPEG") or any
 * unique part of a filename. Reads private state with your `az login`, from
 * the storage account in site.config.ts (or AZURE_STORAGE_ACCOUNT), or the
 * trial state with --local.
 * The next run is the nightly one, or start it from the Actions tab
 * (Photo captions -> Run workflow).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ROOT, photoSettings } from "./settings.mjs";
import { blobStore, localStore, updateJson } from "./store.mjs";
import { loadSessionsFromIndex } from "./sessions.mjs";
import { showPage } from "./open.mjs";

const local = process.argv.includes("--local");
const openPage = !process.argv.includes("--no-open");
const args = process.argv
  .slice(2)
  .filter((a) => a !== "--local" && a !== "--no-open");
const [command, ...rest] = args;
const settings = photoSettings();

const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );

async function openStores() {
  const remote = await blobStore({
    account: settings.storageAccount,
    prefix: "photos/",
  });
  return {
    remote,
    store: local ? localStore(join(ROOT, ".cache/photos/state")) : remote,
  };
}

function findShots(catalog, needle) {
  const matches = Object.entries(catalog.shots ?? {}).filter(
    ([key, s]) =>
      key === needle || s.files.some((f) => f === needle || f.includes(needle)),
  );
  if (matches.length !== 1) {
    throw new Error(
      matches.length
        ? `"${needle}" matches ${matches.length} photos: ${matches
            .map(([, s]) => s.pick)
            .slice(0, 8)
            .join(", ")}`
        : `No photo matches "${needle}".`,
    );
  }
  return matches;
}

async function status(store) {
  const catalog = (await store.readJson("catalog.json"))?.data;
  if (!catalog)
    return console.log(
      "No catalog yet. Run the Photo captions workflow first.",
    );
  const shots = Object.values(catalog.shots);
  const sessions = Object.values(catalog.sessions ?? {});
  const count = (fn) => shots.filter(fn).length;
  console.log(
    `Photos: ${Object.keys(catalog.files).length} files, ${shots.length} shots`,
  );
  console.log(`Analysed: ${count((s) => s.analysis)}`);
  console.log(
    `Matched to iNaturalist: ${count((s) => s.inat)} (${count((s) => s.inat?.quality === "research")} research grade)`,
  );
  console.log(
    `Flagged as not matching their iNaturalist ID: ${count((s) => s.analysis?.idCheck === "conflict")}`,
  );
  const refused = Object.values(catalog.shots).filter(
    (s) => s.unreadable || (s.failures ?? 0) >= 3,
  );
  if (refused.length)
    console.log(
      `Given up on (the model refused them, or they failed three runs): ${refused.map((s) => s.pick).join(", ")}. Retry with redo.`,
    );
  console.log(
    `Sessions with a written description: ${sessions.filter((r) => r.description).length}`,
  );
  const stuck = Object.entries(catalog.sessions ?? {}).filter(
    ([, r]) => r.problem,
  );
  for (const [slug, r] of stuck)
    console.log(`  ${slug}: description failed its checks (${r.problem})`);
}

async function preview(store, remote, only) {
  const catalog = (await store.readJson("catalog.json"))?.data;
  if (!catalog)
    return console.log(
      "No catalog yet. Run the Photo captions workflow first.",
    );
  const sessions = (await loadSessionsFromIndex(remote)).filter(
    (s) => !only || s.slug === only,
  );
  let changes = 0;
  // Photos link the full-size originals, so with every session on the page
  // each one's photos stay folded until opened, and only those load.
  const folded = sessions.length > 1;
  const blocks = sessions.map((s) => {
    const rec = catalog.sessions?.[s.slug] ?? {};
    // What the site shows now: the session file's description, and the
    // captions the pipeline last wrote there.
    const liveCaptions = rec.written?.captions ?? {};
    let changedHere = 0;
    const cards = s.photos
      .map((p) => {
        const caption = rec.captions?.[p.file];
        const alt = rec.alts?.[p.file];
        const live = liveCaptions[p.file];
        const changed = Boolean(caption && live && live !== caption);
        if (changed) {
          changes++;
          changedHere++;
        }
        return `<figure><img src="${escape(p.url)}" loading="lazy" alt=""><figcaption>${caption ? escape(caption) : "<i>no caption yet</i>"}${alt && alt !== caption ? `<span class="alt">alt: ${escape(alt)}</span>` : ""}${changed ? `<span class="was">now: ${escape(live)}</span>` : ""}<small>${escape(p.file)} · ${caption?.length ?? 0} chars</small></figcaption></figure>`;
      })
      .join("\n");
    const next = rec.description ?? s.description ?? "";
    const describedNow =
      s.description && next && s.description !== next
        ? `<p class="was">On the site now: ${escape(s.description)}</p>`
        : "";
    if (describedNow) changes++;
    const grid = `<div class="grid">${cards}</div>`;
    const photosLabel = `${s.photos.length} photos and captions${changedHere ? `, ${changedHere} changed` : ""}`;
    return `<section><h2>${escape(s.title)}</h2><p class="desc">${escape(next)}${rec.problem ? `<br><b>Problem:</b> ${escape(rec.problem)}` : ""}</p>${describedNow}${folded ? `<details><summary>${photosLabel}</summary>${grid}</details>` : grid}</section>`;
  });
  const html = `<!doctype html><meta charset="utf-8"><title>Photo captions</title>
<style>body{font:15px system-ui;margin:2rem;max-width:1300px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:1rem}
figure{margin:0}img{width:100%;height:220px;object-fit:cover;background:#eee}figcaption{font-size:14px;margin-top:.3rem}small{display:block;color:#888;font-size:12px}
.desc{max-width:70ch;font-size:16px;line-height:1.5}h2{margin-top:2.5rem}
.was{display:block;max-width:70ch;color:#999;font-size:13px;margin-top:.2rem}
.alt{display:block;color:#777;font-size:12px;margin-top:.2rem}
summary{cursor:pointer;color:#555;margin:.4rem 0}</style>
<h1>Captions and descriptions</h1>
<p>${changes ? `${changes} captions and descriptions would change on the site with the next run that writes it. The current text is in grey under each.` : "Everything here matches the site."}</p>${blocks.join("\n")}`;
  const out = join(ROOT, ".cache/photos/preview.html");
  await mkdir(join(ROOT, ".cache/photos"), { recursive: true });
  await writeFile(out, html);
  showPage(out, { open: openPage });
}

async function main() {
  const { store, remote } = await openStores();
  if (command === "status") return status(store);
  if (command === "preview") return preview(store, remote, rest[0]);
  if (command === "redo") {
    if (!rest[0])
      throw new Error(
        "Usage: npm run photos -- redo <photo> | --session <slug>",
      );
    const at = new Date().toISOString();
    let n = 0;
    await updateJson(store, "catalog.json", (catalog) => {
      const targets =
        rest[0] === "--session"
          ? Object.entries(catalog.shots).filter(([, s]) =>
              s.files.some((f) => f.startsWith(`${rest[1]}/`)),
            )
          : findShots(catalog, rest[0]);
      for (const [, s] of targets) s.redo = at;
      n = targets.length;
      return catalog;
    });
    console.log(
      `Marked ${n} ${n === 1 ? "photo" : "photos"} to be looked at again on the next run.`,
    );
    return;
  }
  if (command === "unmatch") {
    if (!rest[0]) throw new Error("Usage: npm run photos -- unmatch <photo>");
    let obs = null;
    await updateJson(store, "catalog.json", (catalog) => {
      const [[, s]] = findShots(catalog, rest[0]);
      if (s.inat?.via !== "moment")
        throw new Error(
          s.inat
            ? "That's your own photo on the observation. Fix the identification on iNaturalist instead."
            : "That photo isn't matched to an observation.",
        );
      obs = s.inat.obs;
      s.notInat = [...new Set([...(s.notInat ?? []), obs])];
      delete s.inat;
      return catalog;
    });
    console.log(
      `Took observation ${obs} off that photo for good. The next run looks at it again without it.`,
    );
    return;
  }
  if (command === "redescribe") {
    if (!rest[0]) throw new Error("Usage: npm run photos -- redescribe <slug>");
    await updateJson(store, "catalog.json", (catalog) => {
      const rec = catalog.sessions?.[rest[0]];
      if (!rec) throw new Error(`No session "${rest[0]}" in the catalog.`);
      rec.redescribe = new Date().toISOString();
      return catalog;
    });
    console.log(
      "The next run rewrites its description, unless you've edited it in /admin.",
    );
    return;
  }
  console.log(
    "Commands: status, preview [session], redo <photo> | --session <slug>, unmatch <photo>, redescribe <slug>. Add --local for trial state.",
  );
}

main().catch((e) => {
  const message = String(e?.message ?? e);
  if (
    /DefaultAzureCredential|CredentialUnavailable|AADSTS|az login/i.test(
      message,
    )
  )
    console.error("Sign in to Azure first with `az login`, then try again.");
  console.error(message.split("\n")[0]);
  process.exit(1);
});

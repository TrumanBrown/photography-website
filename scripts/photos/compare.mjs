#!/usr/bin/env node
/**
 * Shows the same photos to two or more models and puts what each one saw side
 * by side on a page, with what it cost. For deciding whether a cheaper model
 * is good enough before the site switches to it (docs/photos.md, "Trying
 * another model").
 *
 *   node scripts/photos/compare.mjs <session> [--models a,b] [--count 12] [--no-open]
 *
 * Every model is a deployment on the same Azure OpenAI account, given in
 * AZURE_OPENAI_ENDPOINT. Reads the private catalog with your `az login` and
 * writes nothing but the page, .cache/photos/compare-<session>.html.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { analysisPrompt, normaliseAnalysis } from "./analyse.mjs";
import { askJson, encodeForModel } from "./model.mjs";
import { showPage } from "./open.mjs";
import { loadSessionsFromIndex, readPhoto } from "./sessions.mjs";
import { ROOT, photoSettings } from "./settings.mjs";
import { blobStore } from "./store.mjs";
import { allowedNames } from "./website.mjs";

/** Dollars per million tokens, US data zone, read 2026-12-28. */
export const PRICES = {
  "gpt-6.1-sol": { input: 2.2, output: 11 },
  "gpt-6.1-terra": { input: 1.1, output: 5.5 },
  "gpt-6-luna": { input: 0.11, output: 0.55 },
};

export function costOf(model, usage) {
  const price = PRICES[model];
  if (!price || !usage) return null;
  return (
    (usage.prompt_tokens * price.input +
      usage.completion_tokens * price.output) /
    1e6
  );
}

/** Spread over the session, so one burst of a single frog isn't the whole test. */
export function pickSpread(list, count) {
  if (list.length <= count) return [...list];
  return Array.from(
    { length: count },
    (_, i) => list[Math.floor((i * list.length) / count)],
  );
}

export function parseArgs(argv) {
  const value = (name, fallback) => {
    const at = argv.indexOf(name);
    return at === -1 ? fallback : argv[at + 1];
  };
  const flags = new Set(["--models", "--count"]);
  const session = argv.find(
    (a, i) => !a.startsWith("--") && !flags.has(argv[i - 1]),
  );
  return {
    session,
    models: value("--models", "gpt-6.1-sol,gpt-6.1-terra").split(","),
    count: Number(value("--count", "12")),
    open: !argv.includes("--no-open"),
  };
}

const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );

export function page({ session, models, rows, totals }) {
  const cell = (r) =>
    r.error
      ? `<td class="err">${escape(r.error)}</td>`
      : `<td><strong>${escape(r.analysis.subject)}</strong> ${escape(r.analysis.scene)} ${escape(r.analysis.conditions)}<br>${escape(r.analysis.description)}<br><small>count ${escape(r.analysis.count)}, appeal ${escape(r.analysis.appeal)}, identification ${escape(r.analysis.idCheck)}</small></td>`;
  return `<!doctype html><meta charset="utf-8"><title>Models on ${escape(session.title)}</title>
<style>body{font:15px/1.5 "Segoe UI",system-ui,sans-serif;margin:24px;color:#1c2430}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #d9e0e8;padding:10px;vertical-align:top;text-align:left}th{background:#f1f5f9}img{width:320px;max-height:320px;object-fit:contain}.err{color:#a4262c}</style>
<h1>${escape(session.title)}</h1>
<p>${models.map((m) => `${escape(m)}: ${totals[m].failed} failed, ${totals[m].cost == null ? "no price known" : `$${totals[m].cost.toFixed(4)} for ${rows.length} photos`}`).join("<br>")}</p>
<table><tr><th>Photo</th>${models.map((m) => `<th>${escape(m)}</th>`).join("")}</tr>
${rows.map((r) => `<tr><td><img loading="lazy" src="${escape(r.url)}"><br><small>${escape(r.file)}${r.known ? `<br>iNaturalist: ${escape(r.known)}` : ""}</small></td>${models.map((m) => cell(r.byModel[m])).join("")}</tr>`).join("\n")}
</table>`;
}

async function main() {
  const {
    session: slug,
    models,
    count,
    open,
  } = parseArgs(process.argv.slice(2));
  if (!slug)
    throw new Error(
      "Name a session, for example: compare.mjs death-valley-nov-2026",
    );
  if (!process.env.AZURE_OPENAI_ENDPOINT)
    throw new Error(
      "Set AZURE_OPENAI_ENDPOINT. `gh variable list` shows it.",
    );

  const store = await blobStore({
    account: photoSettings().storageAccount,
    prefix: "photos/",
  });
  const session = (await loadSessionsFromIndex(store)).find(
    (s) => s.slug === slug,
  );
  if (!session) throw new Error(`No session called "${slug}".`);
  const catalog = (await store.readJson("catalog.json"))?.data;
  const taxa = (await store.readJson("taxa.json"))?.data ?? {};
  const shots = Object.values(catalog?.shots ?? {}).filter(
    (s) => s.session === slug,
  );
  const photos = new Map(session.photos.map((p) => [p.id, p]));

  const totals = Object.fromEntries(
    models.map((m) => [m, { failed: 0, cost: null }]),
  );
  const rows = [];
  for (const shot of pickSpread(shots, count)) {
    const url = catalog.files[shot.pick]?.url ?? photos.get(shot.pick)?.url;
    const image = await encodeForModel(await readPhoto({ url }));
    const taxon = shot.inat ? (taxa[shot.inat.taxon] ?? null) : null;
    const prompt = analysisPrompt({
      session,
      clock: shot.clock,
      taxon,
      quality: shot.inat?.quality ?? null,
      allowedNames: allowedNames(session),
    });
    const byModel = {};
    for (const model of models) {
      try {
        const raw = await askJson({
          provider: "azure",
          model,
          prompt,
          images: [image],
          onUsage: (usage) => {
            const cost = costOf(model, usage);
            if (cost != null)
              totals[model].cost = (totals[model].cost ?? 0) + cost;
          },
        });
        byModel[model] = normaliseAnalysis(raw, { taxon });
      } catch (e) {
        totals[model].failed++;
        byModel[model] = { error: e.message.slice(0, 200) };
      }
    }
    rows.push({
      file: shot.pick,
      url,
      known: taxon?.common || taxon?.name,
      byModel,
    });
    console.log(`${rows.length}. ${shot.pick}`);
  }

  const out = join(ROOT, ".cache/photos", `compare-${slug}.html`);
  await mkdir(join(ROOT, ".cache/photos"), { recursive: true });
  await writeFile(out, page({ session, models, rows, totals }));
  showPage(out, { open });
}

const invokedDirectly =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

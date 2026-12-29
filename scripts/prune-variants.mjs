#!/usr/bin/env node
/**
 * prune-variants.mjs
 *
 * Deletes page images in the `variants` container that the live build no
 * longer uses. sync-variants.mjs only ever added them, and by December 2026
 * 19,000 of the 32,000 there (17.5 GB) were old copies.
 *
 * It runs after a deploy has succeeded, never before: until then the live
 * pages still point at the previous build's images.
 *
 *   node scripts/prune-variants.mjs                    count them, delete nothing
 *   node scripts/prune-variants.mjs --apply            delete them
 *   node scripts/prune-variants.mjs --apply --max 25000
 *
 * What keeps it safe:
 *   - it only looks at images at the top of the container, so the admin's
 *     thumbnails (thumbs/, thumbs-lg/) are never touched;
 *   - an image younger than MIN_AGE_DAYS stays, because a pull request's
 *     preview may be using it;
 *   - it stops if the build's list is missing or short, or if it would delete
 *     more than --max (2,000 unless you say otherwise);
 *   - the storage account keeps deleted blobs for 7 days
 *     (`az storage blob undelete`).
 *
 * Auth: DefaultAzureCredential, like sync-variants. Env: AZURE_STORAGE_ACCOUNT.
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { IN_USE_FILE, runWithConcurrency } from "./sync-variants.mjs";

export const MIN_AGE_DAYS = 14;
/** A real build uses over 13,000 images. Far fewer means something went wrong. */
export const MIN_IN_USE = 5000;
export const DEFAULT_MAX = 2000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The images to delete: not in use, and old enough that no preview needs them. */
export function staleVariants(blobs, inUse, now = Date.now()) {
  const used = new Set(inUse);
  return blobs.filter(
    (blob) =>
      !used.has(blob.name) &&
      now - blob.lastModified.getTime() > MIN_AGE_DAYS * DAY_MS,
  );
}

/** Why it isn't safe to delete these, or "" when it is. */
export function refusal({ inUse, blobs, stale, max }) {
  if (inUse.length < MIN_IN_USE) {
    return `the build lists only ${inUse.length} images in use (expected at least ${MIN_IN_USE})`;
  }
  const names = new Set(blobs.map((blob) => blob.name));
  const missing = inUse.filter((name) => !names.has(name)).length;
  if (missing > 0) return `${missing} images the build uses aren't in storage`;
  if (stale.length > max)
    return `${stale.length} to delete is over the limit of ${max} (--max)`;
  return "";
}

export function parseArgs(argv) {
  const at = argv.indexOf("--max");
  const max = at === -1 ? DEFAULT_MAX : Number(argv[at + 1]);
  if (!Number.isInteger(max) || max < 0)
    throw new Error("--max needs a whole number");
  return { apply: argv.includes("--apply"), max };
}

async function main() {
  const account = process.env.AZURE_STORAGE_ACCOUNT;
  if (!account) throw new Error("AZURE_STORAGE_ACCOUNT env var is required.");
  const { apply, max } = parseArgs(process.argv.slice(2));
  const inUse = JSON.parse(await readFile(IN_USE_FILE, "utf8"));

  const { BlobServiceClient } = await import("@azure/storage-blob");
  const { DefaultAzureCredential } = await import("@azure/identity");
  const container = new BlobServiceClient(
    `https://${account}.blob.core.windows.net`,
    new DefaultAzureCredential(),
  ).getContainerClient("variants");

  const blobs = [];
  for await (const item of container.listBlobsByHierarchy("/")) {
    if (item.kind !== "blob") continue;
    blobs.push({
      name: item.name,
      size: item.properties.contentLength,
      lastModified: item.properties.lastModified,
    });
  }
  const stale = staleVariants(blobs, inUse);
  const gb = stale.reduce((sum, blob) => sum + blob.size, 0) / 1e9;
  console.log(
    `variants: ${blobs.length} stored, ${inUse.length} in use, ${stale.length} old (${gb.toFixed(2)} GB)`,
  );

  const reason = refusal({ inUse, blobs, stale, max });
  if (reason) {
    console.log(`Deleted nothing: ${reason}.`);
    if (apply) process.exitCode = 1;
    return;
  }
  if (!apply) {
    console.log(
      "Deleted nothing: this was a count. Add --apply to delete them.",
    );
    return;
  }
  let deleted = 0;
  await runWithConcurrency(stale, 12, async (blob) => {
    await container.deleteBlob(blob.name);
    deleted++;
  });
  console.log(`Deleted ${deleted} old images. Storage keeps them for 7 days.`);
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

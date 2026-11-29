#!/usr/bin/env node
/**
 * Upload One day on Earth's More days pictures to the public `hobby-media`
 * container, where the page reads them (MORE_BLOB in
 * src/lib/hobbies/earth-day-rules.ts). They're too many for the Static Web
 * Apps deploy (about 4,500 files and 100 MB), so they live in Blob instead.
 *
 * Usage:
 *   AZURE_STORAGE_ACCOUNT=<account> node scripts/upload-earth-day.mjs [--dry-run]
 *
 * Reads ~/.cache/puzzles/earth-day/out/<MORE_VERSION>/, which
 * `npm run build:earth-day` writes, and uploads every file to
 * hobby-media/earth-day/<MORE_VERSION>/<same path>, skipping blobs that are
 * already there at the same size. They're served immutable, so a changed
 * picture needs a new MORE_VERSION in both the builder and the page.
 *
 * Auth uses DefaultAzureCredential (your `az login` locally).
 */
import { readdir, stat } from "node:fs/promises";
import { join, extname, relative } from "node:path";
import { homedir } from "node:os";
import process from "node:process";
import { BlobServiceClient } from "@azure/storage-blob";
import { DefaultAzureCredential } from "@azure/identity";

/** MORE_VERSION in the builder and earth-day-rules.ts; bump all three together. */
const MORE_VERSION = "v2";
const CONTAINER = "hobby-media";
const PREFIX = `earth-day/${MORE_VERSION}/`;
const SOURCE = join(homedir(), ".cache/puzzles/earth-day/out", MORE_VERSION);
const TYPES = {
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".json": "application/json",
};
const CACHE = "public, max-age=31536000, immutable";
const CONCURRENCY = 16;

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

async function main() {
  const account = process.env.AZURE_STORAGE_ACCOUNT;
  if (!account) {
    console.error("AZURE_STORAGE_ACCOUNT is required.");
    process.exit(2);
  }
  const dry = process.argv.includes("--dry-run");
  const files = (await walk(SOURCE)).filter((f) => TYPES[extname(f)]);
  if (!files.length) {
    console.error(
      `No pictures in ${SOURCE}. Run npm run build:earth-day first.`,
    );
    process.exit(1);
  }
  const service = new BlobServiceClient(
    `https://${account}.blob.core.windows.net`,
    new DefaultAzureCredential(),
  );
  const container = service.getContainerClient(CONTAINER);
  const have = new Map();
  for await (const b of container.listBlobsFlat({ prefix: PREFIX }))
    have.set(b.name, b.properties.contentLength);

  const todo = [];
  for (const f of files) {
    const name = PREFIX + relative(SOURCE, f).split("\\").join("/");
    const size = (await stat(f)).size;
    if (have.get(name) !== size) todo.push({ f, name });
  }
  console.log(
    `${files.length} pictures, ${files.length - todo.length} already there, ${todo.length} to upload.`,
  );
  if (dry || !todo.length) return;

  let done = 0;
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        await container.getBlockBlobClient(job.name).uploadFile(job.f, {
          blobHTTPHeaders: {
            blobContentType: TYPES[extname(job.f)],
            blobCacheControl: CACHE,
          },
        });
        if (++done % 250 === 0) console.log(`  ${done} of ${todo.length}`);
      }
    }),
  );
  console.log(`Uploaded ${done} to ${CONTAINER}/${PREFIX}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

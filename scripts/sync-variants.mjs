#!/usr/bin/env node
/**
 * sync-variants.mjs
 *
 * After `astro build`, this script:
 *   1. Finds responsive image variants in dist/_astro/ (*.avif/*.webp/*.jpeg/*.jpg)
 *   2. Rewrites every reference to them in dist HTML, CSS and JSON (the
 *      archive's search index, photographs/photos.json) from
 *        /_astro/<file>.<ext>
 *      to
 *        https://<storage>.blob.core.windows.net/variants/<file>.<ext>
 *   3. Uploads the variants to the `variants/` blob container
 *      (skipping any blob that already exists with a matching size, since
 *      Astro uses content-hashed filenames so identical bytes = same name).
 *   4. Deletes the variant files from dist/_astro/ to shrink the SWA payload.
 *
 * Result: SWA deploy artifact stays ~5 MB (HTML + CSS + JS + favicon) no
 * matter how many photos are on the site. SWA Free tier 250 MB cap is no
 * longer a concern.
 *
 * Auth: uses DefaultAzureCredential (az login locally, OIDC in GitHub Actions).
 * Env: AZURE_STORAGE_ACCOUNT must be set.
 */
import { mkdir, readFile, writeFile, readdir, stat, rm } from 'node:fs/promises';
import { dirname, join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(__dirname, '..');
const DIST = join(ROOT, 'dist');
const ASTRO_DIR = join(DIST, '_astro');
/** Written after the upload: every image name this build uses. */
export const IN_USE_FILE = join(ROOT, '.cache', 'variants-in-use.json');

const STORAGE = process.env.AZURE_STORAGE_ACCOUNT;

const BLOB_HOST = `${STORAGE}.blob.core.windows.net`;
const CONTAINER = 'variants';
const BLOB_PREFIX = `https://${BLOB_HOST}/${CONTAINER}/`;
const IMAGE_EXTS = new Set(['.avif', '.webp', '.jpeg', '.jpg']);
const CONTENT_TYPE = {
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
};
const UPLOAD_CONCURRENCY = 12;

async function main() {
  // Checked here rather than at module scope so the rewriter below can be
  // imported by its unit test without the script exiting on load.
  if (!STORAGE) {
    console.error('AZURE_STORAGE_ACCOUNT env var is required.');
    process.exit(2);
  }

  // 1. List candidate files to migrate.
  const allFiles = await readdir(ASTRO_DIR);
  const imageFiles = allFiles.filter((f) => IMAGE_EXTS.has(extname(f).toLowerCase()));
  console.log(`Found ${imageFiles.length} image variants in ${ASTRO_DIR}`);
  if (imageFiles.length === 0) {
    console.log('Nothing to sync. Done.');
    return;
  }

  // 2. Rewrite all HTML/CSS/JSON references in dist/ from /_astro/<image> to blob URL.
  let rewrittenFiles = 0;
  await walkAndRewrite(DIST, imageFiles, () => rewrittenFiles++);
  console.log(`Rewrote URLs in ${rewrittenFiles} HTML/CSS/JSON file(s)`);

  // 3. Upload images to blob with year-long immutable cache headers.
  const { BlobServiceClient } = await import('@azure/storage-blob');
  const { DefaultAzureCredential } = await import('@azure/identity');
  const credential = new DefaultAzureCredential();
  const service = new BlobServiceClient(`https://${BLOB_HOST}`, credential);
  const container = service.getContainerClient(CONTAINER);
  // Container should already exist (created by Bicep), but be safe:
  await container.createIfNotExists();

  // What Blob already has, from a few listing pages. Asking about each image
  // on its own was 13,000 requests a build, most of the site's request bill.
  const existing = await existingSizes(container);

  // Concurrency-limited upload.
  let uploaded = 0;
  let reused = 0;
  let failed = 0;
  await runWithConcurrency(imageFiles, UPLOAD_CONCURRENCY, async (filename) => {
    const localPath = join(ASTRO_DIR, filename);
    const ext = extname(filename).toLowerCase();
    const blob = container.getBlockBlobClient(filename);

    // Skip if already present with matching size — Astro uses content-hashed
    // names, so same size + same name == same content.
    if (existing.has(filename)) {
      const local = await stat(localPath);
      if (existing.get(filename) === local.size) {
        reused++;
        return;
      }
    }

    try {
      await blob.uploadFile(localPath, {
        blobHTTPHeaders: {
          blobContentType: CONTENT_TYPE[ext],
          blobCacheControl: 'public, max-age=31536000, immutable',
        },
      });
      uploaded++;
    } catch (e) {
      console.error(`  [FAILED] ${filename}: ${e.message}`);
      failed++;
    }
  });

  console.log(`Upload summary: ${uploaded} new, ${reused} reused, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }

  // The images this build uses, for prune-variants.mjs once it's live.
  await mkdir(dirname(IN_USE_FILE), { recursive: true });
  await writeFile(IN_USE_FILE, JSON.stringify(imageFiles));

  // 4. Delete from dist/_astro/ now that blob has them.
  let deleted = 0;
  for (const f of imageFiles) {
    await rm(join(ASTRO_DIR, f));
    deleted++;
  }
  console.log(`Deleted ${deleted} variant files from dist/_astro/`);

  // 5. Report final dist size.
  const newSize = await directorySize(DIST);
  console.log(`Final dist/ size: ${formatBytes(newSize)}`);
}

/**
 * Matches a built image variant reference.
 *
 * Deliberately limited to the characters Astro actually puts in a hashed
 * filename. A looser pattern runs past the end of the URL whenever one is
 * written inside an HTML attribute that holds JSON, because the quotes around
 * it are escaped as `&#34;` — so the "filename" picked up a trailing
 * `&#34;,&#34;srcset&#34;:…`, missed the lookup, and the reference was left
 * pointing at a file that had already been deleted from dist.
 */
const ASTRO_REF = /\/_astro\/([A-Za-z0-9._-]+\.(?:avif|webp|jpeg|jpg))/g;

export function rewriteAstroRefs(text, imageFiles, blobPrefix = BLOB_PREFIX) {
  const set = imageFiles instanceof Set ? imageFiles : new Set(imageFiles);
  return text.replace(ASTRO_REF, (match, filename) =>
    set.has(filename) ? `${blobPrefix}${filename}` : match,
  );
}

export async function walkAndRewrite(
  dir,
  imageFiles,
  onRewrite,
  blobPrefix = BLOB_PREFIX,
) {
  // Build a Set for fast membership test.
  const set = new Set(imageFiles);
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      await walkAndRewrite(p, imageFiles, onRewrite, blobPrefix);
      continue;
    }
    if (!/\.(html|css|json)$/i.test(e.name)) continue;

    let text = await readFile(p, 'utf8');
    const original = text;

    text = rewriteAstroRefs(text, set, blobPrefix);

    if (text !== original) {
      await writeFile(p, text);
      onRewrite();
    }
  }
}

/**
 * Name -> size of every image at the top of the container. The admin's
 * thumbnails sit in folders (thumbs/, thumbs-lg/) and come back as prefixes,
 * so they're left out.
 */
export async function existingSizes(container) {
  const sizes = new Map();
  for await (const item of container.listBlobsByHierarchy('/')) {
    if (item.kind === 'blob') sizes.set(item.name, item.properties.contentLength);
  }
  return sizes;
}

export async function runWithConcurrency(items, concurrency, worker) {
  let i = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (i < items.length) {
      const idx = i++;
      await worker(items[idx]);
    }
  });
  await Promise.all(runners);
}

async function directorySize(dir) {
  let total = 0;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) total += await directorySize(p);
    else {
      const s = await stat(p);
      total += s.size;
    }
  }
  return total;
}

function formatBytes(n) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(2)} ${units[i]}`;
}

const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

/**
 * Leaf or bug?'s pictures: the small piece you're shown, and the whole photo
 * it pulls back to.
 *
 *   node scripts/build-leaf-or-bug.mjs [first round to do, from 1]
 *
 * Each round in src/lib/hobbies/leaf-or-bug.json says which of my photos it's
 * from ("<session>/<file>") and where the piece is: `cut` is its middle across
 * and down (0 to 1) and how wide it is as a share of the photo. This cuts it
 * out of the full-size original, writes both pictures to
 * src/assets/hobbies/leaf-or-bug/ and fills in `rect`, where the piece really
 * landed. sharp leaves the location and everything else in the EXIF behind.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { format } from "prettier";

const FILE = "src/lib/hobbies/leaf-or-bug.json";
const OUT = "src/assets/hobbies/leaf-or-bug";
const KEPT = join(homedir(), ".cache/leaf-or-bug");
const ORIGINALS = `https://${process.env.AZURE_STORAGE_ACCOUNT ?? "stphotoprodnowiur"}.blob.core.windows.net/originals/`;
const [PIECE, WHOLE] = [900, 1600];

const data = JSON.parse(readFileSync(FILE, "utf8"));
mkdirSync(OUT, { recursive: true });
mkdirSync(KEPT, { recursive: true });
const photos = new Map();
async function original(from) {
  if (photos.has(from)) return photos.get(from);
  const file = join(KEPT, from.replaceAll("/", "_"));
  if (!existsSync(file)) {
    const got = await fetch(ORIGINALS + from);
    if (!got.ok) throw new Error(`${from}: ${got.status}`);
    writeFileSync(file, Buffer.from(await got.arrayBuffer()));
  }
  // Turned the way it's shown, so `cut` means what you see.
  const photo = await sharp(file)
    .rotate()
    .toBuffer({ resolveWithObject: true });
  photos.set(from, photo);
  return photo;
}
/**
 * How much detail a piece has once the grain is averaged out of it, going by
 * the middle one of its 81 tiles. Under SOFT it looks out of focus at the size
 * it's played: the first one sent back as blurry was 3.9.
 */
const SOFT = 6.5;
async function detail(piece) {
  const N = 270;
  const px = await sharp(piece).resize(N, N).greyscale().raw().toBuffer();
  const tiles = new Float64Array(81);
  for (let y = 1; y < N - 1; y++)
    for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      tiles[Math.floor(y / 30) * 9 + Math.floor(x / 30)] +=
        Math.abs(px[i - 1] + px[i + 1] + px[i - N] + px[i + N] - 4 * px[i]) /
        900;
    }
  return tiles.sort()[40];
}
for (const r of data.rounds.slice(Number(process.argv[2] ?? 1) - 1)) {
  const { data: buf, info } = await original(r.from);
  const [cx, cy, share] = r.cut;
  const side = Math.round(share * info.width);
  const inside = (at, size) =>
    Math.max(0, Math.min(size - side, Math.round(at * size - side / 2)));
  const [left, top] = [inside(cx, info.width), inside(cy, info.height)];
  await sharp(buf)
    .extract({ left, top, width: side, height: side })
    .resize({ width: PIECE, withoutEnlargement: true })
    .webp({ quality: 84 })
    .toFile(`${OUT}/${r.piece}.webp`);
  await sharp(buf)
    .resize({
      width: WHOLE,
      height: WHOLE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 80 })
    .toFile(`${OUT}/${r.whole}.webp`);
  r.rect = [
    left / info.width,
    top / info.height,
    side / info.width,
    side / info.height,
  ].map((v) => Number(v.toFixed(5)));
  const sharpness = await detail(
    await sharp(buf)
      .extract({ left, top, width: side, height: side })
      .toBuffer(),
  );
  console.log(
    r.answer.padEnd(5),
    r.name,
    `${side} px, detail ${sharpness.toFixed(1)}`,
    sharpness < SOFT ? "SOFT: look at it full size" : "",
  );
}
writeFileSync(FILE, await format(JSON.stringify(data), { parser: "json" }));

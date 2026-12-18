/**
 * Saves the About me camera's first frame as a still: the poster that shows in
 * its panel while three.js loads (AboutSheet.astro). Run it after changing the
 * camera's model, palette, pixel size or framing (src/lib/camera3d.ts and the
 * mountCamera options in AboutSheet.astro), on a built site:
 *
 *   npm run build && npx astro preview --port 4418 --host 127.0.0.1
 *   node scripts/camera-poster.mjs http://127.0.0.1:4418/
 *
 * It opens About me at desktop and phone sizes with reduced motion, so the
 * camera holds its first frame, reads the canvas and writes
 * src/assets/about/camera-poster-desk.png and camera-poster-phone.png. Like
 * scripts/motion-check.mjs, it needs a browser with a GPU, so from WSL it
 * runs itself with Windows' Node and the playwright-core motion-check
 * installs under %LOCALAPPDATA%\motion-check (run motion-check once first).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SIZES = {
  desk: { width: 1440, height: 900, isMobile: false },
  phone: { width: 390, height: 844, isMobile: true },
};

const inWsl =
  process.platform === "linux" &&
  existsSync("/proc/version") &&
  /microsoft/i.test(readFileSync("/proc/version", "utf8"));

async function relay(url) {
  const local = execFileSync("cmd.exe", ["/c", "echo %LOCALAPPDATA%"], {
    cwd: "/mnt/c",
    encoding: "utf8",
  }).trim();
  const winDir = `${local}\\motion-check`;
  const dir = execFileSync("wslpath", ["-u", winDir], {
    encoding: "utf8",
  }).trim();
  if (!existsSync(join(dir, "node_modules", "playwright-core"))) {
    console.error(
      "playwright-core isn't installed on the Windows side yet. Run node scripts/motion-check.mjs once, then this again.",
    );
    return 1;
  }
  copyFileSync(fileURLToPath(import.meta.url), join(dir, "camera-poster.mjs"));
  const out = resolve(here, "../src/assets/about");
  const winOut = execFileSync("wslpath", ["-w", out], {
    encoding: "utf8",
  }).trim();
  const r = spawnSync(
    "/mnt/c/Program Files/nodejs/node.exe",
    [`${winDir}\\camera-poster.mjs`, url, "--out", winOut],
    { cwd: dir, stdio: "inherit" },
  );
  if (r.status) return r.status;
  // Four colours and clear: a palette PNG is a fraction of the size, and
  // it's inlined in the page.
  const { default: sharp } = await import("sharp");
  for (const size of Object.keys(SIZES)) {
    const file = join(out, `camera-poster-${size}.png`);
    const png = await sharp(readFileSync(file))
      .png({ palette: true, compressionLevel: 9, effort: 10 })
      .toBuffer();
    writeFileSync(file, png);
    console.log(`${file}: ${png.length} bytes`);
  }
  return 0;
}

async function capture(url, out) {
  const require = createRequire(import.meta.url);
  const { chromium } = require("playwright-core");
  const P = process.env.ProgramFiles;
  const X = process.env["ProgramFiles(x86)"];
  const exe = [
    `${X}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${P}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${P}\\Google\\Chrome\\Application\\chrome.exe`,
  ].find(existsSync);
  const browser = await chromium.launch({ executablePath: exe });
  try {
    for (const [size, { width, height, isMobile }] of Object.entries(SIZES)) {
      const context = await browser.newContext({
        viewport: { width, height },
        isMobile,
        hasTouch: isMobile,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      // Keep the drawing after it's shown, so it can be read back.
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, opts) {
          return /webgl/.test(type)
            ? get.call(this, type, { ...opts, preserveDrawingBuffer: true })
            : get.call(this, type, opts);
        };
      });
      await page.goto(new URL("/#about", url).href, { waitUntil: "load" });
      await page.locator("[data-cam]").scrollIntoViewIfNeeded();
      await page.waitForSelector("[data-cam].cam-ready", { timeout: 20000 });
      await page.waitForTimeout(400);
      const data = await page.evaluate(() =>
        document.querySelector("[data-cam] canvas").toDataURL("image/png"),
      );
      const file = join(out, `camera-poster-${size}.png`);
      writeFileSync(file, Buffer.from(data.split(",")[1], "base64"));
      console.log(`Saved ${size} (${width}x${height}).`);
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

const args = process.argv.slice(2);
const url = args.find((a) => /^https?:/.test(a));
if (!url) {
  console.error("Usage: node scripts/camera-poster.mjs <built site url>");
  process.exit(1);
}
if (inWsl) process.exit(await relay(url));
const outAt = args.indexOf("--out");
await capture(
  url,
  outAt >= 0 ? args[outAt + 1] : join(here, "../src/assets/about"),
);

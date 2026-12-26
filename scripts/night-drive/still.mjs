/**
 * Remakes the two stills under the night drive's canvas (HerpingNight.astro)
 * from the drive itself, so the picture that loads first is the drive's own
 * first frame. Run it after changing how the road looks.
 *
 * It needs a real GPU, so from WSL it runs with Windows' Node, in the folder
 * scripts/motion-check.mjs installs playwright-core in:
 *
 *   npm run build && npx astro preview --port 4418 --host 127.0.0.1
 *   cp scripts/night-drive/still.mjs /mnt/c/Users/<you>/AppData/Local/motion-check/
 *   cd /mnt/c/Users/<you>/AppData/Local/motion-check
 *   "/mnt/c/Program Files/nodejs/node.exe" still.mjs http://127.0.0.1:4418
 *
 * It writes still.png and still-phone.png there. Save them as webp at quality
 * 60 to public/herping/<version>/.
 */
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://127.0.0.1:4418";
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--headless=new", "--enable-gpu", "--ignore-gpu-blocklist"],
});
for (const [name, width, height, scale] of [
  ["still", 1440, 900, 1],
  ["still-phone", 390, 664, 2],
]) {
  // Reduced motion parks the car at the start and leaves the rain out.
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.setBlockedURLs", { urls: ["*/api/track*"] });
  await page.goto(`${base}/hobbies/herping/`);
  await page.waitForSelector(".hp-frame.is-in");
  const url = await page.evaluate(() => window.__hp.still());
  writeFileSync(`${name}.png`, Buffer.from(url.split(",")[1], "base64"));
  console.log(`${name}.png`);
}
await browser.close();

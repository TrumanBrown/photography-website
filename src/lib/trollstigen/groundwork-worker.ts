/**
 * Fetches the survey and the ground's textures and works the mountain out
 * (groundwork.ts), away from the page's own thread. It answers twice: the
 * survey as soon as it's laid, then the textures.
 */
import { buffersOf, drawPlan, layGround } from "./groundwork";
import type { Dug } from "./dig";
import road from "./road.json";
import type { Pixels } from "./terrain";

const BASE = `/trollstigen/v${road.v}/`;
const paper = (w: number, h: number) => new OffscreenCanvas(w, h);

async function bitmap(name: string): Promise<ImageBitmap> {
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`${res.status} ${name}`);
  return createImageBitmap(await res.blob(), {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
}
async function pixels(name: string): Promise<Pixels & { d: Uint8Array }> {
  const b = await bitmap(name);
  const [w, h] = [b.width, b.height];
  const x = paper(w, h).getContext("2d", { willReadFrequently: true })!;
  x.drawImage(b, 0, 0);
  b.close();
  const d = x.getImageData(0, 0, w, h).data;
  return { w, h, d: new Uint8Array(d.buffer) };
}

self.onmessage = async (e: MessageEvent<{ lite: boolean }>) => {
  try {
    const rest = Promise.all([
      pixels("ground.webp"),
      pixels("bumps.webp"),
      bitmap("relief.webp"),
    ]);
    // Its failure is reported below, once the survey has had its turn.
    rest.catch(() => {});
    const [near, far, strip] = await Promise.all(
      ["near.webp", "far.webp", "roadside.webp"].map(pixels),
    );
    const laid = layGround(near, far, strip, e.data.lite);
    const plan = drawPlan(paper);
    const [scans, bumps, relief] = await rest;
    const dug: Dug = { laid, plan, far, strip, scans, bumps, relief };
    (self as unknown as Worker).postMessage(dug, [
      ...buffersOf({ laid, plan, far, strip, scans, bumps }),
      relief,
    ]);
  } catch (error) {
    (self as unknown as Worker).postMessage({ failed: String(error) });
  }
};

import type { Groundwork, Plan } from "./groundwork";
import road from "./road.json";
import type { Pixels } from "./terrain";

type Bytes = Pixels & { d: Uint8Array };
/** The mountain worked out, and the pictures it's drawn with. */
export interface Dug {
  laid: Groundwork;
  plan: Plan;
  far: Pixels;
  strip: Pixels;
  scans: Bytes;
  bumps: Bytes;
  relief: ImageBitmap | HTMLImageElement;
}

/**
 * Works the mountain out in a worker, so it can start with the page, under a
 * card's opening scene too. A browser that can't draw in a worker (Safari
 * before 16.4) does it here instead, a little slower.
 */
export function dig(lite: boolean): Promise<Dug> {
  return new Promise<Dug>((done, fail) => {
    if (typeof OffscreenCanvas === "undefined") throw new Error("no canvas");
    const worker = new Worker(
      new URL("./groundwork-worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (e: MessageEvent<Dug | { failed: string }>) => {
      worker.terminate();
      if ("failed" in e.data) fail(new Error(e.data.failed));
      else done(e.data);
    };
    worker.onerror = () => {
      worker.terminate();
      fail(new Error("the worker stopped"));
    };
    worker.postMessage({ lite });
  }).catch(() => digHere(lite));
}

async function digHere(lite: boolean): Promise<Dug> {
  const { drawPlan, layGround } = await import("./groundwork");
  const paper = (w: number, h: number) =>
    Object.assign(document.createElement("canvas"), { width: w, height: h });
  const picture = async (name: string) => {
    const img = new Image();
    img.src = `/trollstigen/v${road.v}/${name}`;
    await img.decode();
    return img;
  };
  const pixels = async (name: string): Promise<Bytes> => {
    const img = await picture(name);
    const [w, h] = [img.naturalWidth, img.naturalHeight];
    const x = paper(w, h).getContext("2d", { willReadFrequently: true })!;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, w, h).data;
    return { w, h, d: new Uint8Array(d.buffer) };
  };
  const [near, far, strip, scans, bumps] = await Promise.all(
    ["near.webp", "far.webp", "roadside.webp", "ground.webp", "bumps.webp"].map(
      pixels,
    ),
  );
  return {
    laid: layGround(near, far, strip, lite),
    plan: drawPlan(paper),
    far,
    strip,
    scans,
    bumps,
    relief: await picture("relief.webp"),
  };
}

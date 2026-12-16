/**
 * Pictures decoded off the main thread. Chromium decodes
 * createImageBitmap(<img>), and a canvas drawImage of a layer it hasn't
 * drawn yet, on the main thread: in Brave on a 2026 laptop that froze the
 * title screen for 172 ms just before the entrance and 104 ms as the moving
 * land took over. From a Blob it decodes on a worker. The layers are already
 * in the HTTP cache (kept a year, with no Vary), so the fetch costs no
 * download.
 */
export async function blobOf(url: string): Promise<Blob> {
  const res = await fetch(url, { cache: "force-cache" });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.blob();
}

/** The picture at `url`, decoded and resized to w × h off the main thread. */
export async function shrunk(
  url: string,
  w: number,
  h: number,
  quality: ResizeQuality = "medium",
): Promise<ImageBitmap> {
  return createImageBitmap(await blobOf(url), {
    resizeWidth: w,
    resizeHeight: h,
    resizeQuality: quality,
  });
}

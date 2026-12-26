/**
 * Fetch the session page and put a copy of its banner <picture> in `into`.
 * Same srcset and sizes as the real one, so the browser picks the same file,
 * and the session page finds it already cached. Resolves once it's decoded.
 */
export async function loadBanner(
  href: string,
  into: HTMLElement,
  before: Node | null,
  signal: AbortSignal,
): Promise<HTMLImageElement | null> {
  const response = await fetch(href, { signal });
  if (!response.ok) return null;
  const doc = new DOMParser().parseFromString(
    await response.text(),
    "text/html",
  );
  const source = doc.querySelector<HTMLImageElement>(".banner-img");
  if (!source || signal.aborted) return null;
  const copy = document.importNode(source.closest("picture") ?? source, true);
  const img =
    copy instanceof HTMLImageElement ? copy : copy.querySelector("img");
  if (!img) return null;
  img.className = "flight-photo";
  img.alt = "";
  // decode() below has it ready before it shows. The opening redraws it at
  // every size, and those frames shouldn't wait on a decode the way the
  // session page's first frame does.
  img.decoding = "async";
  into.insertBefore(copy, before);
  await img.decode();
  return signal.aborted ? null : img;
}

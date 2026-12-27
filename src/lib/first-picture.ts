/**
 * On a phone, the pictures under the first one wait for it. Everything on the
 * page comes over one line at once and the host doesn't take priorities, so on
 * a slow connection a dozen cards nobody can see yet kept the first picture
 * waiting: the archive's lead photo came in after 2.7 s instead of 1.7 s, and
 * the first drawing on Things to try after 3.2 s instead of 1.6 s (2026-12-22).
 *
 * `[data-after-first]` marks what waits. global.css keeps its images out of
 * the layout, which keeps lazy ones from loading, until this lets them go:
 * once the first picture is in, or at the first scroll. The ones on the
 * screen go first and the rest wait for those: together, the three drawings
 * beside the first on Things to try came in after 5 to 6 s (2026-12-26). A
 * page change that lands pictures on cards (landing.ts) is never held up.
 */

/** Long enough for a slow line, short enough that a lost picture holds nothing up. */
const PATIENCE = 2500;

export function loadFirst(pictures: Iterable<HTMLImageElement>): void {
  const held = [...document.querySelectorAll("[data-after-first]")];
  if (!held.length) return;
  const release = (some: Element[]) =>
    some.forEach((el) => el.classList.add("go"));
  const all = () => release(held);
  // The one that shows: a plate has a light and a dark drawing.
  const shows = (img: HTMLImageElement) =>
    getComputedStyle(img).display !== "none";
  let begun = false;
  const go = () => {
    if (begun) return;
    begun = true;
    const seen = held.filter((el) => {
      const { top, bottom } = el.getBoundingClientRect();
      return bottom > 0 && top < window.innerHeight;
    });
    release(seen);
    const coming = seen
      .flatMap((el) => [...el.querySelectorAll("img")])
      .filter((img) => shows(img) && !img.complete);
    void Promise.all(coming.map(settled)).then(all);
    window.setTimeout(all, PATIENCE);
  };
  const first = [...pictures].find(shows);
  window.addEventListener("scroll", all, { once: true, passive: true });
  if (!first || first.complete) {
    go();
    return;
  }
  void settled(first).then(go);
  window.setTimeout(go, PATIENCE);
}

/** Resolves once a picture is in, or isn't coming. */
const settled = (img: HTMLImageElement) =>
  new Promise<void>((done) => {
    img.addEventListener("load", () => done(), { once: true });
    img.addEventListener("error", () => done(), { once: true });
  });

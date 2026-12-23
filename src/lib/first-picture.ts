/**
 * On a phone, the pictures under the first one wait for it. Everything on the
 * page comes over one line at once and the host doesn't take priorities, so on
 * a slow connection a dozen cards nobody can see yet kept the first picture
 * waiting: the archive's lead photo came in after 2.7 s instead of 1.7 s, and
 * the first drawing on Things to try after 3.2 s instead of 1.6 s (2026-12-22).
 *
 * `[data-after-first]` marks what waits. global.css keeps its images out of
 * the layout, which keeps lazy ones from loading, until this lets them go:
 * once the first picture is in, or at the first scroll. A page change that
 * lands pictures on cards (landing.ts) is never held up.
 */

/** Long enough for a slow line, short enough that a lost picture holds nothing up. */
const PATIENCE = 2500;

export function loadFirst(pictures: Iterable<HTMLImageElement>): void {
  const held = document.querySelectorAll("[data-after-first]");
  if (!held.length) return;
  const go = () => held.forEach((el) => el.classList.add("go"));
  // The one that shows: a plate has a light and a dark drawing.
  const first = [...pictures].find(
    (img) => getComputedStyle(img).display !== "none",
  );
  if (!first || first.complete) {
    go();
    return;
  }
  first.addEventListener("load", go, { once: true });
  first.addEventListener("error", go, { once: true });
  window.addEventListener("scroll", go, { once: true, passive: true });
  window.setTimeout(go, PATIENCE);
}

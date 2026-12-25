/**
 * The Crabs page goes sideways. Scrolling down it carries the photos past from
 * right to left, two to a column, and at the last one the page goes on down as
 * usual. It's the page's own scroll that moves them, so a wheel, a thumb, the
 * keys and the scrollbar all do what they always do.
 *
 * With reduced motion, or before this has run, the photos are a plain grid.
 */
import { prefersReducedMotion, setHair } from "./motion";

/** How far along the strip is, given where the track's top is on screen. */
export function sidewaysAt(top: number, span: number): number {
  return Math.min(Math.max(-top, 0), Math.max(span, 0));
}

/** How far to scroll so an item from `left` to `right` is in the middle. */
export function sidewaysTo(
  left: number,
  right: number,
  width: number,
  span: number,
): number {
  return Math.min(Math.max((left + right - width) / 2, 0), Math.max(span, 0));
}

export function initSideways(track: HTMLElement): void {
  const strip = track.querySelector<HTMLElement>("[data-side-strip]");
  const view = track.querySelector<HTMLElement>("[data-side-view]");
  const bar = track.querySelector<HTMLElement>("[data-side-bar]");
  if (!strip || !view || prefersReducedMotion()) return;
  track.classList.add("is-sideways");

  let span = 0;
  let waiting = false;
  const place = () => {
    waiting = false;
    const x = sidewaysAt(track.getBoundingClientRect().top, span);
    strip.style.transform = `translate3d(${-x}px, 0, 0)`;
    if (bar) setHair(bar, span ? x / span : 1);
  };
  const measure = () => {
    span = Math.max(0, strip.scrollWidth - view.clientWidth);
    track.style.height = `${view.offsetHeight + span}px`;
    place();
  };
  const soon = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(place);
  };
  window.addEventListener("scroll", soon, { passive: true });
  new ResizeObserver(measure).observe(view);
  measure();

  // Tab reaches a photo that's off to the side: bring the page to it.
  strip.addEventListener("focusin", (event) => {
    const item = (event.target as HTMLElement).closest<HTMLElement>("li");
    if (!item?.matches(":focus-within")) return;
    view.scrollLeft = 0;
    const box = item.getBoundingClientRect();
    const own = strip.getBoundingClientRect();
    if (box.left >= 0 && box.right <= view.clientWidth) return;
    const to = sidewaysTo(
      box.left - own.left,
      box.right - own.left,
      view.clientWidth,
      span,
    );
    window.scrollTo(0, window.scrollY + track.getBoundingClientRect().top + to);
  });
}

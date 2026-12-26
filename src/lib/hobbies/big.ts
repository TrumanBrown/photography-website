/**
 * A hobby's picture at the size of the window. Every scene sits in a `.big`
 * box (src/styles/big.css), which grows past the text on a wide screen, and
 * this gives it a key that fills the screen with it.
 *
 * It's the page that goes full screen and the box that covers it, so whatever
 * the toy opens on top (an animal's card, a photo) still shows. Where a
 * browser has no full screen, an iPhone for one, the box covers the page all
 * the same. The toys watch their own size, so nothing here knows about them.
 */
const ICON = {
  open: "M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5",
  close: "M6 1v5H1M15 6h-5V1M10 15v-5h5M1 10h5v5",
};

export function initBig(root: ParentNode = document): void {
  for (const box of root.querySelectorAll<HTMLElement>(".big")) setUp(box);
}

function setUp(box: HTMLElement): void {
  const page = document.documentElement;
  const key = document.createElement("button");
  key.type = "button";
  key.className = "big-key";
  key.innerHTML = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;
  const path = key.querySelector("path")!;
  let on = false;

  function show(next: boolean): void {
    on = next;
    box.classList.toggle("is-big", on);
    page.classList.toggle("has-big", on);
    path.setAttribute("d", on ? ICON.close : ICON.open);
    const name = on ? "Leave full screen" : "Full screen";
    key.setAttribute("aria-label", name);
    key.title = name;
  }
  key.addEventListener("click", () => {
    const next = !on;
    // Covering the page first means it's already its full size when the
    // browser's own bars go.
    show(next);
    if (next) void page.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen();
  });
  document.addEventListener("fullscreenchange", () => {
    if (on && !document.fullscreenElement) show(false);
  });
  // Before the toy hears it: on a fishing bank Escape also means the map. A
  // card or a photo on top closes first.
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        e.key !== "Escape" ||
        !on ||
        document.querySelector(".is-open, .pswp--open, dialog[open]")
      )
        return;
      e.stopImmediatePropagation();
      key.click();
    },
    true,
  );
  // Back to the map puts the bank away, and its box with it.
  new ResizeObserver(() => {
    if (on && !box.offsetWidth) key.click();
  }).observe(box);
  show(false);
  box.append(key);
}

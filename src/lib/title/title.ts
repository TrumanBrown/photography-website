/**
 * The title screen at `/`: Truman's name in pixel letters in the sky of the
 * tarn photo, with the summit rising into the gap between "Truman" and
 * "Brown", glass keys for the three ways in (Photographs, Things to try,
 * About me) and three small ones (Write to me, LinkedIn, GitHub).
 *
 * The page under it is About me (AboutSheet.astro), over the same photo.
 * About me opens it at /#about, on the same page: the title screen steps
 * aside for it and Back brings it back. /#projects and an old /#weekdays
 * open it too. Photographs and Things to try leave
 * for their pages with the site's page change. A press grows the key's glass
 * over the screen first, the way a door opens in a game menu.
 *
 * Built from the welcome mocks (round 4, C), approved 2026-11-20.
 */
import { ampOf, APEX, clamp, HIM, TOP_AT, type Geo, type Want } from "./frame";
import {
  BASE,
  fitName,
  fontPixel,
  JERSEY_100,
  planName,
  shapeOf,
  snap,
  snapFloor,
  WORD_GAP,
  type Fit,
  type Metrics,
  type Shape,
} from "./fit";
import { adapt, lens, prepareLum } from "./glass";
import { createMenu, follow } from "./menu";
import { initInfo } from "./info";
import { createEagle } from "./eagle";
import { createScene } from "./scene";

const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
/** How long the page may be blue before the name and keys stop waiting for
    the photo, in ms from the start of the visit. */
const PATIENCE = 1500;
const ABOUT = "#about";
/** The addresses that show About me instead of the title screen. */
const under = (): boolean => /^#(about|projects|weekdays)$/.test(location.hash);

/**
 * The key landing.ts reads its arrival note from (LANDING_KEY there; a test
 * keeps the two the same). Copied rather than imported: this script places
 * the photo, so it imports nothing from outside src/lib/title/ and starts
 * the moment it arrives, instead of after open.ts and the globe code.
 */
export const ARRIVAL_KEY = "globe-landing";

const prefersReducedMotion = (): boolean =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Whether frames come at the screen's own pace again, from the times of the
 * frames since a wait began: two in a row after at least four, or 700 ms in
 * any case. The browser runs a frame or two ahead of the GPU, so counting
 * frames alone passes while it's still compiling shaders for something drawn
 * for the first time, and the long frame then lands on whatever moves next.
 */
export function paced(times: number[], cap = 700): boolean {
  const n = times.length;
  if (n && times[n - 1] - times[0] > cap) return true;
  if (n < 4) return false;
  let fastest = Infinity;
  for (let i = 1; i < n; i++)
    fastest = Math.min(fastest, times[i] - times[i - 1]);
  const ok = (i: number) => times[i] - times[i - 1] < fastest * 1.6 + 2;
  return ok(n - 1) && ok(n - 2);
}

/** Waits for paced frames (see paced). */
function settle(): Promise<void> {
  return new Promise((resolve) => {
    const times: number[] = [];
    const step = (now: number) => {
      times.push(now);
      if (paced(times)) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/**
 * Leave for another page with the site's plain page change (open.ts): both
 * pages opt in to a cross-document view transition for this one navigation,
 * and the note tells the next page to fade and rise into place.
 */
function leaveForPage(href: string): void {
  const optIn = document.createElement("style");
  optIn.textContent = "@view-transition { navigation: auto; }";
  document.head.append(optIn);
  window.addEventListener("pagehide", () => optIn.remove(), { once: true });
  try {
    sessionStorage.setItem(
      ARRIVAL_KEY,
      JSON.stringify({
        path: new URL(href, location.href).pathname,
        at: Date.now(),
        kind: "page",
      }),
    );
  } catch {
    // Private mode can refuse storage; the page just loads normally.
  }
  window.location.assign(href);
}

export function initTitle(): void {
  const found = document.getElementById("title-screen");
  if (!found) return;
  const html = document.documentElement;
  html.classList.add("title-ready");
  if (!under()) {
    boot(found);
    return;
  }
  // Opened on About me: nothing of the title screen is set up, or
  // downloaded, until the visitor comes back to it.
  html.classList.remove("title-on");
  const wake = () => {
    if (under()) return;
    window.removeEventListener("hashchange", wake);
    window.removeEventListener("popstate", wake);
    boot(found);
  };
  window.addEventListener("hashchange", wake);
  window.addEventListener("popstate", wake);
}

/**
 * Fetch a page a key opens ahead of the press (a <link rel="prefetch">, which
 * the browser keeps for the navigation), so the door doesn't hold its glass
 * while the page comes over the network. Not for About me, which is this
 * page, nor when the visitor has asked to save data.
 */
const fetchedAhead = new Set<string>();
function fetchAhead(el: HTMLElement): void {
  if (!(el instanceof HTMLAnchorElement)) return;
  const url = new URL(el.href, location.href);
  if (url.origin !== location.origin || url.pathname === location.pathname)
    return;
  if (fetchedAhead.has(url.pathname)) return;
  const saving = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection?.saveData;
  if (saving) return;
  fetchedAhead.add(url.pathname);
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.as = "document";
  link.href = url.pathname;
  document.head.append(link);
}

function boot(root: HTMLElement): void {
  const html = document.documentElement;
  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const nameEl = $<HTMLElement>(".t-name");
  const menu = $<HTMLElement>(".t-menu");
  const keysBox = $<HTMLElement>(".t-keys");
  const smallsBox = $<HTMLElement>(".t-smalls");
  const frameEl = $<HTMLElement>(".t-frame");
  const cursor = $<HTMLElement>(".t-cursor");
  const chips = $<HTMLElement>(".t-chips");
  const pauseBtn = $<HTMLButtonElement>(".t-pause");
  const tiltBtn = $<HTMLButtonElement>(".t-tilt");
  const ui = $<HTMLElement>(".t-ui");
  const items = [...root.querySelectorAll<HTMLElement>("[data-key]")];
  const mainKeys = items.filter((el) => el.classList.contains("t-key"));
  const drawer = document.getElementById("contact-drawer");
  const drawerOpen = () => Boolean(drawer?.classList.contains("on"));
  const reduced = prefersReducedMotion();

  let on = !under();
  html.classList.toggle("title-on", on);

  /* The photo and the land above the name have their sources in data-
     attributes; the inline script in TitleScreen.astro sets them while the
     page parses unless it opened on About me. This catches that case. */
  function loadPictures(): void {
    for (const el of root.querySelectorAll<
      HTMLImageElement | HTMLSourceElement
    >("[data-srcset]")) {
      if (!el.getAttribute("srcset")) el.srcset = el.dataset.srcset ?? "";
      const src = el.dataset.src;
      if (src && el instanceof HTMLImageElement && !el.getAttribute("src"))
        el.src = src;
    }
  }
  if (on) loadPictures();

  /* ---------- The name in the sky, the summit in its gap ---------- */

  let metrics: Metrics = JERSEY_100;
  let shape: Shape = shapeOf(metrics);
  let edge = 24;
  let menuW = 400;
  let uiK = 1;
  let plan = { size: 164 };
  /** True while the first layout runs, just before the entrance. */
  let firstLayout = false;
  /** The name and the keys are up already, before the photo (see early). */
  let up = false;
  const dpr = () => window.devicePixelRatio || 1;

  function framePhoto(g: Geo, w0: number, h0: number): Want {
    const phone = g.vw < 700;
    root.classList.toggle("phone", phone);
    const A = ampOf(g.vw, g.vh);
    if (g.kind === "tall") {
      // One line across a phone, its gap over the summit: the photo slides
      // sideways to put the summit there. He stands clear above the menu: on
      // a short phone the photo zooms in a little and rises until his feet
      // are 16 px over the menu's top, but never so high that the name loses
      // its sky over the summit.
      const m = 14;
      const size = snapFloor((g.vw - 2 * m) / shape.nameW, dpr());
      const bw = g.fr.box[2] - g.fr.box[0];
      menu.style.setProperty("--k", "1");
      const menuTop = g.vh - (menu.offsetHeight || 260) - 16;
      const feet = HIM[3];
      const z = clamp(
        (g.vh + 0.6 * A - menuTop + 16) / ((1 - feet) * h0),
        1,
        1.4,
      );
      const h = z * h0;
      const w = z * w0;
      let y = Math.max(
        g.vh + 0.6 * A - h,
        Math.min(-0.6 * A, menuTop - 16 - feet * h),
      );
      y = Math.max(y, Math.min(-0.6 * A, 92 - APEX.y * h));
      const p = planName(shape, w / bw, h, g.vw - 2 * m);
      const left = (g.vw - shape.nameW * size) / 2;
      plan = { size };
      return {
        zoom: z,
        x: left + shape.gapC * size - ((p.cx - g.fr.box[0]) / bw) * w,
        y,
      };
    }
    edge = Math.round(clamp(g.vw * 0.05, 24, 96));
    // The menu grows on big screens, so it keeps its weight beside a big name.
    uiK = clamp(Math.min(g.vw / 1440, g.vh / 900), 1, 1.3);
    menu.style.setProperty("--k", uiK.toFixed(3));
    menuW = Math.min(400 * uiK, g.vw - 2 * edge);
    const pl = planName(shape, w0, h0, g.vw - 2 * edge, 0.185 * g.vh);
    plan = { size: pl.size };
    // Past about 2.9:1 the photo itself is centred, so its soft edges are
    // even, and the name follows the summit. Otherwise the name is centred.
    if (g.kind === "wide") return { x: (g.vw - w0) / 2, y: -TOP_AT * h0 };
    const want = g.vw / 2 - (shape.nameW / 2 - shape.gapC) * pl.size;
    return { x: want - pl.cx * w0, y: -TOP_AT * h0 };
  }

  const scene = createScene(
    {
      root,
      world: $(".t-world"),
      photo: $(".t-photo"),
      me: $(".t-front"),
      sky: $(".t-sky"),
      him: $(".t-him"),
      plane: $(".t-plane"),
      plate: $(".t-plate"),
      bird: $(".t-bird"),
    },
    { reduced, active: on, frame: framePhoto },
  );

  function measure(): void {
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return;
    c.font = "400 100px 'Jersey 25'";
    const T = c.measureText("Truman");
    const B = c.measureText("Brown");
    const m: Metrics = {
      trumanInkR: T.actualBoundingBoxRight,
      brownAt: c.measureText("Truman ").width,
      brownInkL: -B.actualBoundingBoxLeft,
      brownInkR: B.actualBoundingBoxRight,
      all: c.measureText("Truman Brown").width,
    };
    // Only if the real font drew it (a fallback font is wider).
    if (Math.abs(m.all - 561) < 12) {
      metrics = m;
      shape = shapeOf(metrics);
    }
  }

  function setName(f: Fit): void {
    nameEl.style.fontSize = `${f.size}px`;
    nameEl.style.setProperty("--fp", `${fontPixel(f.size, dpr())}px`);
    nameEl.style.wordSpacing = `${WORD_GAP}em`;
    nameEl.style.left = `${f.left.toFixed(1)}px`;
    nameEl.style.top = `${(f.base - BASE * f.size).toFixed(1)}px`;
  }

  function layoutDesk(g: Geo): void {
    const f = fitName(shape, {
      spans: scene.spans,
      apex: g.apex,
      vw: g.vw,
      dpr: dpr(),
      size: snap(plan.size, dpr()),
      room: g.vw - 2 * edge,
    });
    setName(f);
    // The menu shares the name's left edge and sits 6% above the bottom,
    // unless that would cover him: then it moves toward the left edge, and
    // if even that's too close, its keys get a little smaller (never under
    // 0.82).
    const clearX = scene.pt(HIM[0], HIM[1]).x - 40;
    let left = Math.max(edge * 0.75, f.left);
    let k = uiK;
    let w = menuW;
    if (left + w > clearX) {
      left = Math.max(edge * 0.75, Math.min(left, clearX - w));
      if (left + w > clearX) {
        k = clamp((uiK * (clearX - left)) / w, 0.82, uiK);
        w = Math.min(w, (w * k) / uiK);
      }
    }
    menu.style.setProperty("--k", k.toFixed(3));
    menu.style.width = `${Math.round(w)}px`;
    menu.style.left = `${Math.round(left)}px`;
    menu.style.right = "";
    const mh = menu.offsetHeight;
    const top = Math.max(
      f.base + 56,
      g.vh - mh - Math.max(40, Math.round(g.vh * 0.06)),
    );
    menu.style.top = `${Math.round(top)}px`;
  }

  function layoutPhone(g: Geo): void {
    const m = 14;
    const f = fitName(shape, {
      spans: scene.spans,
      apex: g.apex,
      vw: g.vw,
      dpr: dpr(),
      size: plan.size,
      room: g.vw - 2 * m,
    });
    setName(f);
    // Across the bottom, on a phone or a tall tablet.
    menu.style.width = "auto";
    menu.style.left = "16px";
    menu.style.right = "16px";
    menu.style.top = `${Math.round(g.vh - menu.offsetHeight - 16)}px`;
  }

  function place(g: Geo): void {
    if (g.kind === "tall") layoutPhone(g);
    else layoutDesk(g);
    // Over the grass and the tarn a phone's keys sit on busy ground: a little
    // more tint there (Apple suggests dimming glass over busy content).
    adapt(scene.photo, g, items, {
      min: g.kind === "tall" ? 0.3 : 0.14,
      max: 0.72,
    });
    // The bend at the glass's edges is a finishing touch. The first time, it's
    // drawn before the entrance (and warmed up with it, see warm); after a
    // resize, once the page is idle.
    const bend = () => {
      for (const el of items) lens(el, reduced);
    };
    if (firstLayout) bend();
    else if (!started) return;
    else if (typeof requestIdleCallback === "function")
      requestIdleCallback(bend, { timeout: 1500 });
    else setTimeout(bend, 600);
    if (nav.sel >= 0) moveSel(nav.sel, true);
  }

  /* ---------- The frame and the cursor that spring between keys ---------- */

  const frameF = follow(frameEl, {
    k: 520,
    c: 38,
    stretch: 0.0011,
    reduced: prefersReducedMotion,
  });
  const curF = follow(cursor, {
    k: 600,
    c: 40,
    stretch: 0,
    reduced: prefersReducedMotion,
  });
  function rel(el: HTMLElement): {
    x: number;
    y: number;
    w: number;
    h: number;
  } {
    const m = menu.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - m.left, y: r.top - m.top, w: r.width, h: r.height };
  }
  function moveSel(i: number, instant: boolean): void {
    const el = items[i];
    const r = rel(el);
    frameF.to({ x: r.x - 4, y: r.y - 4, w: r.w + 8, h: r.h + 8 }, instant);
    if (mainKeys.includes(el)) {
      cursor.style.visibility = "";
      const k = root.classList.contains("phone")
        ? 1
        : parseFloat(menu.style.getPropertyValue("--k")) || uiK;
      curF.to(
        { x: r.x + 14 * k, y: r.y + r.h / 2 - 10 * k, w: 12 * k, h: 20 * k },
        instant,
      );
    } else cursor.style.visibility = "hidden";
  }

  /* ---------- Doors ---------- */

  interface Door {
    item: HTMLElement;
    anims: Animation[];
    sheet: HTMLElement | null;
    keys: boolean;
  }
  let opening = false;
  let door: Door | null = null;

  function sheetAt(r: DOMRect, radius: number): string {
    const vw = innerWidth;
    const vh = innerHeight;
    return `inset(${r.top.toFixed(1)}px ${(vw - r.right).toFixed(1)}px ${(vh - r.bottom).toFixed(1)}px ${r.left.toFixed(1)}px round ${radius}px)`;
  }
  function makeSheet(): HTMLElement {
    const sheet = document.createElement("div");
    sheet.className = "title-sheet";
    sheet.setAttribute("aria-hidden", "true");
    document.body.append(sheet);
    return sheet;
  }

  /**
   * The pressed key's glass grows to fill the screen while the scene pushes
   * in toward the summit and the keys fade, then `go` runs (about 300 ms to
   * cover). Rapid presses: one door at a time.
   */
  function openDoor(
    item: HTMLElement,
    keys: boolean,
    go: () => void,
    covered = false,
  ): void {
    if (opening) return;
    if (reduced) {
      go();
      return;
    }
    opening = true;
    scene.freeze(true);
    const r = item.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(item).borderTopLeftRadius) || 0;
    const sheet = makeSheet();
    const anims = [
      sheet.animate(
        [
          { clipPath: sheetAt(r, radius) },
          { clipPath: "inset(0px 0px 0px 0px round 0px)" },
        ],
        { duration: 320, easing: EASE, fill: "forwards" },
      ),
      scene.world.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.07)" }],
        {
          duration: 420,
          easing: EASE,
          fill: "forwards",
        },
      ),
      // Each piece on its own, as in the entrance: fading the box around the
      // glass would cut its blur off from the photo and the frost would drop.
      ...[
        ...ui.querySelectorAll<HTMLElement>(".t-glass, .t-frame, .t-cursor"),
      ].map((el) =>
        el.animate([{ opacity: 0 }], {
          duration: 140,
          easing: "linear",
          fill: "forwards",
        }),
      ),
    ];
    door = { item, anims, sheet, keys };
    if (!covered) {
      window.setTimeout(() => {
        opening = false;
        go();
      }, 280);
      return;
    }
    // Showing a page under the glass lays it out, which holds the main thread
    // for a moment, so it waits until the glass covers the screen and the
    // push-in under it is finished: the stall lands on a still frame.
    void anims[0].finished
      .catch(() => undefined)
      .then(() => {
        anims[1].finish();
        opening = false;
        go();
      });
  }

  /** Back from a door: the glass shrinks back into its key and the scene settles. */
  function closeDoor(instant = false): void {
    const d = door;
    door = null;
    if (!d) return;
    const done = () => {
      for (const a of d.anims) a.cancel();
      d.sheet?.remove();
      scene.freeze(false);
      if (d.keys) d.item.focus({ preventScroll: true });
      nav.back();
    };
    if (instant || reduced) {
      done();
      return;
    }
    if (!d.sheet) {
      // About me's sheet faded once the page showed; bring a full one back.
      d.sheet = makeSheet();
      const r = d.item.getBoundingClientRect();
      const radius =
        parseFloat(getComputedStyle(d.item).borderTopLeftRadius) || 0;
      d.anims.push(
        d.sheet.animate(
          [
            { clipPath: sheetAt(r, radius) },
            { clipPath: "inset(0px 0px 0px 0px round 0px)" },
          ],
          { duration: 320, easing: EASE, fill: "forwards" },
        ),
      );
    }
    for (const a of d.anims) a.reverse();
    window.setTimeout(done, 340);
  }

  /** Into About me, under the glass, which then fades to show it. */
  function goAbout(): void {
    setOn(false);
    location.hash = ABOUT;
    document.getElementById("main")?.focus({ preventScroll: true });
    const sheet = door?.sheet;
    if (!sheet || !door) return;
    door.sheet = null;
    // About me's panels rise in as it shows (AboutSheet.astro). Under the
    // glass they'd play through the page's first paint and stutter, so they
    // wait at their first frame and rise as the glass clears.
    const about = document.querySelector<HTMLElement>("[data-about]");
    const rises = about
      ? document.getAnimations().filter((a) => {
          const t = (a.effect as KeyframeEffect | null)?.target;
          return t instanceof Element && about.contains(t);
        })
      : [];
    for (const a of rises) a.pause();
    // About me paints for the first time under the glass: its photo decodes
    // and Chromium compiles shaders for its own glass panels. The fade waits
    // for both (at most 600 ms), so the stalls land on the still, frosted
    // frame instead of in the fade.
    const aboutPhoto =
      document.querySelector<HTMLImageElement>("[data-about-photo]");
    const decodedPhoto = aboutPhoto
      ? aboutPhoto.decode().catch(() => undefined)
      : Promise.resolve();
    const cap = new Promise((r) => window.setTimeout(r, 600));
    void Promise.race([
      Promise.all([decodedPhoto, settle()]).then(settle),
      cap,
    ]).then(() => {
      for (const a of rises) a.play();
      const fade = sheet.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 200,
        easing: "linear",
        fill: "forwards",
      });
      fade.onfinish = () => sheet.remove();
    });
  }

  /* The door's glass is drawn once at 1% after the title screen has settled,
     growing as a real door does. It blurs more than the keys do, and the
     first time Chromium draws it it compiles shaders for it: 150 to 230 ms
     in Brave on a 2026 laptop, most of the door's 320 ms. */
  function rehearseDoor(): Promise<void> {
    if (reduced || opening || door || !on) return Promise.resolve();
    const sheet = makeSheet();
    sheet.style.opacity = "0.01";
    // scripts/motion-check.mjs doesn't count what's only drawn to warm the GPU.
    sheet.dataset.rehearsal = "";
    const r = mainKeys[0]?.getBoundingClientRect();
    const grow = sheet.animate(
      [
        { clipPath: r ? sheetAt(r, 10) : "inset(45% round 10px)" },
        { clipPath: "inset(0px 0px 0px 0px round 0px)" },
      ],
      { duration: 320, easing: EASE },
    );
    return grow.finished
      .catch(() => undefined)
      .then(settle)
      .then(() => sheet.remove());
  }

  function openPage(item: HTMLElement, href: string, keys: boolean): void {
    openDoor(item, keys, () => {
      if (reduced) window.location.assign(href);
      else leaveForPage(href);
    });
  }

  // Back from another page: the browser may bring this one back as it was,
  // glass and all.
  window.addEventListener("pageshow", (e: PageTransitionEvent) => {
    if (e.persisted) closeDoor();
  });

  /* ---------- The menu ---------- */

  // A key pointed at, focused or pressed fetches its page at once, in case
  // that comes before the screen has settled.
  for (const el of mainKeys)
    for (const type of ["pointerenter", "focus", "pointerdown"])
      el.addEventListener(type, () => fetchAhead(el), { passive: true });

  let bobTimer = 0;
  const nav = createMenu({
    items,
    boxes: [keysBox, smallsBox],
    live: () => on && !drawerOpen(),
    busy: () => opening || door !== null || drawerOpen(),
    onSelect(i, prev, how) {
      menu.classList.add("has-sel");
      moveSel(i, prev < 0 || how === "init");
      if (!reduced && mainKeys.includes(items[i])) {
        cursor.classList.remove("bob");
        window.clearTimeout(bobTimer);
        bobTimer = window.setTimeout(() => cursor.classList.add("bob"), 260);
      }
    },
    onClear() {
      menu.classList.remove("has-sel");
      window.clearTimeout(bobTimer);
      cursor.classList.remove("bob");
    },
    onOpen(i, e) {
      const el = items[i];
      const key = el.dataset.key;
      // LinkedIn and GitHub open as links, Write to me as its drawer.
      if (key !== "photographs" && key !== "things" && key !== "about")
        return false;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
        return false;
      const keys = e.detail === 0;
      if (key === "about") openDoor(el, keys, goAbout, true);
      else openPage(el, (el as HTMLAnchorElement).href, keys);
      return true;
    },
  });

  /* ---------- The "i": this photo in its session ---------- */

  const infoBtn = root.querySelector<HTMLButtonElement>(".t-info");
  const infoCard = root.querySelector<HTMLElement>(".t-info-card");
  const info =
    infoBtn && infoCard
      ? initInfo(infoBtn, infoCard, {
          reduced: prefersReducedMotion,
          onPlace: (card) =>
            adapt(scene.photo, scene.geo, [card], { min: 0.46, max: 0.82 }),
        })
      : null;
  const photoLink = infoCard?.querySelector<HTMLAnchorElement>("a");
  photoLink?.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
      return;
    e.preventDefault();
    const keys = e.detail === 0;
    info?.hide(true);
    openPage(infoBtn ?? photoLink, photoLink.href, keys);
  });

  /* ---------- The eagle, Pause and Tilt ---------- */

  /** Resolves once the title screen has finished setting up (see start). */
  const settled = (() => {
    let resolve = (): void => {};
    const promise = new Promise<void>((r) => (resolve = r));
    return { promise, resolve };
  })();

  const eagle = reduced
    ? null
    : createEagle(scene, {
        // Half a font pixel of the name, the step the name itself snaps to.
        unit: () =>
          Math.max(
            1.5,
            (parseFloat(nameEl.style.getPropertyValue("--fp")) || 6) / 2,
          ),
        name: nameEl,
        topControls: () =>
          [...chips.querySelectorAll<HTMLElement>("button")].filter(
            (el) => !el.hidden,
          ),
        first: 2600,
        every: 32000,
        settled: settled.promise,
      });
  if (eagle) {
    pauseBtn.hidden = false;
    pauseBtn.addEventListener("click", () => {
      if (eagle.paused) {
        eagle.play();
        pauseBtn.textContent = "Pause";
      } else {
        eagle.pause();
        pauseBtn.textContent = "Play";
      }
    });
  }
  if (scene.tilt.ask) {
    tiltBtn.hidden = false;
    tiltBtn.addEventListener("click", () => {
      void scene.tilt.request().then((ok) => {
        if (ok) tiltBtn.hidden = true;
      });
    });
  }
  scene.onTilt = () => {
    tiltBtn.hidden = true;
  };

  /* ---------- On and off: the title screen, or the page under it ---------- */

  function setOn(next: boolean): void {
    if (next === on) return;
    on = next;
    html.classList.toggle("title-on", on);
    scene.setActive(on);
    if (on) {
      loadPictures();
      eagle?.wake();
      void start();
    } else {
      eagle?.rest();
      info?.hide(true);
      nav.clear();
    }
  }
  function sync(): void {
    const want = !under();
    if (want === on) return;
    setOn(want);
    if (want) closeDoor();
    else closeDoor(true);
  }
  window.addEventListener("hashchange", sync);
  window.addEventListener("popstate", sync);

  // Once "Write to me" closes, the key it came from rests unless the mouse is on it.
  if (drawer) {
    let wasOpen = false;
    new MutationObserver(() => {
      const open = drawerOpen();
      if (wasOpen && !open) requestAnimationFrame(() => nav.back());
      wasOpen = open;
    }).observe(drawer, { attributes: true, attributeFilter: ["class"] });
  }

  /* ---------- The entrance: the name rises from behind the summit ---------- */

  /* Everything the entrance shows is drawn once at 1% opacity first. The
     first time Chromium draws the glass (its blur, saturation, bend and rim)
     and the name, it compiles shaders for them, which held the entrance's
     first frame for a quarter of a second in Brave on a 2026 laptop. */
  function warm(): Promise<void> {
    if (reduced || up) return Promise.resolve();
    root.classList.add("warm");
    root.dataset.rehearsal = "";
    // The selection's frame and cursor too: a tap selects a key and opens its
    // door in the same frame, and drawing their glow and shadow for the first
    // time then held that frame for about 40 ms.
    if (nav.sel < 0) {
      menu.classList.add("has-sel");
      moveSel(0, true);
    }
    return settle();
  }

  /**
   * On a slow line the photo takes seconds, and nothing about the name or the
   * keys needs it: the frame's shape is known. So once the fonts are in they
   * go up where they belong, and the photo fills in behind them.
   */
  function early(): void {
    if (started || up || !on) return;
    const shown = getComputedStyle(ui).visibility === "visible";
    up = true;
    measure();
    scene.layout();
    root.classList.remove("wait");
    root.classList.add("early");
    if (reduced || shown) return;
    for (const el of [
      nameEl,
      ...items,
      ...chips.querySelectorAll<HTMLElement>(".t-chip"),
    ])
      el.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 220,
        easing: "linear",
        fill: "backwards",
      });
  }

  function enter(): Animation[] {
    root.classList.remove("wait", "warm", "early");
    delete root.dataset.rehearsal;
    if (nav.sel < 0) menu.classList.remove("has-sel");
    // A slow line: they're up already, or past the stylesheet's own fallback.
    if (reduced || up || performance.now() > 3000) return [];
    const spring =
      getComputedStyle(root).getPropertyValue("--spring").trim() || "ease-out";
    const anims: Animation[] = [];
    const rise = (
      el: HTMLElement,
      kf: Keyframe[],
      o: KeyframeAnimationOptions,
    ) => anims.push(el.animate(kf, { fill: "backwards", ...o }));
    // From half a letter lower, so it comes up from behind the summit and the
    // far ridges (the land is in front of it) as it fades in.
    rise(
      nameEl,
      [
        { transform: "translateY(0.5em)", opacity: 0 },
        { opacity: 1, offset: 0.4 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    mainKeys.forEach((el, j) =>
      rise(
        el,
        [
          { transform: "translateY(18px)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 460, delay: 160 + j * 45, easing: spring },
      ),
    );
    // Each glass piece fades on its own: a fading box around them would cut
    // their blur off from the photo until it finished, and the frost would
    // pop in at the end.
    for (const el of smallsBox.querySelectorAll<HTMLElement>(".t-small"))
      rise(el, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 220,
        delay: 330,
        easing: "linear",
      });
    for (const el of chips.querySelectorAll<HTMLElement>(".t-chip"))
      if (!el.hidden)
        rise(el, [{ opacity: 0 }, { opacity: 1 }], {
          duration: 200,
          delay: 500,
          easing: "linear",
        });
    return anims;
  }

  scene.onLayout(place);
  /* Once the photo, the land over the name and the pixel fonts are in, the
     name is measured and fitted and the entrance plays, the first time the
     title screen is up. Opened on About me, none of it loads until then. */
  let fonts: Promise<unknown> | null = null;
  let started = false;
  async function start(): Promise<void> {
    fonts ??= Promise.all([
      document.fonts.load("100px 'Jersey 25'"),
      document.fonts.load("30px 'Jersey 15'"),
    ]).catch(() => undefined);
    const waited = performance.now();
    void fonts.then(() =>
      window.setTimeout(
        early,
        Math.max(0, Math.max(PATIENCE, waited + 400) - performance.now()),
      ),
    );
    await Promise.all([scene.ready, fonts]);
    await Promise.all([scene.prepare(), prepareLum(scene.photo, scene.geo)]);
    if (started || !on) return;
    started = true;
    measure();
    firstLayout = true;
    scene.layout();
    firstLayout = false;
    await warm();
    requestAnimationFrame(() => {
      const anims = enter();
      // In turn, while nothing moves: the moving land once the entrance is
      // over (making it takes the GPU a frame or two), then the door's glass,
      // and only then is the eagle free to fly. Each compiles shaders on the
      // GPU, which would hitch anything moving at the time.
      void Promise.all(anims.map((a) => a.finished.catch(() => undefined)))
        .then(() => scene.plate())
        .then(
          () =>
            new Promise<void>((resolve) => {
              if (typeof requestIdleCallback === "function")
                requestIdleCallback(() => resolve(), { timeout: 600 });
              else window.setTimeout(resolve, 100);
            }),
        )
        .then(rehearseDoor)
        .then(() => {
          settled.resolve();
          for (const el of mainKeys) fetchAhead(el);
        });
    });
  }
  if (on) {
    // Where everything goes doesn't wait for the photo.
    scene.layout();
    void start();
  }
}

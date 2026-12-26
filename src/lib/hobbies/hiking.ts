/**
 * The hiking page's toy: pick one of my hikes and a small hiker walks its
 * real trail past the photos I took on it, with the real view behind him,
 * and at the end it makes a postcard.
 *
 * Every layer is drawn once per hike and theme (hiking-scene.ts) and then
 * only slides: the walk moves transforms and nothing is painted while he
 * walks, or at all while he stands still. The ground is painted in short
 * slices, the part you can see first.
 *
 * Each photo waits in the tray under the picture once he's passed it. The
 * tray is the page's lightbox gallery, so a photo opens at full resolution.
 */
import { canvasFontReady } from "../canvas-font";
import { covered, whenUncovered } from "../covered";
import { stampLandFrames } from "../motion";
import { plateUrl } from "../plate-dots";
import { makePostmark, postmarkCentre } from "../postmark";
import { CARD, POSTMARK, drawPostcard, stampPostcard } from "./hiking-postcard";
import {
  CORE,
  EDGE,
  HIKER,
  drawHiker,
  layGround,
  paintGround,
  paintSky,
  paintView,
  skyOf,
  type Ground,
  type Pixels,
  type Pose,
  type Walk,
} from "./hiking-scene";
import {
  LOOK_MS,
  STRIDE,
  feetText,
  footing,
  outline,
  reached,
  shortCaption,
  step,
  stopAt,
  viewShift,
} from "./hiking-walk";
import data from "./hiking-walks.json";

const WALKS = data.walks as unknown as Walk[];

/** A photo on a walk, as PixelHike.astro builds it. */
export interface Print {
  at: number;
  thumb: string;
  srcset: string;
  /** The 1,600 px copy the lightbox opens on, and the original. */
  view: string;
  full: string;
  w: number;
  h: number;
  caption: string;
  alt: string;
  exif: string;
  file: string;
}
export interface HikeInfo {
  date: string;
  count: number;
  href: string;
  prints: Print[];
}

const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";
/** Every pose, side by side on one strip that slides behind a window. */
const POSES: Pose[] = [0, 1, 2, 3, 4, 5, 6, 7, "stand", "camera", "cheer"];
/** A finished stretch of ground on its own canvas, scene px wide. */
const TILE = 344;

const need = <T extends HTMLElement>(root: HTMLElement, name: string): T => {
  const el = root.querySelector<T>(`[data-walk-${name}]`);
  if (!el) throw new Error(`hiking: no ${name}`);
  return el;
};
const buffer = (W: number, H: number): Pixels => ({
  W,
  H,
  d: new Uint8ClampedArray(W * H * 4),
});
function show(f: Pixels, canvas = document.createElement("canvas")) {
  canvas.width = f.W;
  canvas.height = f.H;
  canvas
    .getContext("2d")!
    .putImageData(new ImageData(f.d as ImageDataArray, f.W, f.H), 0, 0);
  return canvas;
}
/** The panoramas' bytes, kept once read. */
const views = new Map<string, Promise<Uint8ClampedArray>>();
function viewBytes(url: string): Promise<Uint8ClampedArray> {
  let got = views.get(url);
  if (!got) {
    got = (async () => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = data.width;
      c.height = data.height;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height).data;
    })();
    got.catch(() => views.delete(url));
    views.set(url, got);
  }
  return got;
}

export function initHikes(root: HTMLElement): void {
  const top = need(root, "top");
  const stage = need(root, "stage");
  const world = need(root, "world");
  const hikerEl = need(root, "hiker");
  const print = need(root, "print");
  const printButton = need<HTMLButtonElement>(root, "print-open");
  const printCaption = need(root, "print-caption");
  const go = need<HTMLButtonElement>(root, "go");
  const slider = need<HTMLInputElement>(root, "at");
  const tray = need(root, "tray");
  const session = need<HTMLAnchorElement>(root, "session");
  const live = need(root, "live");
  const height = need(root, "height");
  const makeCard = need<HTMLButtonElement>(root, "card");
  const infos = JSON.parse(root.dataset.hikes ?? "{}") as Record<
    string,
    HikeInfo
  >;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const isDark = () => document.documentElement.classList.contains("dark");

  let walk = WALKS[0];
  let info = infos[walk.id];
  let ground: Ground | null = null;
  let pos = 0;
  /** How far he's been: the photos up to here are yours. */
  let furthest = 0;
  let walking = false;
  /** The photo that's up, if one is. */
  let up: number | null = null;
  let holding = 0;
  let raf = 0;
  let last = 0;
  let visible = true;
  /** Counts up whenever what's going on is replaced, so old work stops. */
  let job = 0;
  let scene = 0;

  /* ---------------------------------------------------- size and layers */

  let unit = 3;
  let W = 360;
  let H = 187;
  const sky = document.createElement("canvas");
  let view: HTMLCanvasElement | null = null;
  let land: HTMLElement | null = null;
  /** The pixels behind the layers, kept for the postcard. */
  let kept: { view: Pixels; ground: Pixels } | null = null;

  const hikerStrip = document.createElement("canvas");
  hikerEl.append(hikerStrip);
  let posed = "";
  function drawPoses(): void {
    if (posed === String(isDark())) return;
    posed = String(isDark());
    const strip = buffer(HIKER.W * POSES.length, HIKER.H);
    POSES.forEach((pose, i) => {
      const one = buffer(HIKER.W, HIKER.H);
      drawHiker(one, pose, isDark());
      for (let y = 0; y < HIKER.H; y++)
        strip.d.set(
          one.d.subarray(y * HIKER.W * 4, (y + 1) * HIKER.W * 4),
          (y * strip.W + i * HIKER.W) * 4,
        );
    });
    show(strip, hikerStrip);
  }

  const size = (el: HTMLElement, w: number, h: number) => {
    el.style.width = `${w * unit}px`;
    el.style.height = `${h * unit}px`;
  };
  /** Whole device pixels, so the art never shimmers as it slides. */
  const snap = (v: number) => {
    const d = window.devicePixelRatio || 1;
    return Math.round(v * d) / d;
  };
  const slide = (el: HTMLElement, x: number, y: number) => {
    el.style.transform = `translate3d(${snap(x)}px, ${snap(y)}px, 0)`;
  };

  function measure(): void {
    const box = stage.getBoundingClientRect();
    const d = window.devicePixelRatio || 1;
    // The view is 760 pixels across, so a bigger picture has bigger ones.
    const near = Math.max(3, box.width / 640, box.height / 230);
    unit =
      Math.max(
        1,
        Math.round(
          (box.width < 700 ? Math.max(2, box.height / 230) : near) * d,
        ),
      ) / d;
    W = Math.ceil(box.width / unit);
    H = Math.ceil(box.height / unit);
  }

  let backed = "";
  function paintBack(): void {
    // The same sky over the same stage is already there.
    const key = [W, H, unit, walk.sky, walk.dip, isDark()].join();
    if (key === backed) return;
    backed = key;
    const f = buffer(W, H);
    paintSky(
      f,
      skyOf(walk, isDark()),
      footing({ W, H }).sky + 6 - (walk.dip ?? 0),
      isDark(),
    );
    show(f, sky);
    size(sky, W, H);
  }

  function resizeLayers(): void {
    if (view) size(view, data.width, data.height);
    if (land && ground) {
      size(land, ground.W, ground.H);
      for (const tile of land.children)
        size(tile as HTMLElement, (tile as HTMLCanvasElement).width, ground.H);
    }
    size(hikerEl, HIKER.W, HIKER.H);
    size(hikerStrip, HIKER.W * POSES.length, HIKER.H);
  }

  const idle = () =>
    new Promise<void>((r) => {
      if (document.hidden) setTimeout(r, 0);
      else requestAnimationFrame(() => setTimeout(r, 0));
    });

  /**
   * Draw a hike's view and ground, and swap them in once the part on screen
   * is ready. The rest of the ground follows in slices of about 8 ms, after
   * any opening scene has finished with the screen.
   */
  async function draw(): Promise<void> {
    const mine = ++scene;
    const dark = isDark();
    const w = walk;
    const g = layGround(w);
    const bytes = await viewBytes(w.view).catch(() => null);
    // Each piece in its own turn, so a slow phone never waits on them all.
    await idle();
    if (mine !== scene) return;
    const vf = buffer(data.width, data.height);
    if (bytes) paintView(bytes, 4, vf, w, dark);
    await idle();
    if (mine !== scene) return;
    paintBack();
    drawPoses();
    await idle();
    if (mine !== scene) return;
    const nextView = show(vf);
    nextView.className = "walk-view";
    const nextLand = document.createElement("div");
    nextLand.className = "walk-ground";
    const gf = buffer(g.W, g.H);
    const from = EDGE + pos * CORE;
    const seen = Math.min(g.W, from + W);
    let done = 0;
    let swapped = false;
    const tiles = (to: number) => {
      while (done < g.W && (to >= g.W || done + TILE <= to)) {
        const wide = Math.min(TILE, g.W - done);
        const c = document.createElement("canvas");
        c.width = wide;
        c.height = g.H;
        c.getContext("2d")!.putImageData(
          new ImageData(gf.d as ImageDataArray, g.W, g.H),
          -done,
          0,
          done,
          0,
          wide,
          g.H,
        );
        nextLand.append(c);
        size(c, wide, g.H);
        done += wide;
      }
    };
    const swap = () => {
      swapped = true;
      view = nextView;
      land = nextLand;
      ground = g;
      kept = { view: vf, ground: gf };
      world.replaceChildren(sky, view, land);
      resizeLayers();
      place();
      root.dataset.ready = "true";
    };
    let since = performance.now();
    for (const [, x1] of paintGround(gf, g, w, dark)) {
      tiles(x1 - 80);
      if (!swapped && (done >= seen || done >= g.W)) swap();
      if (performance.now() - since < 8) continue;
      if (swapped && covered())
        await new Promise<void>((r) => whenUncovered(r));
      await idle();
      if (mine !== scene) return;
      since = performance.now();
    }
    tiles(g.W);
    if (!swapped) swap();
  }

  /* ------------------------------------------------------- where he is */

  let pose = -1;
  function setPose(p: Pose): void {
    const i = POSES.indexOf(p);
    if (i === pose) return;
    pose = i;
    slide(hikerStrip, -i * HIKER.W * unit, 0);
  }

  let text = "";
  /** Slide everything to where he is now. */
  function place(): void {
    if (!ground || !view || !land) return;
    const at = footing({ W, H });
    const x = EDGE + pos * CORE;
    const i = Math.min(ground.W - 1, Math.floor(x));
    const foot = ground.y[i];
    // The picture follows the lie of the land, and he bobs over the bumps.
    let mean = 0;
    for (let k = -4; k <= 4; k++)
      mean += ground.y[Math.min(ground.W - 1, Math.max(0, i + k * 11))] / 9;
    slide(land, (at.x - x) * unit, (at.y - mean) * unit);
    const climb = (ground.y[EDGE] - mean) / 60;
    slide(
      view,
      -viewShift(pos, data.width, W) * unit,
      (at.sky -
        (walk.dip ?? 0) -
        data.horizon +
        Math.max(-6, Math.min(6, climb))) *
        unit,
    );
    slide(
      hikerEl,
      (at.x - HIKER.W / 2) * unit,
      (at.y + foot - mean - HIKER.foot + 1) * unit,
    );
    const next = feetText(ground.h[i]);
    if (next !== text) height.textContent = text = next;
    slider.value = String(Math.round(pos * 1000));
    slider.setAttribute(
      "aria-valuetext",
      `${next}, ${Math.round(pos * 100)}% of the way`,
    );
    root.style.setProperty("--at", String(pos));
  }

  function label(): void {
    go.textContent = walking
      ? "Stop"
      : pos >= 1
        ? "Walk it again"
        : pos > 0
          ? "Keep walking"
          : "Walk";
    const n = reached(info.prints, Math.max(furthest, pos));
    makeCard.hidden = !n;
    makeCard.classList.toggle("btn-ink", pos >= 1 && !walking);
    go.classList.toggle("btn-ink", !(pos >= 1 && !walking));
  }

  /* --------------------------------------------------------- the photos */

  /** Each photo decoded before he gets to it. */
  const ready = new Map<string, Promise<HTMLImageElement>>();
  function prepare(i: number): Promise<HTMLImageElement> | null {
    const p = info.prints[i];
    if (!p) return null;
    let got = ready.get(p.view);
    if (!got) {
      const img = new Image();
      img.alt = p.alt;
      img.sizes = "(min-width: 760px) 500px, 280px";
      img.srcset = p.srcset;
      img.src = p.thumb;
      got = img.decode().then(
        () => img,
        () => img,
      );
      ready.set(p.view, got);
    }
    return got;
  }

  function buildTray(): void {
    tray.replaceChildren(
      ...info.prints.map((p, i) => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = p.view;
        a.className = "walk-thumb";
        const d = a.dataset;
        d.pswpFull = p.full;
        d.pswpWidth = String(p.w);
        d.pswpHeight = String(p.h);
        d.pswpCaption = p.caption;
        d.pswpExif = p.exif;
        d.pswpFilename = p.file;
        d.cropped = "true";
        a.setAttribute("aria-label", p.alt || p.caption);
        a.hidden = true;
        a.addEventListener("click", stop);
        const n = document.createElement("span");
        n.className = "walk-slot";
        n.textContent = String(i + 1);
        n.setAttribute("aria-hidden", "true");
        li.append(n, a);
        return li;
      }),
    );
  }
  /** Fill the tray up to where he's been. */
  function fillTray(except: number | null = null): void {
    furthest = Math.max(furthest, pos);
    const n = reached(info.prints, furthest);
    tray.querySelectorAll<HTMLAnchorElement>("a").forEach((a, i) => {
      const on = i < n && i !== except;
      if (on && !a.firstChild) {
        const img = document.createElement("img");
        img.src = info.prints[i].thumb;
        img.width = 480;
        img.height = Math.round((480 * info.prints[i].h) / info.prints[i].w);
        img.alt = info.prints[i].alt;
        a.append(img);
      }
      if (on) a.hidden = false;
    });
  }

  /** How big a photo can be beside him, and where. */
  function layPrint(p: Print): void {
    const box = stage.getBoundingClientRect();
    const narrow = box.width < 700;
    const at = footing({ W, H });
    const head = (at.y - HIKER.H) * unit;
    const edge = narrow ? 6 : 10;
    // Two short lines for the caption where there isn't room for one.
    const under = narrow || p.w < p.h ? 44 : 30;
    printCaption.style.height = `${under}px`;
    printCaption.classList.toggle("two", under > 30);
    const maxW = (narrow ? box.width - 24 : box.width * 0.5) - edge * 2;
    const maxH = (narrow ? head - 22 : box.height - 136) - edge - under;
    const k = Math.min(maxW / p.w, maxH / p.h);
    const w = Math.round(p.w * k);
    const h = Math.round(p.h * k);
    print.style.width = `${w + edge * 2}px`;
    printButton.style.height = `${h}px`;
    const left = narrow
      ? (box.width - w - edge * 2) / 2
      : at.x * unit + 60 + (box.width - at.x * unit - 60 - w - edge * 2) / 2;
    print.style.left = `${Math.round(left)}px`;
    print.style.top = `${narrow ? 12 : Math.round(Math.max(58, (box.height - h - edge - under - 60) / 2 + 20))}px`;
  }

  async function putUp(i: number, quick = false): Promise<void> {
    const mine = ++job;
    const p = info.prints[i];
    const img = await prepare(i);
    if (mine !== job || !img) return;
    up = i;
    printButton.replaceChildren(img);
    printButton.setAttribute(
      "aria-label",
      `${p.alt || p.caption}. Open full size`,
    );
    printCaption.textContent = shortCaption(p.caption || p.alt);
    layPrint(p);
    print.hidden = false;
    top.classList.add("showing");
    fillTray(quick ? null : i);
    if (quick || calm.matches) return;
    // It comes out of his camera and up to its place.
    const a = print.getBoundingClientRect();
    const b = hikerEl.getBoundingClientRect();
    const dx = b.left + b.width * 0.8 - (a.left + a.width / 2);
    const dy = b.top + b.height * 0.25 - (a.top + a.height / 2);
    print.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(0.04)`, opacity: 0 },
        { opacity: 1, offset: 0.25 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 460, easing: EASE },
    );
  }

  /** Down into its place in the tray. */
  async function takeDown(quick = false): Promise<void> {
    top.classList.remove("showing");
    if (up === null) return;
    const i = up;
    up = null;
    const mine = ++job;
    fillTray();
    const thumb = tray.querySelectorAll<HTMLAnchorElement>("a")[i];
    if (quick || calm.matches || !thumb) {
      print.hidden = true;
      return;
    }
    const a = printButton.getBoundingClientRect();
    const b = thumb.getBoundingClientRect();
    const k = Math.max(b.width / a.width, 0.05);
    thumb.style.opacity = "0";
    const run = print.animate(
      [
        { transform: "none", opacity: 1 },
        { opacity: 1, offset: 0.7 },
        {
          transform: `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${k})`,
          opacity: 0.4,
        },
      ],
      {
        duration: 380,
        easing: "cubic-bezier(0.5, 0, 0.7, 0.6)",
        fill: "forwards",
      },
    );
    await run.finished.catch(() => undefined);
    thumb.style.opacity = "";
    if (typeof thumb.animate === "function")
      thumb.animate([{ transform: "scale(1.08)" }, { transform: "none" }], {
        duration: 180,
        easing: EASE,
      });
    if (mine === job) print.hidden = true;
    run.cancel();
  }

  /* ----------------------------------------------------------- walking */

  let dist = 0;
  function tick(now: number): void {
    raf = 0;
    if (!walking) return;
    const ms = last ? now - last : 16;
    last = now;
    if (visible && !document.hidden && ground && !covered() && !holding) {
      const from = pos;
      const next = step(info.prints, pos, ms);
      pos = next.pos;
      dist += (pos - from) * CORE;
      setPose((Math.floor(dist / STRIDE) % HIKER.frames) as Pose);
      place();
      if (next.stop !== null) void look(next.stop);
      else if (pos >= 1) return finish();
    }
    raf = requestAnimationFrame(tick);
  }

  /** He's at a photo: stop, take it, look at it, walk on. */
  async function look(i: number): Promise<void> {
    const mine = ++holding;
    setPose("camera");
    label();
    await putUp(i);
    if (mine !== holding) return;
    void prepare(i + 1);
    live.textContent = `Photo ${i + 1} of ${info.prints.length}: ${shortCaption(info.prints[i].caption || info.prints[i].alt)}`;
    await new Promise((r) => setTimeout(r, LOOK_MS));
    if (mine !== holding || !walking) return;
    if (pos >= 1) return finish();
    void takeDown();
    holding = 0;
  }

  function finish(): void {
    walking = false;
    holding = 0;
    void takeDown();
    setPose("cheer");
    label();
    live.textContent = `${walk.ends[1]}. You can make a postcard now.`;
  }

  function start(): void {
    if (walking) return;
    if (pos >= 1) {
      pos = 0;
      dist = 0;
      place();
    }
    walking = true;
    holding = 0;
    last = 0;
    label();
    if (calm.matches) return jump();
    void takeDown();
    const next = info.prints.findIndex((p) => p.at > pos);
    if (next >= 0) void prepare(next);
    if (!raf) raf = requestAnimationFrame(tick);
  }

  /** Without motion, each press goes straight to the next photo. */
  function jump(): void {
    walking = false;
    const next = info.prints.findIndex((p) => p.at > pos + 1e-6);
    pos = next < 0 ? 1 : info.prints[next].at;
    place();
    setPose(pos >= 1 ? "cheer" : "stand");
    if (next >= 0) {
      void putUp(next, true);
      live.textContent = `Photo ${next + 1} of ${info.prints.length}: ${shortCaption(info.prints[next].caption || info.prints[next].alt)}`;
    } else void takeDown(true);
    label();
  }

  function stop(): void {
    if (!walking) return;
    walking = false;
    holding = 0;
    cancelAnimationFrame(raf);
    raf = 0;
    setPose(pos >= 1 ? "cheer" : "stand");
    label();
  }

  go.addEventListener("click", () => (walking ? stop() : start()));
  printButton.addEventListener("click", () => {
    if (up === null) return;
    const thumb = tray.querySelectorAll<HTMLAnchorElement>("a")[up];
    stop();
    void takeDown(true);
    thumb?.click();
  });
  slider.addEventListener("input", () => {
    stop();
    pos = Number(slider.value) / 1000;
    const i = stopAt(info.prints, pos);
    place();
    fillTray();
    setPose(pos >= 1 ? "cheer" : "stand");
    if (i !== null && i !== up) void putUp(i, true);
    else if (i === null) {
      job++;
      void takeDown(true);
    }
    label();
  });

  /* ----------------------------------------------------- picking a hike */

  const picks = [
    ...root.querySelectorAll<HTMLButtonElement>("[data-walk-pick]"),
  ];
  function pick(id: string, byHand: boolean): void {
    walk = WALKS.find((w) => w.id === id) ?? WALKS[0];
    info = infos[walk.id];
    stop();
    holding = 0;
    job++;
    up = null;
    print.hidden = true;
    top.classList.remove("showing");
    pos = 0;
    dist = 0;
    furthest = 0;
    text = "";
    need(root, "name").textContent = walk.name;
    need(root, "where").textContent = [walk.where, info.date]
      .filter(Boolean)
      .join(" · ");
    root
      .querySelector("[data-walk-line]")
      ?.setAttribute("d", outline(walk.heights, 100, 100));
    const ticks = need(root, "ticks");
    ticks.replaceChildren(
      ...info.prints.map((p) => {
        const i = document.createElement("i");
        i.style.left = `${p.at * 100}%`;
        return i;
      }),
    );
    need(root, "from").textContent = walk.ends[0];
    need(root, "to").textContent = walk.ends[1];
    session.hidden = !info.href;
    if (info.href) {
      session.href = info.href;
      session.textContent = `All ${info.count} photographs →`;
    }
    for (const b of picks) {
      const on = b.dataset.walkPick === walk.id;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    buildTray();
    setPose("stand");
    label();
    void draw();
    if (!byHand) return;
    const url = new URL(location.href);
    url.searchParams.set("hike", walk.id);
    url.hash = "";
    history.replaceState(history.state, "", url);
    live.textContent = `${walk.name}, ${walk.where}`;
    const box = top.getBoundingClientRect();
    if (box.top < 0 || box.top > innerHeight * 0.4)
      top.scrollIntoView({
        behavior: calm.matches ? "auto" : "smooth",
        block: "start",
      });
  }
  picks.forEach((b, i) => {
    b.addEventListener("click", () => pick(b.dataset.walkPick!, true));
    b.addEventListener("keydown", (e) => {
      const by =
        e.key === "ArrowRight" || e.key === "ArrowDown"
          ? 1
          : e.key === "ArrowLeft" || e.key === "ArrowUp"
            ? -1
            : 0;
      if (!by) return;
      e.preventDefault();
      const next = picks[(i + by + picks.length) % picks.length];
      next.focus({ preventScroll: true });
      pick(next.dataset.walkPick!, false);
    });
  });

  /* --------------------------------------------------------- postcard */

  const dialog = need<HTMLDialogElement>(root, "dialog");
  const cardCanvas = need<HTMLCanvasElement>(root, "postcard");
  const sheet = need(root, "sheet");
  const fronts = need(root, "fronts");
  const status = need(root, "status");
  const share = need<HTMLButtonElement>(root, "share");
  let front = 0;
  let landing: HTMLCanvasElement | null = null;
  let making = 0;

  /** The scene at the end of the walk, on the postcard's small canvas. */
  function cardScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    if (!kept || !ground) return;
    const at = { x: 46, y: Math.round(h * 0.8), sky: Math.round(h * 0.52) };
    const dip = walk.dip ?? 0;
    const paste = (f: Pixels, x: number, y: number) =>
      ctx.drawImage(show(f), Math.round(x), Math.round(y));
    const s = buffer(w, h);
    paintSky(s, skyOf(walk, isDark()), at.sky + 6 - dip, isDark());
    paste(s, 0, 0);
    const p = Math.max(pos, info.prints[front]?.at ?? 0);
    paste(kept.view, -viewShift(p, data.width, w), at.sky - dip - data.horizon);
    const x = Math.round(EDGE + p * CORE);
    paste(kept.ground, at.x - x, at.y - ground.y[x]);
    const me = buffer(HIKER.W, HIKER.H);
    drawHiker(me, "cheer", isDark());
    paste(me, at.x - HIKER.W / 2, at.y - HIKER.foot + 1);
  }

  async function photoFor(i: number): Promise<HTMLImageElement | null> {
    const p = info.prints[i];
    if (!p) return null;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = plateUrl(new URL(p.view, location.href).href);
    try {
      await img.decode();
      return img;
    } catch {
      return null;
    }
  }

  async function develop(slow: boolean): Promise<void> {
    const mine = ++making;
    landing?.remove();
    landing = null;
    status.textContent = "Developing...";
    const [photo] = await Promise.all([photoFor(front), canvasFontReady()]);
    if (mine !== making) return;
    const p = info.prints[front];
    drawPostcard(cardCanvas, {
      scene: cardScene,
      photo,
      size: p ? [p.w, p.h] : [3, 2],
      name: walk.name,
      line: [walk.where, info.date].filter(Boolean).join(" · "),
    });
    cardCanvas.setAttribute(
      "aria-label",
      `Postcard of ${walk.name}: ${p?.alt ?? "the view from the trail"}`,
    );
    const done = () => {
      status.textContent = photo
        ? "Made on your device, 2,400 × 1,600."
        : "The photo didn't load, so this one is just the trail.";
    };
    const mark = makePostmark(walk.name, new Date(), false, walk.name.length);
    if (calm.matches || typeof mark.animate !== "function") {
      stampPostcard(cardCanvas, mark);
      return done();
    }
    if (slow) {
      sheet.classList.remove("developing");
      void sheet.offsetWidth;
      sheet.classList.add("developing");
      await new Promise((r) => setTimeout(r, 1500));
      if (mine !== making) return;
    }
    // A copy slams onto the print where the canvas is about to get it.
    const c = postmarkCentre(mark);
    const tilt = (POSTMARK.tilt * 180) / Math.PI;
    mark.className = "walk-postmark";
    mark.setAttribute("aria-hidden", "true");
    mark.style.left = `${((POSTMARK.x - c.x) / CARD.width) * 100}%`;
    mark.style.top = `${((POSTMARK.y - c.y) / CARD.height) * 100}%`;
    mark.style.width = `${(mark.width / CARD.width) * 100}%`;
    mark.style.transformOrigin = `${(c.x / mark.width) * 100}% 50%`;
    mark.style.transform = `rotate(${tilt}deg)`;
    sheet.append(mark);
    landing = mark;
    await mark
      .animate(stampLandFrames(tilt), { duration: 300, fill: "backwards" })
      .finished.catch(() => undefined);
    if (landing !== mark) return;
    stampPostcard(cardCanvas, mark);
    mark.remove();
    landing = null;
    done();
  }

  function listFronts(): void {
    const n = reached(info.prints, furthest);
    fronts.replaceChildren(
      ...info.prints.slice(0, n).map((p, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "walk-front";
        b.setAttribute("aria-pressed", String(i === front));
        b.setAttribute("aria-label", p.alt || p.caption);
        const img = document.createElement("img");
        img.src = p.thumb;
        img.alt = "";
        img.width = 96;
        img.height = 64;
        b.append(img);
        b.addEventListener("click", () => {
          front = i;
          fronts
            .querySelectorAll("button")
            .forEach((x, k) => x.setAttribute("aria-pressed", String(k === i)));
          void develop(false);
        });
        return b;
      }),
    );
  }

  makeCard.addEventListener("click", () => {
    stop();
    void takeDown(true);
    const n = reached(info.prints, furthest);
    const best = info.prints.findIndex((p) => p.file === walk.front);
    front = best >= 0 && best < n ? best : Math.max(0, n - 1);
    need(root, "dialog-title").textContent = walk.name;
    listFronts();
    dialog.showModal();
    void develop(true);
  });
  need(root, "close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  const file = async (): Promise<File> => {
    const blob = await new Promise<Blob | null>((r) =>
      cardCanvas.toBlob(r, "image/jpeg", 0.94),
    );
    if (!blob) throw new Error("no card");
    return new File([blob], `${walk.id}-postcard.jpg`, { type: "image/jpeg" });
  };
  need(root, "download").addEventListener("click", async () => {
    try {
      const f = await file();
      const url = URL.createObjectURL(f);
      const a = document.createElement("a");
      a.href = url;
      a.download = f.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = "Postcard downloaded.";
    } catch {
      status.textContent = "The postcard couldn't be downloaded.";
    }
  });
  try {
    share.hidden = !navigator.canShare?.({
      files: [new File(["x"], "x.jpg", { type: "image/jpeg" })],
    });
  } catch {
    share.hidden = true;
  }
  share.addEventListener("click", async () => {
    try {
      await navigator.share({ title: walk.name, files: [await file()] });
      status.textContent = "Postcard shared.";
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        status.textContent = "Sharing didn't work. Download it instead.";
    }
  });

  /* ------------------------------------------------------------- set up */

  measure();
  const asked = new URLSearchParams(location.search).get("hike") ?? "";
  pick(
    WALKS.some((w) => w.id === asked) ? asked : (root.dataset.first ?? ""),
    false,
  );

  let theme = isDark();
  new MutationObserver(() => {
    if (isDark() === theme) return;
    theme = isDark();
    void draw();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  let wide = stage.clientWidth;
  let tall = stage.clientHeight;
  new ResizeObserver(() => {
    if (stage.clientWidth === wide && stage.clientHeight === tall) return;
    wide = stage.clientWidth;
    tall = stage.clientHeight;
    measure();
    if (!ground) return;
    paintBack();
    resizeLayers();
    pose = -1;
    setPose(pos >= 1 ? "cheer" : "stand");
    place();
    if (up !== null) layPrint(info.prints[up]);
  }).observe(stage);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
  }).observe(stage);
}

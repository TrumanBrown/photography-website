/**
 * One day on Earth: the whole planet as NOAA-20's VIIRS camera saw it on one
 * day, and the year dial you guess its date on. Read the black round the
 * poles, the snow, the sea ice and the storms, buy closer looks, turn the
 * dial, lock it in. The answer plays like Narrow nature's (`planForTier`):
 * the needle swings from your date to the day and crawls into its last days
 * while the globe plays that year's weekly pictures, and a close guess holds,
 * flashes in its tier's colour and stamps.
 *
 * The rules (calendar, scoring, the scrub's pictures, saving, sharing) are
 * pure functions in ./earth-day-rules. This file is the page: layout, the
 * view, the close-ups, the dial, the answer and the card.
 */
import DATA from "./earth-day.json";
import { siteConfig } from "../../../site.config";
import { initUnderlineTabs, prefersReducedMotion, rollTo } from "../motion";
import {
  clamp,
  count,
  darken,
  easeOut,
  finder,
  flashFrame,
  isDark,
  now,
  palette,
  planForTier,
  ripple,
  tierRgb,
  tween,
  wait,
  type PixelPalette,
  type RGB,
} from "./pixel-game";
import { outlined, px, type Frame } from "./day-list-pixel";
import {
  countEase,
  crawl,
  flashAt,
  hitEnds,
  ripplesAt,
  type RevealPlan,
} from "./day-list-reveal";
import {
  MORE_PER_DAY,
  dailyRound,
  dayNumber,
  dayOf,
  dayOrder,
  pickMore,
  readDay,
  readStore,
  otherName,
  playDate,
  rememberToday,
  sharesNatively,
  toToday,
  startMore,
  writeStore,
} from "./puzzle-daily";
import { initSet, setKey, setLine } from "./puzzle-set";
import {
  buySound,
  doneSound,
  hitSound,
  holdSound,
  lockSound,
  nextSound,
  pickSound,
  soundKey,
  stampSound,
  stopHold,
  tickSound,
  unlockSound,
} from "./puzzle-sound";
import {
  CAPS,
  COST,
  CUM,
  MORE_BASE,
  SHORT,
  VERDICTS,
  YEAR,
  checkSaved,
  dailyBase,
  dayIndex,
  daysOff,
  frameFor,
  keyStep,
  longDay,
  monthDay,
  monthLength,
  offsetDays,
  moreLine,
  paths,
  readMoreSaved,
  scoreGuess,
  shareResult,
  shortDay,
  wrap,
  type EarthData,
  type EarthMore,
  type MoreSaved,
  type Result,
  type Round,
  type Saved,
  type Size,
  type Week,
} from "./earth-day-rules";

const data = DATA as EarthData;
const STORE = "earth-day-v1";
/** More days: puzzle-daily's memory of what's been dealt, plus the round on the board. */
const MORE_STORE = "earth-day-more-v1";
const SHARE_URL = `${siteConfig.domain}/hobbies/earth-day`;
const PHONE_BELOW = 760;

type Mode = "phone" | "side" | "laptop";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface DialBox {
  x: number;
  y: number;
  size: number;
  h: number;
  ring: number;
}
interface Layout {
  mode: Mode;
  P: number;
  view: { cw: number; css: number };
  dial: DialBox;
  smallDial: DialBox;
  card: Box;
  small: number;
  /** Phone only: Lock it in and the score sit beside the dial, not in it. */
  beside: Box | null;
}

/** The answer as it plays. */
interface Answer {
  g: number;
  t: number;
  s: number;
  plan: RevealPlan;
  run: number;
  t0: number;
  head: number;
  headK: number;
  dim: number;
  inkT: number;
  findT: number;
  lockT: number;
  hitAt: number;
  tapeShown: number;
  keep: boolean;
}

/** The dial's own blues, the game's navy in two steps a month. */
const DIAL: Record<"day" | "night", Record<string, RGB>> = {
  day: {
    a: [45, 79, 143],
    b: [31, 61, 119],
    hot: [255, 176, 0],
    hub: [18, 42, 91],
    tick: [185, 201, 222],
    rim: [10, 24, 56],
  },
  night: {
    a: [31, 58, 114],
    b: [22, 40, 82],
    hot: [255, 176, 0],
    hub: [7, 18, 48],
    tick: [143, 163, 196],
    rim: [3, 9, 24],
  },
};

export function initEarthDay(root: HTMLElement): void {
  initSet(root);
  const q = <T extends Element = HTMLElement>(s: string): T => {
    const n = root.querySelector<T>(s);
    if (!n) throw new Error(`earth-day: missing ${s}`);
    return n;
  };
  const el = {
    ui: q(".dl-ui"),
    title: q("[data-ed-title]"),
    meta: q("[data-ed-meta]"),
    modes: q("[data-ed-modes]"),
    how: q<HTMLButtonElement>("[data-ed-how]"),
    score: q(".ed-score"),
    up: q("[data-ed-up]"),
    worth: q("[data-ed-worth]"),
    view: q("[data-ed-view]"),
    canvasBox: q(".ed-canvas"),
    globe: q<HTMLCanvasElement>("[data-ed-globe]"),
    caption: q("[data-ed-caption]"),
    tiles: q("[data-ed-tiles]"),
    dialbox: q("[data-ed-dialbox]"),
    ring: q("[data-ed-ring]"),
    dial: q<HTMLCanvasElement>("[data-ed-dial]"),
    months: q("[data-ed-months]"),
    hub: q("[data-ed-hub]"),
    read: q("[data-ed-read]"),
    sub: q("[data-ed-sub]"),
    lock: q<HTMLButtonElement>("[data-ed-lock]"),
    card: q("[data-ed-card]"),
    notes: q("[data-ed-notes]"),
    when: q("[data-ed-when]"),
    credit: q("[data-ed-credit]"),
    parts: q("[data-ed-parts]"),
    copy: q<HTMLButtonElement>("[data-ed-copy]"),
    toMore: q<HTMLButtonElement>("[data-ed-to-more]"),
    nextDay: q<HTMLButtonElement>("[data-ed-next-day]"),
    toDaily: q<HTMLButtonElement>("[data-ed-to-daily]"),
    keys: q("[data-ed-keys]"),
    note: q("[data-ed-note]"),
    pops: q("[data-ed-pops]"),
    sheet: q("[data-ed-sheet]"),
    close: q<HTMLButtonElement>("[data-ed-close]"),
    howGlobe: q<HTMLCanvasElement>("[data-ed-how-globe]"),
    howMonth: q("[data-ed-how-month]"),
    howDial: q<HTMLCanvasElement>("[data-ed-how-dial]"),
    howFace: q("[data-ed-how-face]"),
    howCredit: q("[data-ed-how-credit]"),
    announce: q("[data-ed-announce]"),
  };

  const reduced = () => prefersReducedMotion();
  const dailyPics = paths(dailyBase(data.version));
  const today = dayNumber();
  const { list, index } = dailyRound(
    today,
    dayOf(data.epoch),
    data.rounds.length,
  );

  /* The round on the board: today's day, or a More day from the pool. */
  type Play = "daily" | "more";
  let play: Play = "daily";
  let pool: EarthMore | null = null;
  let more: MoreSaved = readMoreSaved(null, today, 0);
  /** The More round on the board, by its place in the pool. */
  let moreAt = -1;
  let pics = dailyPics;
  let round: Round = data.rounds[index];
  let answerDay = dayIndex(round.date);
  let year = round.date.slice(0, 4);
  /** The answer year's weekly pictures, by day, and each one's ids. */
  let frames: string[] = [];
  let frameIds = new Map<string, Week>();
  /** Bumps whenever a round is put on the board, so an older answer stops. */
  let gen = 0;

  /* ---------------------------------------------------------- pictures */

  const cache = new Map<string, HTMLImageElement & { ready: Promise<void> }>();
  function img(src: string) {
    let im = cache.get(src);
    if (!im) {
      const n = new Image() as HTMLImageElement & { ready: Promise<void> };
      // More days come from the Blob container, and the view reads its
      // pixels for the dark and the flash, so every copy asks with CORS.
      n.crossOrigin = "anonymous";
      n.decoding = "async";
      n.ready = new Promise<void>((res) => {
        n.onload = () => res();
        n.onerror = () => res();
      });
      n.src = src;
      cache.set(src, n);
      im = n;
    }
    return im;
  }
  const ok = (im: HTMLImageElement | undefined) =>
    Boolean(im && im.complete && im.naturalWidth > 0);

  /* ------------------------------------------------------------- state */

  const S = {
    used: 0,
    shown: 0,
    guess: null as number | null,
    done: false,
    busy: false,
    carded: false,
    develop: 0,
    devToken: 0,
    /** The weekly picture the scrub is on, by its date. */
    frame: null as string | null,
    dim: 0,
    flash: 0,
    tier: 0,
    ans: null as Answer | null,
    result: null as Result | null,
    banner: null as HTMLElement | null,
    framesAsked: false,
  };
  let L: Layout;

  const size = (): Size => (L && L.view.cw > 330 ? "l" : "s");

  function persist(): void {
    const now = { used: S.used, guess: S.guess, done: S.done };
    if (play === "daily") {
      writeStore(STORE, { day: today, ...now });
      if (S.done && S.result) rememberToday("earth-day", today, S.result.score);
      return;
    }
    more.current = { i: moreAt, ...now };
    if (S.done && S.result) more.scores[String(moreAt)] = S.result.score;
    writeStore(MORE_STORE, more);
  }

  /* ------------------------------------------------------------ layout */

  function place(
    node: HTMLElement,
    x: number,
    y: number,
    w?: number | null,
    h?: number | null,
  ): void {
    node.style.left = `${Math.round(x)}px`;
    node.style.top = `${Math.round(y)}px`;
    if (w != null) node.style.width = `${Math.round(w)}px`;
    if (h != null) node.style.height = `${Math.round(h)}px`;
  }

  function modeFor(W: number, H: number): Mode {
    if (W < PHONE_BELOW && H >= W) return "phone";
    if (W < PHONE_BELOW || H < 560) return "side";
    return "laptop";
  }

  function layout(): void {
    const W = root.clientWidth;
    const H = root.clientHeight;
    const mode = modeFor(W, H);
    root.classList.toggle("ed-phone", mode !== "laptop");
    root.classList.toggle("ed-side", mode === "side");
    root.classList.toggle("ed-short", mode === "phone" && H < 600);
    // A short laptop screen's card is one row deep: the notes get the room
    // the long date takes, since the dial's hub shows the date.
    root.classList.toggle("ed-low", mode === "laptop" && H < 960);
    const big = mode === "laptop" && W >= 1700;
    const e = mode !== "laptop" ? 8 : big ? 24 : 16;
    const gap = mode !== "laptop" ? 8 : big ? 20 : 16;
    const pad = mode !== "laptop" ? 5 : 9;
    const capH = mode !== "laptop" ? 20 : big ? 32 : 28;
    const tg = mode !== "laptop" ? 6 : 12;
    const P = mode !== "laptop" ? 1.5 : big ? 3 : 2;
    let out: Layout;

    if (mode === "phone") {
      el.title.style.width = `${W - 2 * e}px`;
      place(el.title, e, e);
      const titleH = el.title.offsetHeight;
      const cw = Math.floor((W - 2 * e - 2 * pad) / P / 2) * 2;
      const vcss = cw * P;
      const vph = vcss / 2 + capH + pad;
      const viewY = e + titleH + gap;
      place(el.view, e, viewY, W - 2 * e, vph);
      const tw = (W - 2 * e - 3 * tg) / 4;
      const ty = viewY + vph + gap;
      const labH = H < 600 ? 0 : 17;
      const th = tw / 2 + labH + 6;
      place(el.tiles, e, ty, W - 2 * e, th);
      const dy = ty + th + gap;
      const room = H - dy - e;
      let dial: DialBox;
      let beside: Box | null = null;
      if (room >= 262 || W - 2 * e - room < 140) {
        const d = Math.floor(Math.min(W - 2 * e, room));
        dial = {
          x: (W - d) / 2,
          y: dy + (room - d) / 2,
          size: d,
          h: d,
          ring: d - 2 * (pad + 3),
        };
      } else {
        // A short phone: the dial on the left, the score and Lock it in
        // beside it, so the ring keeps its size for a finger.
        const d = Math.floor(Math.min(room, W - 2 * e - gap - 140));
        dial = { x: e, y: dy, size: d, h: d, ring: d - 2 * (pad + 3) };
        beside = {
          x: e + d + gap,
          y: dy,
          w: W - 2 * e - gap - d,
          h: d,
        };
      }
      const cardY = viewY + vph + gap;
      const small = Math.round(clamp((H - cardY - e) * 0.42, 104, 150));
      out = {
        mode,
        P,
        view: { cw, css: vcss },
        dial,
        smallDial: {
          x: e + 5,
          y: cardY + 5,
          size: small,
          h: small,
          ring: small - 4,
        },
        card: { x: e, y: cardY, w: W - 2 * e, h: H - cardY - e },
        small,
        beside,
      };
    } else if (mode === "side") {
      const D = Math.floor(Math.min(H - 2 * e, (W - 2 * e - gap) * 0.48));
      const LW = W - 2 * e - gap - D;
      el.title.style.width = `${LW}px`;
      place(el.title, e, e);
      const titleH = el.title.offsetHeight;
      const tw0 = (LW - 3 * tg) / 4;
      const labH = 17;
      const budget = H - 2 * e - titleH - 2 * gap - (tw0 / 2 + labH + 6);
      const cssW = Math.min(LW - 2 * pad, (budget - capH - pad) * 2);
      const cw = Math.max(80, Math.floor(cssW / P / 2) * 2);
      const vcss = cw * P;
      const vpw = vcss + 2 * pad;
      const vph = vcss / 2 + capH + pad;
      const viewY = e + titleH + gap;
      place(el.view, e, viewY, vpw, vph);
      const tw = (vpw - 3 * tg) / 4;
      const th = tw / 2 + labH + 6;
      place(el.tiles, e, viewY + vph + gap, vpw, th);
      const dx = W - e - D;
      const dial = { x: dx, y: (H - D) / 2, size: D, h: D, ring: D - 16 };
      const small = Math.round(clamp(D * 0.36, 96, 132));
      out = {
        mode,
        P,
        view: { cw, css: vcss },
        dial,
        smallDial: {
          x: dx + 5,
          y: e + 5,
          size: small,
          h: small,
          ring: small - 4,
        },
        card: { x: dx, y: e, w: D, h: H - 2 * e },
        small,
        beside: null,
      };
    } else {
      el.title.style.width = "";
      place(el.title, -9999, e);
      const titleH = el.title.offsetHeight;
      const labH = big ? 28 : 24;
      const lockArea = big ? 92 : 80;
      // The answer card's height: its three keys, or the score's parts and
      // the note under them.
      const CARD_H = 190;
      const top = e + titleH + gap;
      // The view as big as the height allows, then the dial column as wide
      // as the view's height lets its ring be.
      const fit = (side: number) => {
        const maxW = W - 2 * e - gap - side - 2 * pad;
        const fixed =
          top + e + gap + capH + 2 * pad + labH + 8 + (2 * pad - 3 * tg) / 8;
        const maxH = (H - fixed) / 0.625;
        // The card takes the close-ups' row after the answer, so that row
        // keeps room for its notes, its score and its keys.
        const forCard = 2 * (H - e - top - gap - CARD_H - capH - 2 * pad);
        const vw = Math.max(240, Math.min(maxW, maxH, forCard));
        const cw = Math.floor(vw / P / 2) * 2;
        const css = cw * P;
        return {
          cw,
          css,
          panelW: css + 2 * pad,
          panelH: css / 2 + capH + 2 * pad,
          tw: (css + 2 * pad - 3 * tg) / 4,
        };
      };
      let side = 300;
      for (let s = 300; s <= 640; s += 4) {
        const v = fit(s);
        if (s - 2 * pad > v.panelH - lockArea) break;
        side = s;
      }
      const V = fit(side);
      const th = V.tw / 2 + labH + 8;
      const blockH = V.panelH + gap + th;
      const totalW = V.panelW + gap + side;
      const x0 = Math.max(e, (W - totalW) / 2);
      // Centred under the title, but never so low that the card loses the
      // room kept for it above (a short laptop's note ran off the screen).
      const y0 =
        top +
        Math.max(
          0,
          Math.min(
            (H - e - top - blockH) / 2.5,
            H - e - top - V.panelH - gap - CARD_H,
          ),
        );
      place(el.title, x0, e);
      place(el.view, x0, y0, V.panelW, V.panelH);
      place(el.tiles, x0, y0 + V.panelH + gap, V.panelW, th);
      const sx = x0 + V.panelW + gap;
      const ring = Math.min(side - 2 * pad, V.panelH - lockArea);
      const dial = { x: sx, y: y0, size: side, h: V.panelH, ring };
      place(el.score, sx, y0 + V.panelH + gap, side, th);
      const cy = y0 + V.panelH + gap;
      out = {
        mode,
        P,
        view: { cw: V.cw, css: V.css },
        dial,
        smallDial: dial,
        card: { x: x0, y: cy, w: totalW, h: Math.max(th, H - e - cy) },
        small: 0,
        beside: null,
      };
    }
    L = out;
    homeParts();
    const c = el.globe;
    if (c.width !== L.view.cw) {
      c.width = L.view.cw;
      c.height = L.view.cw / 2;
    }
    el.canvasBox.style.width = `${L.view.css}px`;
    el.canvasBox.style.height = `${L.view.css / 2}px`;
    placeDial();
    if (S.carded) placeCard();
    syncTilePics();
    drawView();
    root.classList.add("is-set");
  }

  const dialRect = () => (S.carded ? L.smallDial : L.dial);

  /**
   * Where the score and Lock it in live: in the dial's hub on a phone and a
   * phone on its side, beside the dial on a short phone, and under the ring
   * (the score under the dial) on a laptop.
   */
  function homeParts(): void {
    const phone = L.mode !== "laptop";
    const inHub = phone && !S.carded && !L.beside;
    const beside = phone && !S.carded && Boolean(L.beside);
    el.score.classList.toggle("in-hub", inHub);
    el.score.classList.toggle("is-beside", beside);
    el.lock.classList.toggle("is-beside", beside);
    if (inHub) {
      if (el.score.parentNode !== el.hub) el.hub.append(el.score);
      if (el.lock.parentNode !== el.hub) el.hub.append(el.lock);
      el.score.style.cssText = "";
      el.lock.style.left = el.lock.style.top = "";
    } else {
      if (el.score.parentNode !== el.ui) el.ui.insertBefore(el.score, el.card);
      if (el.lock.parentNode !== el.dialbox) el.dialbox.append(el.lock);
    }
    if (beside && L.beside) {
      const b = L.beside;
      el.score.style.cssText = "";
      place(el.score, b.x, b.y, b.w, null);
      if (el.lock.parentNode !== el.ui) el.ui.insertBefore(el.lock, el.card);
      el.lock.style.width = `${b.w}px`;
      place(el.lock, b.x, b.y + b.h - 48);
    } else {
      el.lock.style.width = "";
    }
    if (phone && S.carded) el.score.style.cssText = "";
    // The note sits beside Things to try on a phone, and under the score's
    // parts on a laptop, where the keys' column has room for three keys.
    if (phone && el.note.parentNode !== el.keys) el.keys.append(el.note);
    if (!phone && el.note.previousElementSibling !== el.parts)
      el.parts.after(el.note);
  }

  const PD = 2;
  function placeDial(): void {
    const r = dialRect();
    place(el.dialbox, r.x, r.y, r.size, r.h);
    const n = Math.max(40, Math.floor(r.ring / PD));
    if (el.dial.width !== n) {
      el.dial.width = n;
      el.dial.height = n;
      base = null;
    }
    const css = n * PD;
    const underLock = L.mode === "laptop" && !S.carded;
    const lockH = underLock ? el.lock.offsetHeight + 4 : 0;
    const groupH = css + (lockH ? 16 + lockH : 0);
    const ringY = Math.round((r.h - groupH) / 2);
    const ringX = Math.round((r.size - css) / 2);
    el.ring.style.width = el.ring.style.height = `${css}px`;
    el.ring.style.left = `${ringX}px`;
    el.ring.style.top = `${ringY}px`;
    const g = geom();
    const hub = Math.floor(g.hub * PD * 2 * 0.86);
    el.hub.style.width = `${hub}px`;
    el.hub.style.height = `${hub}px`;
    el.hub.style.left = `${ringX + Math.round((css - hub) / 2)}px`;
    el.hub.style.top = `${ringY + Math.round((css - hub) / 2)}px`;
    if (underLock) {
      el.lock.style.left = `${Math.round((r.size - el.lock.offsetWidth) / 2)}px`;
      el.lock.style.top = `${ringY + css + 16}px`;
    }
    root.style.setProperty("--ed-hub", `${hub}px`);
    placeMonths(g);
    drawDial();
  }

  function placeCard(): void {
    const c = L.card;
    place(el.card, c.x, c.y, c.w, c.h);
    el.card.style.setProperty("--ed-small", `${L.small + 10}px`);
  }

  /* ---------------------------------------------------------- the view */

  const tmp = document.createElement("canvas");
  function viewSrc(): string {
    const z = size();
    const f = S.frame ? frameIds.get(S.frame) : undefined;
    if (f) return pics.frame(f, z);
    return pics.pic(round, S.shown);
  }

  function drawView(): void {
    const c = el.globe;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const im = img(viewSrc());
    if (!ok(im)) {
      ctx.fillStyle = isDark() ? "#030918" : "#0a1838";
      ctx.fillRect(0, 0, c.width, c.height);
      void im.ready.then(() => {
        if (ok(im)) drawView();
      });
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (S.develop > 1) {
      // The pixel develop: the picture resolves from coarse blocks.
      const b = S.develop;
      tmp.width = Math.max(2, Math.round(c.width / b));
      tmp.height = Math.max(1, Math.round(c.height / b));
      const t = tmp.getContext("2d");
      if (t) {
        t.imageSmoothingEnabled = true;
        t.imageSmoothingQuality = "high";
        t.drawImage(im, 0, 0, tmp.width, tmp.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, c.width, c.height);
      }
    } else {
      ctx.drawImage(im, 0, 0, c.width, c.height);
    }
    if (S.dim > 0 || S.flash > 0) {
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const f: Frame = { d: id.data, W: c.width, H: c.height, P: palette() };
      if (S.dim > 0) {
        const ink = f.P.ink;
        const k = S.dim;
        const d = f.d;
        for (let i = 0; i < d.length; i += 4) {
          d[i] += (ink[0] - d[i]) * k;
          d[i + 1] += (ink[1] - d[i + 1]) * k;
          d[i + 2] += (ink[2] - d[i + 2]) * k;
        }
      }
      if (S.flash > 0) flashFrame(f, tierRgb(S.tier), S.flash);
      ctx.putImageData(id, 0, 0);
    }
  }

  function captionFor(i: number): string {
    if (i === 0) return "The whole Earth, one day";
    const cl = round.clues[i - 1];
    return cl.view === "poles"
      ? "The North Pole left, the South Pole right"
      : `${cl.label}, the same day`;
  }

  function setCaption(text: string): void {
    el.caption.textContent = text;
    el.globe.setAttribute("aria-label", text);
  }

  async function show(i: number, animate: boolean): Promise<void> {
    S.shown = i;
    S.frame = null;
    setCaption(captionFor(i));
    syncTiles();
    if (!animate || reduced()) {
      S.develop = 0;
      drawView();
      return;
    }
    const steps = [12, 6, 3, 0];
    const token = ++S.devToken;
    await img(viewSrc()).ready;
    if (token !== S.devToken) return;
    await tween(
      200,
      (k) => {
        if (token !== S.devToken) return;
        S.develop =
          steps[Math.min(steps.length - 1, Math.floor(k * steps.length))];
        drawView();
      },
      (k) => k,
    );
  }

  /* ----------------------------------------------------------- close-ups */

  let tileItems = [{ label: "Whole Earth" }, ...round.clues];

  function buildTiles(): void {
    tileItems = [{ label: "Whole Earth" }, ...round.clues];
    el.tiles.textContent = "";
    tileItems.forEach((it, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ed-tile";
      b.dataset.i = String(i);
      const pic = document.createElement("span");
      pic.className = "ed-tile-pic";
      const im = document.createElement("img");
      im.crossOrigin = "anonymous";
      im.alt = "";
      im.width = 320;
      im.height = 160;
      im.decoding = "async";
      im.draggable = false;
      pic.append(im);
      const back = document.createElement("span");
      back.className = "ed-tile-back";
      back.innerHTML =
        '<span class="dl-px15 ed-tile-ask">Show the next one</span>' +
        `<span class="dl-px25 ed-tile-price">\u2212${COST}</span>`;
      pic.append(back);
      const name = document.createElement("span");
      name.className = "ed-tile-name dl-px15";
      name.textContent = it.label;
      b.append(pic, name);
      el.tiles.append(b);
    });
    syncTiles();
  }

  /** Each tile's picture, loaded only once it's open, so a locked one can't be peeked at. */
  function syncTilePics(): void {
    el.tiles.querySelectorAll<HTMLButtonElement>(".ed-tile").forEach((b, i) => {
      const open = i === 0 || i <= S.used || S.done;
      const im = b.querySelector("img");
      if (!im) return;
      const want = open ? pics.pic(round, i) : "";
      if (want && im.getAttribute("src") !== want) im.src = want;
      if (!want) im.removeAttribute("src");
    });
  }

  function syncTiles(): void {
    el.tiles.querySelectorAll<HTMLButtonElement>(".ed-tile").forEach((b, i) => {
      const open = i === 0 || i <= S.used || S.done;
      const next = !open && i === S.used + 1;
      b.classList.toggle("is-open", open);
      b.classList.toggle("is-next", next);
      b.classList.toggle("is-locked", !open && !next);
      b.disabled = (!open && !next) || S.busy;
      const showing = i === S.shown && !S.frame;
      if (open) b.setAttribute("aria-pressed", String(showing));
      else b.removeAttribute("aria-pressed");
      const name = tileItems[i].label;
      b.setAttribute(
        "aria-label",
        open
          ? `${name}${showing ? ", showing" : ", show it"}`
          : next
            ? `Show the next close-up: ${name}, costs ${COST} points`
            : `${name}, not yet`,
      );
    });
    syncTilePics();
  }

  function pop(fromEl: HTMLElement, text: string): void {
    const r = fromEl.getBoundingClientRect();
    const host = root.getBoundingClientRect();
    const p = document.createElement("span");
    p.className = "ed-pop dl-px25";
    p.textContent = text;
    el.pops.append(p);
    const x =
      r.right -
      host.left -
      p.offsetWidth +
      6 +
      Math.round((Math.random() - 0.5) * 8);
    const y = r.top - host.top - p.offsetHeight / 2;
    p.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    if (reduced()) {
      setTimeout(() => p.remove(), 900);
      return;
    }
    const rise = L.mode !== "laptop" ? 26 : 40;
    const drift = Math.round((Math.random() - 0.5) * 10);
    const a = p.animate(
      [
        { transform: `translate(${x}px,${y + 6}px) scale(0.6)`, opacity: 0 },
        {
          transform: `translate(${x}px,${y - 6}px) scale(1.15)`,
          opacity: 1,
          offset: 0.18,
        },
        {
          transform: `translate(${x + drift / 2}px,${y - rise * 0.5}px) scale(1)`,
          opacity: 1,
          offset: 0.55,
        },
        {
          transform: `translate(${x + drift}px,${y - rise}px) scale(1)`,
          opacity: 0,
        },
      ],
      { duration: 820, easing: "steps(12, end)", fill: "forwards" },
    );
    a.onfinish = () => p.remove();
  }

  function press(node: HTMLElement): void {
    node.classList.add("is-down");
    setTimeout(() => node.classList.remove("is-down"), 110);
  }

  function setWorth(v: number): void {
    if (reduced()) {
      el.worth.textContent = count(v);
      el.worth.dataset.value = String(v);
      return;
    }
    rollTo(el.worth, v, { ms: 320 });
  }

  function buy(i: number, b: HTMLElement): void {
    if (S.done || S.busy || i !== S.used + 1) return;
    S.used = i;
    persist();
    press(b);
    buySound();
    pop(b, `\u2212${COST}`);
    setWorth(CAPS[S.used]);
    say(
      `Close-up ${i}: ${round.clues[i - 1].label}. Up to ${count(CAPS[S.used])} points.`,
    );
    const pic = b.querySelector<HTMLElement>(".ed-tile-pic");
    if (!reduced() && pic) {
      pic.animate(
        [
          { transform: "scaleX(1)" },
          { transform: "scaleX(0.08)", offset: 0.45 },
          { transform: "scaleX(0.08) translateY(-3px)", offset: 0.5 },
          { transform: "scaleX(1.06) translateY(-3px)", offset: 0.8 },
          { transform: "scaleX(1)" },
        ],
        { duration: 260, easing: "steps(8, end)" },
      );
    }
    void show(i, true);
  }

  el.tiles.addEventListener("click", (ev) => {
    const b = (ev.target as Element | null)?.closest<HTMLButtonElement>(
      ".ed-tile",
    );
    if (!b || b.disabled) return;
    const i = Number(b.dataset.i);
    if (b.classList.contains("is-next")) {
      buy(i, b);
      return;
    }
    if (i === S.shown && !S.frame) return;
    press(b);
    pickSound(i);
    if (S.done && S.frame) S.frame = null;
    void show(i, true);
  });

  /* ---------------------------------------------------------- the dial */

  const dialPal = () => (isDark() ? DIAL.night : DIAL.day);

  function geom() {
    const n = el.dial.width;
    const c = (n - 1) / 2;
    // The small dial beside a phone's card has no month names, so its band
    // is thin and its hub big enough for the answer's date.
    const small = S.carded && L?.mode !== "laptop";
    const out = n / 2 - (small ? 2 : 4);
    const band = small
      ? Math.max(4, Math.round(n * 0.08))
      : Math.max(9, Math.round(n * 0.13));
    return {
      n,
      c,
      out,
      inn: out - band,
      band,
      hub: out - band - (small ? 2 : Math.max(5, Math.round(n * 0.05))),
    };
  }
  type Geom = ReturnType<typeof geom>;
  const angleOf = (i: number) => ((i + 0.5) / YEAR) * Math.PI * 2;
  function at(g: Geom, r: number, i: number) {
    const a = angleOf(i);
    return { x: g.c + Math.sin(a) * r, y: g.c - Math.cos(a) * r };
  }

  function placeMonths(g: Geom): void {
    if (!el.months.childElementCount) {
      SHORT.forEach((m) => {
        const sp = document.createElement("span");
        sp.className = "dl-px15";
        sp.textContent = m;
        el.months.append(sp);
      });
    }
    const half = (g.n * PD) / 2;
    const r = (g.out - g.band / 2) * PD;
    const fs = Math.round(clamp(g.band * PD * 0.6, 12, 22));
    el.months.style.fontSize = `${fs}px`;
    Array.from(el.months.children).forEach((sp, m) => {
      const mid = CUM[m] + monthLength(m) / 2;
      const a = (mid / YEAR) * Math.PI * 2;
      const x = half + Math.sin(a) * r;
      const y = half - Math.cos(a) * r;
      (sp as HTMLElement).style.transform =
        `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%)`;
    });
  }

  function syncMonths(): void {
    const a = S.ans;
    const hot = S.guess === null || a ? -1 : monthDay(S.guess).m;
    Array.from(el.months.children).forEach((sp, m) => {
      let lit = m === hot;
      if (a && a.s !== 0) {
        // A month label lights once the needle has swept past it.
        const off = offsetDays(Math.round(CUM[m] + monthLength(m) / 2), a.t);
        const end = a.s * (1 - a.headK);
        lit = off >= Math.min(a.s, end) && off <= Math.max(a.s, end);
      }
      sp.classList.toggle("is-hot", lit);
    });
  }

  /** The ring's own pixels for the guessing state, kept until the size, theme or month changes. */
  let base: { key: string; data: Uint8ClampedArray } | null = null;

  function drawRing(
    f: Frame,
    g: Geom,
    hotMonth: number,
    a: Answer | null,
  ): void {
    const dp = dialPal();
    const P = f.P;
    const { d, W: n } = f;
    const key = `${n}|${g.band}|${isDark()}|${hotMonth}`;
    if (!a && base && base.key === key) {
      d.set(base.data);
      return;
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const dx = x - g.c;
        const dy = y - g.c;
        const rr = Math.sqrt(dx * dx + dy * dy);
        const i4 = (y * n + x) * 4;
        let col: RGB | null = null;
        if (rr <= g.out + 1.5 && rr >= g.inn - 1.5) {
          let ang = Math.atan2(dx, -dy);
          if (ang < 0) ang += Math.PI * 2;
          const day = Math.floor((ang / (Math.PI * 2)) * YEAR);
          const m = monthDay(day).m;
          if (rr > g.out + 0.5 || rr < g.inn - 0.5) col = dp.rim;
          else {
            col = m === hotMonth && !a ? dp.hot : m % 2 ? dp.b : dp.a;
            if (a && a.s !== 0) {
              // The stretch of the year the needle has swept, lit.
              const off = offsetDays(day, a.t);
              const end = a.s * (1 - a.headK);
              if (
                off >= Math.min(a.s, end) - 0.5 &&
                off <= Math.max(a.s, end) + 0.5
              ) {
                const lc = a.hitAt ? tierRgb(a.plan.tier) : P.line;
                const mix = 0.86;
                col = [
                  col[0] + (lc[0] - col[0]) * mix,
                  col[1] + (lc[1] - col[1]) * mix,
                  col[2] + (lc[2] - col[2]) * mix,
                ];
              }
            }
          }
        } else if (rr <= g.hub + 0.5 && rr > g.hub - 0.5) {
          col = dp.rim;
        } else if (rr <= g.hub - 0.5) {
          col = dp.hub;
        }
        if (col) {
          d[i4] = col[0];
          d[i4 + 1] = col[1];
          d[i4 + 2] = col[2];
          d[i4 + 3] = 255;
        } else {
          d[i4 + 3] = 0;
        }
      }
    }
    // Month boundaries and a tick each week inside the band.
    for (let mm = 0; mm < 12; mm++) {
      const ang0 = (CUM[mm] / YEAR) * Math.PI * 2;
      for (let r0 = g.inn - 0.5; r0 <= g.out + 0.5; r0 += 0.5) {
        px(f, g.c + Math.sin(ang0) * r0, g.c - Math.cos(ang0) * r0, dp.rim);
      }
      for (let dd = 7; dd < monthLength(mm); dd += 7) {
        const p0 = at(g, g.inn - 2, CUM[mm] + dd);
        px(f, p0.x, p0.y, dp.tick);
      }
    }
    if (!a) base = { key, data: new Uint8ClampedArray(d) };
  }

  function drawDial(): void {
    const c = el.dial;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const n = c.width;
    const id = ctx.createImageData(n, n);
    const g = geom();
    const P = palette();
    const f: Frame = { d: id.data, W: n, H: n, P };
    const a = S.ans;
    drawRing(f, g, S.guess === null ? -1 : monthDay(S.guess).m, a);

    if (a) {
      // The answer: the swept arc's marching dots, the ghost of your guess,
      // the day inked in, the finder and the ripples.
      if (a.s !== 0) {
        const len = a.s * (1 - a.headK);
        const steps = Math.max(2, Math.ceil(Math.abs(len) * 1.3));
        const phase = Math.floor(Math.max(0, now() - a.t0) / 90);
        for (let k = 0; k <= steps; k++) {
          const di = a.g - (len * k) / steps;
          const pp = at(g, g.inn - 4, di);
          if ((k + 4 - (phase % 4)) % 4 < 2) {
            px(f, pp.x, pp.y + 1, P.ink);
            px(f, pp.x, pp.y, P.line);
          }
        }
      }
      if (a.inkT > 0) {
        const tb = Math.round(g.band * a.inkT);
        const hot = a.hitAt && a.plan.flash && now() - a.hitAt < 420;
        for (let r1 = g.inn; r1 <= g.inn + tb; r1 += 0.5) {
          const p2 = at(g, r1, a.t);
          px(f, p2.x, p2.y, hot ? tierRgb(a.plan.tier) : P.bound);
        }
      }
      if (a.dim > 0) {
        const mid = at(g, (g.inn + g.out) / 2, a.t + a.s / 2);
        const chord = Math.abs(Math.sin((a.s / YEAR) * Math.PI)) * g.out;
        const inner = chord + g.band * 0.9;
        darken(f, mid.x, mid.y, inner, inner + n * 0.35, a.dim);
      }
      needle(f, g, a.g, true);
      needle(f, g, a.head, false);
      if (a.findT > 0) {
        const p3 = at(g, (g.inn + g.out) / 2, a.t);
        const hb = Math.max(3, Math.round(g.band / 2));
        const pulse = Math.round(
          Math.sin(Math.PI * a.lockT) * (a.plan.stamp ? 2 : 1),
        );
        finder(
          f,
          {
            x0: Math.round(p3.x - hb),
            y0: Math.round(p3.y - hb),
            x1: Math.round(p3.x + hb),
            y1: Math.round(p3.y + hb),
          },
          a.findT,
          pulse,
          a.plan.overshoot,
        );
      }
      if (a.hitAt) {
        const ms = now() - a.hitAt;
        const tip = at(g, (g.inn + g.out) / 2, a.t);
        const reach = Math.max(10, n * (a.plan.tier === 4 ? 0.3 : 0.22));
        for (const k of ripplesAt(a.plan, ms)) {
          ripple(
            f,
            tip.x,
            tip.y,
            Math.round(3 + (reach - 3) * easeOut(k)),
            tierRgb(a.plan.tier),
            k > 0.55,
          );
        }
        flashFrame(f, tierRgb(a.plan.tier), flashAt(a.plan, ms));
      }
    } else if (S.guess !== null) {
      needle(f, g, S.guess, false);
    }
    ctx.putImageData(id, 0, 0);
  }

  /** The needle: a spoke from the hub to the band, or a thin ghost of it. */
  function needle(f: Frame, g: Geom, i: number, ghost: boolean): void {
    const P: PixelPalette = f.P;
    const col = ghost ? P.pinLo : P.pin;
    const a = angleOf(i);
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    const seen = new Set<number>();
    const pts: [number, number][] = [];
    const add = (x: number, y: number) => {
      const rx = Math.round(x);
      const ry = Math.round(y);
      const k = ry * 8192 + rx;
      if (!seen.has(k)) {
        seen.add(k);
        pts.push([rx, ry]);
      }
    };
    const w = ghost ? 0.5 : 1;
    for (let r = g.hub + 2; r <= g.out + 2; r += 0.5) {
      const p = at(g, r, i);
      for (let k = -w; k <= w; k += 0.5) add(p.x + nx * k, p.y + ny * k);
    }
    outlined(f, pts, col);
    if (!ghost) {
      const tip = at(g, g.out + 2, i);
      px(f, tip.x, tip.y, P.pinHi);
    }
  }

  /* ---------------------------------------------------------- guessing */

  function framesSoon(): void {
    // The year's weeks for the answer's scrub, nearest the day first, once
    // a guess says the answer is coming.
    if (S.framesAsked || S.guess === null) return;
    S.framesAsked = true;
    const z = size();
    const from = S.guess;
    const mine = gen;
    // Nearest the guess first: the scrub starts there, and an order round
    // the answer would tell anyone watching the network what it is.
    const order = frames
      .slice()
      .sort(
        (p, q2) =>
          Math.abs(offsetDays(dayIndex(p), from)) -
          Math.abs(offsetDays(dayIndex(q2), from)),
      );
    let i = 0;
    const next = () => {
      if (mine !== gen) return;
      for (let j = 0; j < 6 && i < order.length; j++, i++) {
        const f = frameIds.get(order[i]);
        if (f) img(pics.frame(f, z));
      }
      if (i < order.length) setTimeout(next, 80);
    };
    next();
  }

  let readAnim = 0;
  /** Saves a guess still waiting on its debounce, before the round changes. */
  function flush(): void {
    if (!readAnim) return;
    clearTimeout(readAnim);
    readAnim = 0;
    persist();
  }
  function setGuess(i: number, from: "drag" | "key"): void {
    if (S.done || S.busy) return;
    const to = wrap(i);
    const first = S.guess === null;
    if (to === S.guess) return;
    const changedMonth =
      S.guess === null || monthDay(S.guess).m !== monthDay(to).m;
    S.guess = to;
    // A click as the needle crosses into a month, a step higher each pair.
    if (changedMonth) pickSound(Math.floor(monthDay(to).m / 2));
    el.read.textContent = shortDay(to);
    el.read.classList.add("is-set");
    el.ring.setAttribute("aria-valuenow", String(to + 1));
    el.ring.setAttribute("aria-valuetext", longDay(to));
    el.lock.disabled = false;
    drawDial();
    syncMonths();
    framesSoon();
    clearTimeout(readAnim);
    readAnim = window.setTimeout(() => {
      readAnim = 0;
      persist();
    }, 250);
    if (reduced()) return;
    if (first) {
      el.read.animate(
        [
          { transform: "translateY(-6px)", opacity: 0 },
          { transform: "translateY(2px)", opacity: 1, offset: 0.6 },
          { transform: "none" },
        ],
        { duration: 160, easing: "steps(4, end)" },
      );
    } else if (changedMonth && from === "key") {
      el.read.animate(
        [{ transform: "translateY(-2px)" }, { transform: "none" }],
        {
          duration: 90,
          easing: "steps(2, end)",
        },
      );
    }
  }

  function dayAt(ev: PointerEvent): { day: number; r: number } {
    const r = el.ring.getBoundingClientRect();
    const dx = ev.clientX - (r.left + r.width / 2);
    const dy = ev.clientY - (r.top + r.height / 2);
    let a = Math.atan2(dx, -dy);
    if (a < 0) a += Math.PI * 2;
    return {
      day: Math.floor((a / (Math.PI * 2)) * YEAR) % YEAR,
      r: Math.sqrt(dx * dx + dy * dy) / (r.width / 2),
    };
  }

  let dragging = -1;
  let pending: PointerEvent | null = null;
  let dragFrame = 0;
  el.ring.addEventListener("pointerdown", (ev) => {
    if (S.done || S.busy || dragging !== -1) return;
    if ((ev.target as Element).closest("button")) return;
    const hit = dayAt(ev);
    // The hub holds the read-out (and on a phone Lock it in), so a press
    // there doesn't move the needle; the band and the space round it do.
    const g = geom();
    if (hit.r < (g.hub + 1) / (g.n / 2)) return;
    dragging = ev.pointerId;
    el.ring.setPointerCapture(ev.pointerId);
    el.dialbox.classList.add("is-grab");
    setGuess(hit.day, "drag");
    ev.preventDefault();
  });
  el.ring.addEventListener("pointermove", (ev) => {
    if (ev.pointerId !== dragging) return;
    pending = ev;
    if (!dragFrame) {
      dragFrame = requestAnimationFrame(() => {
        dragFrame = 0;
        if (pending && dragging !== -1) setGuess(dayAt(pending).day, "drag");
        pending = null;
      });
    }
  });
  const endDrag = (ev: PointerEvent) => {
    if (ev.pointerId !== dragging) return;
    // The last move may still be waiting for its frame: it's where the finger left the needle.
    if (pending) setGuess(dayAt(pending).day, "drag");
    pending = null;
    dragging = -1;
    el.dialbox.classList.remove("is-grab");
  };
  el.ring.addEventListener("pointerup", endDrag);
  el.ring.addEventListener("pointercancel", endDrag);
  // iOS Safari scrolls on a touch that starts on the ring unless it's stopped here too.
  el.ring.addEventListener(
    "touchmove",
    (ev) => {
      if (dragging !== -1) ev.preventDefault();
    },
    { passive: false },
  );

  el.ring.addEventListener("keydown", (ev) => {
    if (S.done || S.busy) return;
    if (ev.key === "Enter") {
      if (S.guess !== null) {
        ev.preventDefault();
        void lock();
      }
      return;
    }
    const to = keyStep(ev.key, ev.shiftKey, S.guess);
    if (to === null) return;
    ev.preventDefault();
    setGuess(to, "key");
  });

  /* ---------------------------------------------------------- the answer */

  function say(t: string): void {
    el.announce.textContent = t;
  }

  function showBanner(a: Answer, animate: boolean): void {
    const b = document.createElement("div");
    b.className = "dl-banner ed-banner";
    b.dataset.tier = String(a.plan.tier);
    const v = document.createElement("b");
    v.className = "dl-px25";
    v.textContent = VERDICTS[a.plan.tier];
    const off = document.createElement("span");
    off.className = "dl-px15";
    off.textContent = daysOff(Math.abs(a.s));
    b.append(v, off);
    el.ui.append(b);
    S.banner = b;
    placeBanner();
    if (!animate) return;
    // The thump as the banner lands, at the bottom of its drop.
    const mine = gen;
    setTimeout(() => {
      if (mine === gen) stampSound();
    }, 120);
    b.animate(
      [
        { transform: "translateY(-110%)" },
        { transform: "translateY(16px)", offset: 0.4 },
        { transform: "translateY(-5px)", offset: 0.62 },
        { transform: "translateY(0)" },
      ],
      { duration: 300, easing: "steps(8, end)", fill: "backwards" },
    );
    if (a.plan.stamp) {
      v.animate(
        [
          { transform: "scale(1.7)", opacity: 0 },
          { transform: "scale(0.9)", opacity: 1, offset: 0.5 },
          { transform: "none", opacity: 1 },
        ],
        {
          duration: 240,
          delay: 140,
          easing: "steps(6, end)",
          fill: "backwards",
        },
      );
    }
  }

  /** The banner takes the title's place, over nothing the answer needs. */
  function placeBanner(): void {
    const b = S.banner;
    if (!b) return;
    const t = el.title;
    b.style.left = `${t.offsetLeft + 3}px`;
    b.style.maxWidth = `${Math.max(200, t.offsetWidth)}px`;
  }

  function countUp(to: number, ms: number, plan: RevealPlan): Promise<void> {
    let last = -1;
    return tween(
      ms,
      (k) => {
        const v = to * countEase(plan, k);
        const shown = k >= 1 ? to : Math.floor(v / 10) * 10;
        el.worth.textContent = count(shown);
        if (shown !== last && to > 0) tickSound(0.6 + 0.4 * (shown / to), true);
        last = shown;
      },
      (k) => {
        const steps = Math.max(6, Math.round(ms / 40));
        return Math.round(k * steps) / steps;
      },
    );
  }

  function hubAnswer(a: Answer): void {
    el.read.textContent = shortDay(a.t);
    el.read.dataset.tier = String(a.plan.tier);
    el.read.classList.remove("is-tape");
    el.sub.textContent = year;
    const said = document.createElement("span");
    said.className = "ed-said";
    said.textContent = ` \u00b7 you said ${shortDay(a.g)}`;
    el.sub.append(said);
  }

  // The dial and the globe run from the clock while the answer plays.
  let raf = 0;
  function loop(): void {
    raf = 0;
    const a = S.ans;
    if (!a) return;
    const t = now();
    const ms = t - a.t0;
    let busy = false;
    if (a.run > 0 && a.headK < 1) {
      const k = ms <= 0 ? 0 : ms >= a.run ? 1 : crawl(ms / a.run, a.plan.crawl);
      a.headK = k;
      a.head = a.g - a.s * k;
      const fr = frameFor(frames, a.head);
      const fe = fr ? frameIds.get(fr) : undefined;
      const src = fe ? pics.frame(fe, size()) : null;
      if (fr && src && ok(img(src)) && S.frame !== fr) {
        S.frame = fr;
        drawView();
      }
      const shown = Math.round(Math.abs(a.s) * k);
      if (shown !== a.tapeShown) {
        if (a.tapeShown >= 0) tickSound(k);
        a.tapeShown = shown;
        el.read.textContent = shown === 1 ? "1 day" : `${shown} days`;
        setCaption(`The same year, ${shortDay(a.head)}`);
      }
      if (ms < a.run + 120) busy = true;
    }
    if (a.hitAt) {
      const hm = t - a.hitAt;
      S.flash = flashAt(a.plan, hm);
      drawView();
      if (hm < hitEnds(a.plan) + 300) busy = true;
    }
    if (a.findT > 0 && a.findT < 1) busy = true;
    drawDial();
    syncMonths();
    if (busy || a.keep) raf = requestAnimationFrame(loop);
  }
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(loop);
  };

  function answerFor(r: Result): Answer {
    const s = offsetDays(r.g, r.t);
    const plan = planForTier(r.tier);
    const weeks = Math.abs(Math.round(s / 7));
    const run =
      r.days === 0 ? 0 : Math.max(r.tier === 4 ? 700 : plan.run, weeks * 55);
    return {
      g: r.g,
      t: r.t,
      s,
      plan,
      run,
      t0: -1e9,
      head: r.g,
      headK: 0,
      dim: 0,
      inkT: 0,
      findT: 0,
      lockT: 0,
      hitAt: 0,
      tapeShown: -1,
      keep: false,
    };
  }

  function sayResult(r: Result): void {
    say(
      `${VERDICTS[r.tier]}. ${longDay(r.t)}, ${year}. ${r.days ? `${daysOff(r.days)}. ` : ""}${count(r.score)} points.`,
    );
  }

  /** The finished round, all at once: under reduced motion, and on a reload. */
  function settle(r: Result): void {
    const a = answerFor(r);
    a.head = a.t;
    a.headK = 1;
    a.inkT = a.findT = a.lockT = 1;
    S.ans = a;
    S.frame = null;
    S.shown = 0;
    S.tier = r.tier;
    setCaption(captionFor(0));
    drawView();
    drawDial();
    syncMonths();
    hubAnswer(a);
    showBanner(a, false);
    el.worth.textContent = count(r.score);
    el.worth.dataset.value = String(r.score);
    el.up.textContent = "Score";
    S.busy = false;
    syncTiles();
    openCard(false);
  }

  async function lock(): Promise<void> {
    if (S.done || S.busy || S.guess === null) return;
    S.done = true;
    S.busy = true;
    const r = scoreGuess(S.guess, answerDay, S.used);
    S.result = r;
    S.tier = r.tier;
    persist();
    root.classList.add("ed-done");
    press(el.lock);
    el.lock.disabled = true;
    el.ring.setAttribute("aria-disabled", "true");
    el.ring.tabIndex = -1;
    const mine = gen;
    const stale = () => mine !== gen;

    if (reduced()) {
      // Under reduced motion the answer is all there at once, with one cue.
      hitSound(r.tier);
      settle(r);
      sayResult(r);
      return;
    }
    lockSound();

    const a = answerFor(r);
    const plan = a.plan;
    // Back to the whole Earth at the date you picked, then the swing.
    S.shown = 0;
    S.ans = a;
    syncTiles();
    syncMonths();
    const z = size();
    const start = frameFor(frames, a.g);
    const startPic = start ? frameIds.get(start) : undefined;
    if (start && startPic) {
      const im = img(pics.frame(startPic, z));
      await Promise.race([im.ready, wait(350)]);
      if (stale()) return;
      if (ok(im)) S.frame = start;
    }
    setCaption(`The same year, ${shortDay(a.g)}`);
    drawView();
    drawDial();
    el.read.textContent = "0 days";
    el.read.classList.add("is-tape");
    el.sub.textContent = "";
    await wait(260);
    if (stale()) return;
    a.t0 = now();
    a.keep = true;
    kick();
    if (a.run > 0) await wait(a.run);
    if (stale()) return;
    a.head = a.t;
    a.headK = 1;
    S.frame = null;
    setCaption(`The same year, ${shortDay(a.t)}`);
    drawView();
    const inkIn = (ms: number) =>
      tween(
        ms,
        (k) => {
          a.inkT = k;
        },
        (k) => Math.round(k * 6) / 6,
      );
    const closeIn = () =>
      tween(
        plan.slam,
        (k) => {
          a.findT = k;
        },
        (k) => k,
      );
    if (plan.hold > 0) {
      const ink = Math.min(320, plan.hold);
      holdSound(plan.hold + plan.slam);
      await Promise.all([
        tween(
          plan.hold,
          (k) => {
            const v = plan.dim * k * k;
            a.dim = v;
            S.dim = (Math.ceil((v / plan.dim) * 3) / 3) * plan.dim * 0.7 || 0;
            drawView();
          },
          (k) => k,
        ),
        wait(plan.hold - ink).then(() => inkIn(ink)),
      ]);
      await closeIn();
    } else {
      await wait(Math.min(plan.glide, 260));
      await Promise.all([inkIn(260), closeIn()]);
    }
    if (stale()) return;
    a.hitAt = now();
    stopHold();
    hitSound(r.tier);
    if (plan.hold > 0) {
      void tween(
        320,
        (k) => {
          a.dim = plan.dim * (1 - k);
          S.dim = plan.dim * 0.7 * (1 - k);
          drawView();
        },
        (k) => Math.round(k * 4) / 4,
      );
    }
    kick();
    await tween(
      plan.stamp ? 280 : 220,
      (k) => {
        a.lockT = k;
      },
      (k) => k,
    );
    hubAnswer(a);
    setCaption(captionFor(0));
    el.read.animate(
      [
        { transform: "scale(1.5)", opacity: 0 },
        { transform: "scale(0.92)", opacity: 1, offset: 0.55 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 220, easing: "steps(6, end)" },
    );
    if (stale()) return;
    showBanner(a, true);
    sayResult(r);
    await wait(160);
    if (stale()) return;
    el.up.textContent = "Score";
    el.worth.dataset.value = String(r.score);
    await countUp(r.score, Math.min(plan.count, 500 + r.score / 4), plan);
    a.keep = false;
    await wait(240);
    if (stale()) return;
    S.busy = false;
    syncTiles();
    openCard(true);
    // The day's tenth More day is the last until tomorrow.
    if (play === "more" && more.played.length >= MORE_PER_DAY) doneSound();
  }

  /* ---------------------------------------------------------- the card */

  const LONG_DATE = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

  function row(
    cls: string,
    label: string,
    sub: string,
    value: string,
  ): HTMLElement {
    const d = document.createElement("div");
    if (cls) d.className = cls;
    const dt = document.createElement("dt");
    dt.className = "dl-px15";
    dt.textContent = label;
    const dd1 = document.createElement("dd");
    dd1.className = "dl-px15";
    dd1.textContent = sub;
    const dd2 = document.createElement("dd");
    dd2.className = "dl-px25";
    dd2.textContent = value;
    d.append(dt, dd1, dd2);
    return d;
  }

  function fillCard(): void {
    const r = S.result;
    if (!r) return;
    el.notes.textContent = "";
    for (const n of round.notes) {
      const li = document.createElement("li");
      const p = document.createElement("p");
      p.textContent = n.text;
      li.append(p);
      el.notes.append(li);
    }
    el.when.textContent = LONG_DATE.format(new Date(`${round.date}T12:00:00Z`));
    el.parts.textContent = "";
    const dateRow = row(
      "",
      "Date",
      daysOff(r.days).replace("The very", "the very"),
      `${r.pct}%`,
    );
    // On a phone the small dial has room for the date only, so the guess
    // moves here.
    const said = document.createElement("span");
    said.className = "ed-said";
    said.textContent = ` \u00b7 you said ${shortDay(r.g)}`;
    dateRow.querySelector("dd")?.append(said);
    el.parts.append(
      dateRow,
      row(
        "",
        "Close-ups",
        `${r.used} of 3 \u00b7 up to ${count(r.cap)}`,
        count(r.cap),
      ),
      row(
        "ed-total",
        "Total",
        `${count(r.cap)} \u00d7 ${r.pct}%`,
        count(r.score),
      ),
    );
    el.credit.textContent = "";
    const pic = document.createElement("p");
    pic.textContent = `Pictures: ${data.credit}, VIIRS on NOAA-20, corrected reflectance, true color, ${round.date}. NASA imagery is free to use.`;
    const head = document.createElement("p");
    head.textContent = "Where each note comes from:";
    const ol = document.createElement("ol");
    for (const n of round.notes) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = n.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = n.source;
      li.append(a);
      ol.append(li);
    }
    el.credit.append(pic, head, ol);
    el.copy.textContent = sharesNatively() ? "Share result" : "Copy result";
    // The title and its keys are away once the answer is up, so the card is
    // the way on: More days from today's, the next one from a More day.
    const daily = play === "daily";
    const left = more.played.length < MORE_PER_DAY;
    el.copy.hidden = !daily;
    el.toMore.hidden = !daily;
    el.toMore.textContent = otherName("day");
    el.nextDay.hidden = daily || !left;
    el.toDaily.hidden = daily;
    el.keys.querySelector("[data-set]")?.remove();
    if (daily) {
      el.keys.insertAdjacentHTML("afterbegin", setKey("earth-day"));
      el.note.innerHTML = setLine();
    } else el.note.textContent = moreLine(more);
  }

  function openCard(animate: boolean): void {
    fillCard();
    el.pops.textContent = "";
    const active = document.activeElement;
    const hadFocus =
      !active || active === document.body || root.contains(active);
    const from = el.dialbox.getBoundingClientRect();
    S.carded = true;
    root.classList.add("ed-carded");
    el.card.hidden = false;
    homeParts();
    placeCard();
    placeDial();
    if (hadFocus) el.card.focus({ preventScroll: true });
    if (!animate || reduced()) return;
    // The dial steps aside for the card: FLIP from where it was.
    const to = el.dialbox.getBoundingClientRect();
    const sc = from.width / to.width;
    el.dialbox.animate(
      [
        {
          transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${sc})`,
          transformOrigin: "0 0",
        },
        { transform: "none", transformOrigin: "0 0" },
      ],
      { duration: 240, easing: "steps(6, end)" },
    );
    el.card.animate(
      [
        { transform: "translateY(40px)", opacity: 0 },
        { transform: "translateY(-4px)", opacity: 1, offset: 0.7 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 260, delay: 80, easing: "steps(7, end)", fill: "backwards" },
    );
  }

  el.copy.addEventListener("click", async () => {
    const r = S.result;
    if (!r) return;
    press(el.copy);
    const text = shareResult(list, playDate(), r, SHARE_URL);
    const label = sharesNatively() ? "Share result" : "Copy result";
    if (sharesNatively()) {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        // Closing the share sheet is a choice, not a failure.
        if ((error as DOMException)?.name === "AbortError") return;
      }
    }
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = false;
    }
    el.copy.textContent = copied ? "Copied" : "Couldn't copy";
    window.setTimeout(() => {
      el.copy.textContent = label;
    }, 1800);
  });

  /* ------------------------------------------------------- how to play */

  let howTimer = 0;
  function drawHowDial(i: number): void {
    const c = el.howDial;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const n = c.width;
    const id = ctx.createImageData(n, n);
    const f: Frame = { d: id.data, W: n, H: n, P: palette() };
    const dp = dialPal();
    const g = {
      n,
      c: (n - 1) / 2,
      out: n / 2 - 4,
      inn: n / 2 - 12,
      band: 8,
      hub: n / 2 - 16,
    };
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dx = x - g.c;
        const dy = y - g.c;
        const rr = Math.sqrt(dx * dx + dy * dy);
        if (rr > g.out + 0.5 || rr < g.inn - 0.5) continue;
        let ang = Math.atan2(dx, -dy);
        if (ang < 0) ang += Math.PI * 2;
        const m = monthDay(Math.floor((ang / (Math.PI * 2)) * YEAR)).m;
        const col = m % 2 ? dp.b : dp.a;
        const j = (y * n + x) * 4;
        f.d[j] = col[0];
        f.d[j + 1] = col[1];
        f.d[j + 2] = col[2];
        f.d[j + 3] = 255;
      }
    needle(f, g, i, false);
    ctx.putImageData(id, 0, 0);
  }

  function openHow(): void {
    el.sheet.hidden = false;
    el.how.setAttribute("aria-expanded", "true");
    el.howCredit.textContent = `Pictures: ${data.credit}, VIIRS on NOAA-20. The four above are from ${data.howto[0].date.slice(0, 4)}, a year no round uses.`;
    el.howFace.style.backgroundImage = `url("${dailyPics.howto(data.howto[1] ?? data.howto[0])}")`;
    let k = 0;
    const draw = () => {
      const h = data.howto[k % data.howto.length];
      const date = h.date;
      const im = img(dailyPics.howto(h));
      const ctx = el.howGlobe.getContext("2d");
      void im.ready.then(() => {
        if (!ctx || !ok(im)) return;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(im, 0, 0, el.howGlobe.width, el.howGlobe.height);
      });
      el.howMonth.textContent = SHORT[Number(date.slice(5, 7)) - 1];
      drawHowDial(dayIndex(date));
      k++;
    };
    draw();
    clearInterval(howTimer);
    if (!reduced()) howTimer = window.setInterval(draw, 1100);
    if (!reduced()) {
      el.sheet.firstElementChild?.animate(
        [
          { transform: "translateY(-24px)", opacity: 0 },
          { transform: "translateY(4px)", opacity: 1, offset: 0.6 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 220, easing: "steps(6, end)" },
      );
    }
    el.close.focus();
  }
  function closeHow(): void {
    if (el.sheet.hidden) return;
    el.sheet.hidden = true;
    clearInterval(howTimer);
    el.how.setAttribute("aria-expanded", "false");
    el.how.focus();
  }
  el.how.addEventListener("click", () => {
    if (el.sheet.hidden) openHow();
    else closeHow();
  });
  el.close.addEventListener("click", closeHow);
  el.sheet.addEventListener("click", (ev) => {
    if (ev.target === el.sheet) closeHow();
  });
  root.addEventListener("keydown", (ev) => {
    if (el.sheet.hidden) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      closeHow();
    } else if (ev.key === "Tab") {
      const f = el.sheet.querySelectorAll<HTMLElement>("button, summary, a");
      const first = f[0];
      const last = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
  });

  /* -------------------------------------------------------------- boot */

  el.lock.addEventListener("click", () => void lock());
  // A key sits down on its drop while it's held, and pops back up.
  root.addEventListener("pointerdown", (e) => {
    const k = (e.target as Element | null)?.closest<HTMLElement>(".dl-key");
    if (!k || (k as HTMLButtonElement).disabled) return;
    k.classList.add("is-down");
    const up = () => {
      setTimeout(() => k.classList.remove("is-down"), 40);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const k = (e.target as Element | null)?.closest?.<HTMLElement>(".dl-key");
    if (!k || (k as HTMLButtonElement).disabled) return;
    k.classList.add("is-down");
    setTimeout(() => k.classList.remove("is-down"), 110);
  });

  let resizeT = 0;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeT);
    resizeT = requestAnimationFrame(() => {
      layout();
      placeBanner();
    });
  });
  // The dial and the globe's dark and flash follow the theme.
  new MutationObserver(() => {
    base = null;
    drawDial();
    drawView();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  /* ------------------------------------------------------- the rounds */

  const DATE = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
  });

  function syncMeta(): void {
    if (play === "daily") {
      el.meta.textContent = `No. ${list} \u00b7 ${DATE.format(playDate())}`;
      return;
    }
    const n = Math.max(1, more.played.indexOf(moreAt) + 1);
    el.meta.textContent = `Day ${n} of ${MORE_PER_DAY} today`;
  }

  /**
   * Put a round on the board as far along as `saved` says: everything from
   * the last round goes, and a finished one shows its answer at once, with
   * no sound.
   */
  function loadRound(
    r: Round,
    setPics: typeof pics,
    setFrames: Week[],
    saved: Saved | null,
  ): void {
    gen++;
    cancelAnimationFrame(raf);
    raf = 0;
    stopHold();
    round = r;
    pics = setPics;
    answerDay = dayIndex(r.date);
    year = r.date.slice(0, 4);
    frames = setFrames.map((f) => f.date);
    frameIds = new Map(setFrames.map((f) => [f.date, f]));
    Object.assign(S, {
      used: saved?.used ?? 0,
      shown: 0,
      guess: saved?.guess ?? null,
      done: false,
      busy: false,
      carded: false,
      develop: 0,
      devToken: S.devToken + 1,
      frame: null,
      dim: 0,
      flash: 0,
      tier: 0,
      ans: null,
      result: null,
      framesAsked: false,
    });
    S.banner?.remove();
    S.banner = null;
    el.pops.textContent = "";
    root.classList.remove("ed-done", "ed-carded");
    root.classList.toggle("ed-more", play === "more");
    el.card.hidden = true;
    el.read.textContent = "Pick a date";
    el.read.classList.remove("is-set", "is-tape");
    delete el.read.dataset.tier;
    el.sub.textContent = "";
    el.ring.removeAttribute("aria-disabled");
    el.ring.tabIndex = 0;
    el.ring.setAttribute("aria-valuenow", "1");
    el.ring.setAttribute("aria-valuetext", "No date yet");
    el.lock.disabled = true;
    el.up.textContent = "Up to";
    el.worth.getAnimations?.().forEach((a) => a.cancel());
    el.worth.textContent = count(CAPS[S.used]);
    el.worth.dataset.value = String(CAPS[S.used]);
    img(pics.pic(r, 0));
    syncMeta();
    buildTiles();
    layout();
    if (S.guess !== null) {
      el.read.textContent = shortDay(S.guess);
      el.read.classList.add("is-set");
      el.ring.setAttribute("aria-valuenow", String(S.guess + 1));
      el.ring.setAttribute("aria-valuetext", longDay(S.guess));
      el.lock.disabled = false;
      drawDial();
    }
    if (saved?.done && S.guess !== null) {
      S.done = true;
      root.classList.add("ed-done");
      el.lock.disabled = true;
      el.ring.setAttribute("aria-disabled", "true");
      el.ring.tabIndex = -1;
      S.result = scoreGuess(S.guess, answerDay, S.used);
      settle(S.result);
    } else {
      void show(S.used, false);
      drawDial();
      syncMonths();
      say(
        play === "daily"
          ? `One day on Earth, number ${list}. What's the date?`
          : `More days, ${el.meta.textContent}. What's the date?`,
      );
    }
  }

  function loadDaily(): void {
    play = "daily";
    loadRound(
      data.rounds[index],
      dailyPics,
      data.frames[data.rounds[index].date.slice(0, 4)] ?? [],
      readDay(readStore(STORE), today, checkSaved),
    );
  }

  function loadMore(i: number, saved: Saved | null): void {
    if (!pool) return;
    play = "more";
    moreAt = i;
    const r = pool.rounds[i];
    loadRound(
      r,
      paths(MORE_BASE),
      pool.frames[r.date.slice(0, 4)] ?? [],
      saved,
    );
  }

  /** Deal the next More day, if today's ten aren't used up. */
  function dealMore(): boolean {
    if (!pool) return false;
    flush();
    const i = pickMore(dayOrder(pool.rounds.length, today), more);
    if (i === null) return false;
    more = { ...startMore(more, i), current: null };
    more.played = [...more.played, i];
    moreAt = i;
    const fresh = { used: 0, guess: null, done: false };
    more.current = { i, ...fresh };
    writeStore(MORE_STORE, more);
    loadMore(i, fresh);
    return true;
  }

  /** The keys, the title and the address say which day this is. */
  function showMode(next: Play, fromUser: boolean): void {
    el.modes
      .querySelectorAll<HTMLElement>('[role="radio"]')
      .forEach((o) =>
        o.setAttribute("aria-checked", String(o.dataset.value === next)),
      );
    if (fromUser) {
      const url = `${location.pathname}${location.search}${next === "more" ? "#more-days" : ""}`;
      history.replaceState(history.state, "", url);
    }
  }

  // The mode asked for last: More days changes `play` only once its pool
  // is loaded and a round is on the board.
  let wanted: Play = "daily";
  let switching = 0;

  async function setMode(next: Play, fromUser: boolean): Promise<void> {
    if (next === "more" && toToday()) return;
    flush();
    const ticket = ++switching;
    wanted = next;
    showMode(next, fromUser);
    if (next === "daily") {
      root.classList.remove("ed-loading");
      loadDaily();
      return;
    }
    if (!pool) {
      root.classList.add("ed-loading");
      el.meta.textContent = "Loading more days...";
      try {
        const mod = await import("./earth-day-more.json");
        pool = (mod.default ?? mod) as unknown as EarthMore;
      } catch {
        if (ticket !== switching) return;
        // Today's day is always there. A pool that won't load is usually a
        // deploy that replaced it, so a reload fixes it.
        await setMode("daily", fromUser);
        el.meta.textContent =
          "More days didn't load. Reload the page to try again.";
        return;
      }
      root.classList.remove("ed-loading");
      if (ticket !== switching) return;
    }
    more = readMoreSaved(readStore(MORE_STORE), today, pool.rounds.length);
    const cur = more.current;
    if (cur) {
      if (!more.played.includes(cur.i)) more.played = [...more.played, cur.i];
      loadMore(cur.i, cur);
      persist();
    } else if (!dealMore()) {
      // Ten played and none on the board, which only an edited store can
      // cause. Today's day is still there to play.
      await setMode("daily", false);
      el.meta.textContent = "That's all ten more days for today";
    }
  }

  initUnderlineTabs(el.modes);
  el.modes.addEventListener("utabs:change", (event) => {
    const value = (event as CustomEvent<string>).detail;
    const next: Play = value === "more" ? "more" : "daily";
    if (next !== wanted) {
      pickSound(next === "more" ? 1 : 0);
      void setMode(next, true);
    }
  });
  el.toMore.addEventListener("click", () => {
    press(el.toMore);
    void setMode("more", true).then(() => nextSound());
  });
  el.toDaily.addEventListener("click", () => {
    press(el.toDaily);
    pickSound(0);
    void setMode("daily", true);
  });
  el.nextDay.addEventListener("click", (event) => {
    if (play !== "more" || !S.done) return;
    press(el.nextDay);
    const keyboard = event.detail === 0;
    if (dealMore()) {
      nextSound();
      if (keyboard) el.ring.focus({ preventScroll: true });
    }
  });

  // Browsers start audio only inside a gesture: the first press wakes it.
  const wake = () => {
    unlockSound();
    root.removeEventListener("pointerdown", wake);
    root.removeEventListener("keydown", wake);
  };
  root.addEventListener("pointerdown", wake);
  root.addEventListener("keydown", wake);
  el.how.after(soundKey("dl-key dl-key-small ed-soundkey"));

  void setMode(location.hash === "#more-days" ? "more" : "daily", false);
  void document.fonts?.ready.then(() => {
    layout();
    placeBanner();
  });
}

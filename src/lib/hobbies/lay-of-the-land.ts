/**
 * Lay of the land: a real landscape in pixels, and a world map to pin it on.
 * Four pins. Within 200 miles finds it, and a miss leaves its pin on the map
 * with how many miles off it was and brings a clue. Then the line runs from
 * the last pin to the place, and the view gets its name.
 *
 * Today's view is the same for everyone. More views keeps dealing from the
 * rest, leaving out the ones the days are about to play.
 *
 * The map is the daily puzzles' shared pixel world (pixel-game.ts). The views
 * are one small picture each, a byte a pixel, coloured here for the theme
 * (real-view.ts). The rules are lay-of-the-land-core.ts, the rounds
 * scripts/build-lay-of-the-land.mjs. Bound through [data-ll-*].
 */
import {
  clamp,
  dotted,
  easeInOut,
  easeOut,
  finder,
  flashFrame,
  drawPinMotion,
  isDark,
  now,
  pixelMap,
  planForTier,
  ripple,
  tierRgb,
  tween,
  wait,
  type DrawGeo,
  type MapFrame,
} from "./pixel-game";
import { px } from "./day-list-pixel";
import { countEase, flashAt, hitEnds, ripplesAt } from "./day-list-reveal";
import { paintSky, skyOf } from "./hiking-scene";
import { createPinMotion } from "./pin-drop";
import {
  backKey,
  dayNumber,
  dayOf,
  isYesterday,
  otherName,
  pickMore,
  playDate,
  readDay,
  readMore,
  readStore,
  rememberToday,
  shareText,
  sharesNatively,
  shortDate,
  startMore,
  toToday,
  writeStore,
  type MoreState,
} from "./puzzle-daily";
import { initSet, setKey, setLine } from "./puzzle-set";
import {
  buySound,
  doneSound,
  hitSound,
  lockSound,
  nextSound,
  pickSound,
  soundKey,
  stampSound,
  stopHold,
  tickSound,
  unlockSound,
  wrongSound,
} from "./puzzle-sound";
import { paintKinds } from "./real-view";
import {
  LAND,
  NEAR,
  PINS,
  PIN_COST,
  VERDICTS,
  cluesOf,
  fresh,
  milesOff,
  moreOrder,
  readProgress,
  shareLines,
  standing,
  stateOf,
  tierOff,
  todays,
  type Data,
  type LonLat,
  type Progress,
  type Round,
  type State,
} from "./lay-of-the-land-core";
import built from "./lay-of-the-land.json";
import { count } from "../units";
import { initUnderlineTabs, prefersReducedMotion } from "../motion";
import { covered, whenUncovered } from "../covered";

type Mode = "daily" | "more";
type MoreSaved = MoreState & { current: ({ i: number } & Progress) | null };

const { slug, name: GAME } = LAND;
const STORE = `${slug}-v1`;
const MORE_STORE = `${slug}-more-v1`;
const HASH = "#more-views";
const data = built as unknown as Data;

/** The panels' rim round the view and the map. */
const RIM = 6;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** What a view's kinds of ground are called, for someone who can't see it. */
const GROUND: Record<string, string> = {
  sea: "water",
  tree: "conifer forest",
  broadleaf: "leafy forest",
  jungle: "jungle",
  mesquite: "desert trees",
  scrub: "scrub",
  sage: "dry scrub",
  meadow: "green grass",
  pasture: "pasture",
  dry: "dry grass",
  rock: "grey rock",
  tan: "tan rock",
  red: "red rock",
  basalt: "dark lava rock",
  snow: "snow and ice",
  built: "houses",
};

const pictures = new Map<string, Promise<Uint8ClampedArray>>();
/** A view's bytes, four a pixel with the first the view's. */
function pictureOf(id: string): Promise<Uint8ClampedArray> {
  let got = pictures.get(id);
  if (!got) {
    got = (async () => {
      const img = new Image();
      img.src = `/${slug}/v${data.v}/${id}.webp`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = data.width;
      c.height = data.height;
      const cx = c.getContext("2d", { willReadFrequently: true })!;
      cx.drawImage(img, 0, 0);
      return cx.getImageData(0, 0, data.width, data.height).data;
    })();
    got.catch(() => pictures.delete(id));
    pictures.set(id, got);
  }
  return got;
}

export async function initLayOfTheLand(root: HTMLElement): Promise<void> {
  const day = dayNumber();
  // There's no view from before the puzzle: that day's page is today's.
  if (isYesterday() && day < dayOf(LAND.since)) {
    location.replace(location.pathname);
    return;
  }
  initSet(root);
  const q = <T extends Element = HTMLElement>(sel: string) =>
    root.querySelector<T>(sel)!;
  const ui = q(".dl-ui");
  const title = q("[data-ll-title]");
  const dayEl = q("[data-ll-day]");
  const pic = q("[data-ll-pic]");
  const view = q<HTMLCanvasElement>("[data-ll-canvas]");
  const nameEl = q("[data-ll-name]");
  const mapBox = q("[data-ll-mapbox]");
  const surface = q("[data-ll-map]");
  const labels = q("[data-ll-labels]");
  const hand = q("[data-ll-hand]");
  const worth = q("[data-ll-worth]");
  const lives = q("[data-ll-lives]");
  const say = q("[data-ll-say]");
  const cluesEl = q("[data-ll-clues]");
  const lockBtn = q<HTMLButtonElement>("[data-ll-lock]");
  const showBtn = q<HTMLButtonElement>("[data-ll-show]");
  const card = q("[data-ll-card]");
  const cardKeys = q("[data-ll-card-keys]");
  const announce = q("[data-ll-announce]");
  const howBtn = q<HTMLButtonElement>("[data-ll-how]");
  const howPanel = q("[data-ll-howpanel]");
  const modes = q("[data-ll-modes]");

  const reduced = () => prefersReducedMotion();
  const phone = () => innerWidth < 760 || innerHeight < 521;
  const stacked = () => innerWidth < 980;
  const side = () => innerHeight <= 520 && innerWidth / innerHeight >= 4 / 3;

  const today = todays(data, day);
  let mode: Mode = "daily";
  let round: Round = data.rounds[today.i];
  let p: Progress = fresh();
  let st: State = stateOf(round, p);
  let more: MoreSaved = { ...readMore(null, day), current: null };
  /** Bumped by every new view, so the last one's motion stops touching this one. */
  let gen = 0;
  let busy = false;
  let bytes: Uint8ClampedArray | null = null;
  /** The pin being placed, not locked in yet. */
  let pin: LonLat | null = null;
  const pins = createPinMotion(now);
  /** The answer on the map, as far along as it's drawn. */
  let ans: {
    from: LonLat | null;
    line: number;
    find: number;
    hitAt: number;
  } | null = null;
  let marks: { el: HTMLElement; at: LonLat }[] = [];
  let ready = false;

  const place = (): LonLat => ({ lon: round.at[0], lat: round.at[1] });

  /* ------------------------------------------------------------ the view */

  /** The view's crop on this screen: whole screen pixels to each of its own. */
  let crop = { n: 1, y0: 0 };
  function paintPicture(): void {
    const dpr = devicePixelRatio || 1;
    const w = Math.max(1, (pic.clientWidth - RIM * 2) * dpr);
    const h = Math.max(1, (pic.clientHeight - RIM * 2) * dpr);
    // About 480 of its pixels across a laptop and 400 across a phone, and
    // never more than there are.
    const n = Math.max(
      1,
      Math.round(w / (stacked() ? 400 : 480)),
      Math.ceil(w / data.width),
    );
    const W = Math.ceil(w / n);
    const H = Math.ceil(h / n);
    // The horizon a third of the way up, lower if the land's too tall for
    // that, with sky over it for the name.
    const low = data.horizon + Math.max(16, Math.round(H * 0.3));
    const y0 = Math.min(
      Math.min(data.height, low) - H,
      round.high - Math.round(H * (stacked() ? 0.12 : 0.24)),
    );
    crop = { n: n / dpr, y0 };
    view.width = W;
    view.height = H;
    view.style.width = `${(W * n) / dpr}px`;
    view.style.height = `${(H * n) / dpr}px`;
    const ctx = view.getContext("2d")!;
    const img = ctx.createImageData(W, H);
    const dark = isDark();
    const sky = skyOf({}, dark);
    const f = { W, H, d: img.data };
    paintSky(f, sky, data.horizon - y0, dark);
    if (bytes) {
      const x0 = Math.round((data.width - W) / 2);
      const land = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) {
        const sy = Math.min(data.height - 1, y + y0);
        if (sy < 0) continue;
        const from = (sy * data.width + x0) * 4;
        land.set(bytes.subarray(from, from + W * 4), y * W * 4);
      }
      paintKinds(land, 4, f, round.kinds, sky[sky.length - 1], dark);
    }
    ctx.putImageData(img, 0, 0);
    placeName();
  }
  /** Its name, sat just over its top once it's known, or in a phone's corner. */
  function placeName(): void {
    if (nameEl.hidden) return;
    if (stacked()) {
      const x = nameEl.offsetWidth / 2 - pic.clientWidth / 2 + RIM + 7;
      const y = pic.clientHeight - nameEl.offsetHeight - RIM - 9;
      nameEl.style.transform = `translate(calc(-50% + ${Math.round(x)}px), ${Math.round(y)}px)`;
      return;
    }
    const top = RIM + (round.y - crop.y0) * crop.n - nameEl.offsetHeight - 14;
    const y = clamp(top, RIM + 7, pic.clientHeight - nameEl.offsetHeight - 12);
    nameEl.style.transform = `translate(-50%, ${Math.round(y)}px)`;
  }

  /* ------------------------------------------------------------ the map */

  function sizeUp(): void {
    const z = stacked()
      ? 1
      : clamp(Math.min(innerWidth / 1440, innerHeight / 900), 1, 1.6);
    root.style.setProperty("--ll-z", z.toFixed(3));
    const room = ui.clientHeight - 50;
    root.style.setProperty("--pic-h", `${Math.round(room * 0.4)}px`);
    title.style.setProperty("--z", z.toFixed(3));
  }
  sizeUp();
  const map = pixelMap({
    canvas: q<HTMLCanvasElement>("[data-ll-map] canvas"),
    surface,
    // The whole world shows, stretched a little one way or the other.
    maxAspect: 2.35,
    pixelScale: () => (phone() ? 0.5 : 0.25),
    focusPoint: () => pin,
    onTap: (at) => {
      if (st.done || busy) return;
      placePin(at, "tap");
    },
    onView: () => ready && placeMarks(),
    draw,
  });
  if (!map) return;
  const m = map;
  ready = true;

  /** A locked pin: a square of its colour with a dark edge. */
  function spot(f: MapFrame, g: DrawGeo, at: LonLat, mi: number): void {
    const c = g.at(at.lon, at.lat);
    const r = phone() ? 2 : 1;
    const col = tierRgb(tierOff(mi));
    for (let y = -r - 1; y <= r + 1; y++)
      for (let x = -r - 1; x <= r + 1; x++)
        px(
          f,
          c.x + x,
          c.y + y,
          Math.max(Math.abs(x), Math.abs(y)) > r ? f.P.ink : col,
        );
  }

  function draw(f: MapFrame, g: DrawGeo): boolean {
    if (!ready) return false;
    const t = now();
    let moving = false;
    p.pins.forEach(([lon, lat], i) => {
      if (st.off[i] !== undefined) spot(f, g, { lon, lat }, st.off[i]);
    });
    if (ans) {
      const end = g.at(round.at[0], round.at[1]);
      if (ans.from && ans.line > 0) {
        const a = g.at(ans.from.lon, ans.from.lat);
        dotted(
          f,
          a.x,
          a.y,
          Math.round(a.x + (end.x - a.x) * ans.line),
          Math.round(a.y + (end.y - a.y) * ans.line),
          f.P.ring,
        );
      }
      if (ans.find > 0)
        finder(
          f,
          { x0: end.x - 2, y0: end.y - 2, x1: end.x + 2, y1: end.y + 2 },
          ans.find,
        );
      if (ans.hitAt) {
        const plan = planForTier(st.tier);
        const ms = t - ans.hitAt;
        const reach = Math.max(12, Math.min(f.W, f.H) * 0.3);
        for (const k of ripplesAt(plan, ms))
          ripple(
            f,
            end.x,
            end.y,
            Math.round(3 + (reach - 3) * easeOut(k)),
            tierRgb(st.tier),
            k > 0.55,
          );
        flashFrame(f, tierRgb(st.tier), flashAt(plan, ms));
        if (ms < hitEnds(plan) + 120) moving = true;
      }
    }
    return drawPinMotion(f, g, pins, pin) || moving;
  }

  function mark(text: string, at: LonLat, tier: number | null): HTMLElement {
    const el = document.createElement("span");
    el.className = `ll-mark dl-px15${tier === null ? " is-place" : ""}`;
    if (tier !== null) el.dataset.tier = String(tier);
    el.textContent = text;
    labels.append(el);
    marks.push({ el, at });
    placeMarks();
    return el;
  }
  function placeMarks(): void {
    const W = labels.clientWidth;
    const H = labels.clientHeight;
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    // The place's own name goes down first, and the pins' keep clear of it.
    for (const { el, at } of [...marks].reverse()) {
      const c = m.project(at.lon, at.lat);
      el.hidden = c.x < -8 || c.y < -8 || c.x > W + 8 || c.y > H + 8;
      if (el.hidden) continue;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const gap = phone() ? 9 : 14;
      const spots = [
        [c.x - w / 2, c.y - h - gap],
        [c.x - w / 2, c.y + gap],
        [c.x + gap, c.y - h / 2],
        [c.x - w - gap, c.y - h / 2],
      ].map(([x, y]) => ({
        x: Math.round(clamp(x, 5, W - w - 8)),
        y: Math.round(clamp(y, 5, H - h - 8)),
        w,
        h,
      }));
      const over = (a: (typeof spots)[number]) =>
        taken.reduce(
          (sum, b) =>
            sum +
            Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
              Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)),
          a.x < c.x && a.x + a.w > c.x && a.y < c.y && a.y + a.h > c.y
            ? 4e3
            : 0,
        );
      const best = spots.reduce((a, b) => (over(b) < over(a) ? b : a));
      taken.push({ ...best, w: w + 8, h: h + 8 });
      el.style.transform = `translate(${best.x}px, ${best.y}px)`;
    }
  }
  function clearMarks(): void {
    for (const { el } of marks) el.remove();
    marks = [];
  }
  const markPin = (i: number) =>
    mark(
      `${count(st.off[i])} mi`,
      { lon: p.pins[i][0], lat: p.pins[i][1] },
      tierOff(st.off[i]),
    );

  /* ------------------------------------------------------------ the hand */

  function tell(text?: string): void {
    say.textContent =
      text ??
      (pin
        ? "Move it, or lock it in"
        : p.pins.length
          ? "Try somewhere else"
          : "Where in the world is this?");
  }
  function syncHand(): void {
    lives.innerHTML = Array.from({ length: PINS }, (_, i) =>
      i < st.off.length
        ? `<i class="is-gone" data-tier="${tierOff(st.off[i])}"></i>`
        : "<i></i>",
    ).join("");
    const left = PINS - st.off.length;
    lives.setAttribute("aria-label", `${plural(left, "pin")} left`);
    const clues = cluesOf(round).slice(0, st.off.length);
    cluesEl.hidden = !clues.length;
    cluesEl.innerHTML = clues.map((c) => `<li>${esc(c)}</li>`).join("");
    lockBtn.disabled = !pin || busy || st.done;
    showBtn.disabled = busy || st.done;
  }
  function pop(host: HTMLElement, text: string): void {
    if (reduced()) return;
    const el = document.createElement("span");
    el.className = "ll-pop dl-px25";
    el.setAttribute("aria-hidden", "true");
    el.textContent = text;
    host.append(el);
    const a = el.animate(
      [
        { transform: "translateY(6px) scale(1.4)", opacity: 1 },
        { transform: "translateY(0) scale(1)", opacity: 1, offset: 0.2 },
        { transform: "translateY(-12px)", opacity: 1, offset: 0.65 },
        { transform: "translateY(-24px)", opacity: 0 },
      ],
      { duration: 760, easing: "steps(10, end)", fill: "forwards" },
    );
    a.onfinish = a.oncancel = () => el.remove();
  }
  let worthRun = 0;
  function setWorth(to: number, animate: boolean): void {
    const run = ++worthRun;
    const from = Number(worth.textContent?.replace(/,/g, "")) || 0;
    if (!animate || reduced()) {
      worth.textContent = count(to);
      return;
    }
    void tween(
      320,
      (k) => {
        if (run === worthRun)
          worth.textContent = count(
            Math.round((from + (to - from) * k) / 10) * 10,
          );
      },
      (k) => Math.round(k * 6) / 6,
    );
  }

  /* ------------------------------------------------------------ the pin */

  const coords = (at: LonLat) =>
    `${Math.abs(at.lat).toFixed(1)}\u00b0 ${at.lat >= 0 ? "north" : "south"}, ${Math.abs(at.lon).toFixed(1)}\u00b0 ${at.lon >= 0 ? "east" : "west"}`;

  function placePin(next: LonLat, how: "tap" | "key"): void {
    const was = pin;
    pin = {
      lon: ((((next.lon + 180) % 360) + 360) % 360) - 180,
      lat: clamp(next.lat, -85, 85),
    };
    if (how === "tap") {
      pins.drop(pin, was);
      pickSound(was ? 1 : 0);
    } else pins.slide(pin);
    lockBtn.disabled = false;
    tell();
    m.redraw();
    announce.textContent = `Pin at ${coords(pin)}.`;
  }

  function lock(): void {
    if (!pin || busy || st.done) return;
    const at = pin;
    p = { ...p, pins: [...p.pins, [+at.lon.toFixed(3), +at.lat.toFixed(3)]] };
    st = stateOf(round, p);
    save();
    pin = null;
    pins.tapNear(at);
    lockSound();
    if (st.done) return void finish(true, at);
    const i = p.pins.length - 1;
    const mi = st.off[i];
    wrongSound();
    pop(lives, `\u2212${count(PIN_COST)}`);
    setWorth(st.upTo, true);
    syncHand();
    tell(`${count(mi)} miles off`);
    const el = markPin(i);
    if (!reduced())
      el.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 160,
        easing: "steps(3, end)",
      });
    const newest = cluesEl.lastElementChild as HTMLElement | null;
    if (newest && !reduced())
      newest.animate(
        [
          { transform: "scaleY(0.1)" },
          { transform: "scaleY(1.08)", offset: 0.7 },
          { transform: "none" },
        ],
        { duration: 200, easing: "steps(5, end)" },
      );
    m.redraw();
    announce.textContent = `${count(mi)} miles off. ${cluesOf(round)[i]}. ${plural(PINS - st.off.length, "pin")} left.`;
  }
  lockBtn.addEventListener("click", lock);
  showBtn.addEventListener("click", () => {
    if (busy || st.done) return;
    buySound();
    p = { ...p, shown: true };
    st = stateOf(round, p);
    pin = null;
    save();
    void finish(true, null);
  });

  surface.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Enter") {
      e.preventDefault();
      lock();
      return;
    }
    const way = (
      {
        ArrowUp: [0, 1],
        ArrowDown: [0, -1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
      } as Record<string, [number, number]>
    )[e.key];
    if (!way) return;
    e.preventDefault();
    if (st.done || busy) {
      const by = (e.shiftKey ? 0.5 : 0.15) * m.width;
      m.panBy(way[0] * by, -way[1] * by);
      return;
    }
    if (!pin) return placePin(m.unproject(m.width / 2, m.height / 2), "tap");
    const step = Math.max(0.05, (e.shiftKey ? 15 : 4) / m.view.k);
    placePin(
      { lon: pin.lon + way[0] * step, lat: pin.lat + way[1] * step },
      "key",
    );
    m.show(pin);
  });
  root.querySelectorAll<HTMLButtonElement>("[data-ll-zoom]").forEach((b) => {
    b.addEventListener("click", () =>
      m.zoomBy(b.dataset.llZoom === "in" ? 2 : 0.5),
    );
  });

  /* ------------------------------------------------------------ the result */

  function save(): void {
    if (mode === "daily") return writeStore(STORE, { day, ...p });
    if (!more.current) return;
    more.current = { i: more.current.i, ...p };
    writeStore(MORE_STORE, more);
  }
  const moreLeft = () =>
    pickMore(moreOrder(data, day), more, Infinity) !== null;
  const moreN = () =>
    more.current
      ? Math.max(1, more.played.indexOf(more.current.i) + 1)
      : more.played.length;
  const kicker = () =>
    mode === "daily"
      ? `${GAME} ${today.list} \u00b7 ${shortDate()}`
      : `More views \u00b7 number ${moreN()} today`;

  function fillCard(): void {
    q("[data-ll-kicker]").textContent = kicker();
    q("[data-ll-card-name]").textContent = round.name;
    q("[data-ll-card-where]").textContent =
      round.where[0].toUpperCase() + round.where.slice(1);
    const stood = q("[data-ll-stood]");
    stood.innerHTML = `${esc(standing(round))} <a target="_blank" rel="noopener">Read about it</a>`;
    stood.querySelector("a")!.href = round.url;
    const how = st.found
      ? st.off.length === 1
        ? "Found with your first pin"
        : `Found with pin ${st.off.length}`
      : st.off.length
        ? "Your closest pin"
        : "No pins placed";
    const near = st.off.length ? `${count(Math.min(...st.off))} mi off` : "";
    q("[data-ll-points]").innerHTML =
      `<dt>${how}</dt><dd>${near}</dd>` +
      `<dt class="is-total">Score</dt><dd class="is-total" data-ll-total>0</dd>`;
    fillKeys();
  }
  /** "4 today, 15,300 points", once there's more than one to add up. */
  function moreSoFar(): string {
    const all = Object.values(more.scores);
    const points = all.reduce((a, b) => a + b, 0);
    return all.length > 1 ? `${all.length} today, ${count(points)} points` : "";
  }
  function fillKeys(): void {
    const key = (what: string, text: string, amber = false) =>
      `<button type="button" class="dl-key dl-key-small${amber ? " dl-key-amber" : ""}" data-ll-${what}>${text}</button>`;
    const total = q("[data-ll-more-total]");
    const back = backKey("dl-key dl-key-small");
    let words = "";
    if (mode === "daily") {
      cardKeys.innerHTML =
        setKey(slug, "dl-key dl-key-small dl-key-amber") +
        key("to-more", otherName("view")) +
        key("copy", sharesNatively() ? "Share result" : "Copy result") +
        back;
      words = setLine();
    } else if (moreLeft()) {
      words = moreSoFar();
      cardKeys.innerHTML =
        key("next", "Next view", true) + key("to-daily", "Today's view") + back;
    } else {
      words = `${moreSoFar()}. That's every one there is today`;
      cardKeys.innerHTML = key("to-daily", "Today's view", true) + back;
    }
    total.innerHTML = words;
    total.hidden = !words;
  }

  function makeBanner(): HTMLElement {
    const el = document.createElement("div");
    el.className = "dl-banner";
    el.dataset.tier = String(st.tier);
    el.innerHTML = `<b class="dl-px25"></b><span class="dl-px15"></span>`;
    el.children[0].textContent = VERDICTS[st.tier];
    el.children[1].textContent = `${count(st.score)} points`;
    ui.append(el);
    return el;
  }

  /** Slide the title and the keys off, or back on. */
  async function panels(on: boolean, animate: boolean): Promise<void> {
    const down = stacked() && !side();
    const off = [
      { el: title, to: down ? "translateY(-130%)" : "translateX(-120%)" },
      { el: hand, to: down ? "translateY(130%)" : "translateX(-120%)" },
    ];
    if (on) for (const { el } of off) el.hidden = false;
    if (animate && !reduced())
      await Promise.all(
        off.map(({ el, to }) => {
          const a = el.animate(
            on
              ? [{ transform: to }, { transform: "none" }]
              : [{ transform: "none" }, { transform: to }],
            {
              duration: on ? 220 : 160,
              easing: on ? "cubic-bezier(0.23, 1, 0.32, 1)" : "ease-in",
            },
          );
          return a.finished.catch(() => undefined);
        }),
      );
    if (!on) for (const { el } of off) el.hidden = true;
  }

  /** The map framed on the place, with the last pin in it if that's near. */
  function frame(from: LonLat | null, animate: boolean): Promise<void> {
    const at = place();
    const mi = from ? milesOff(round, from) : Infinity;
    const pts = from && mi < 3000 ? [at, from] : [at];
    const box = {
      w: Math.min(...pts.map((v) => v.lon)) - 7,
      e: Math.max(...pts.map((v) => v.lon)) + 7,
      s: Math.max(-80, Math.min(...pts.map((v) => v.lat)) - 5),
      n: Math.min(82, Math.max(...pts.map((v) => v.lat)) + 5),
    };
    return m.fit(box, {
      animate: animate && !reduced(),
      ms: 700,
      room: { top: phone() ? 26 : 44, bottom: 20, right: 0 },
    });
  }

  /** The line to the place, its name, then the result. */
  async function finish(animate: boolean, from: LonLat | null): Promise<void> {
    const g = gen;
    const live = () => g === gen;
    busy = true;
    syncHand();
    if (mode === "daily") rememberToday(slug, day, st.score);
    else if (more.current) {
      more.scores[String(more.current.i)] = st.score;
      save();
    }
    const lastOfDay = mode === "more" && !moreLeft();
    const moving = animate && !reduced();
    const last = p.pins.at(-1);
    from ??= last ? { lon: last[0], lat: last[1] } : null;
    ans = { from, line: 0, find: 0, hitAt: 0 };
    if (animate && st.off.length && last) markPin(st.off.length - 1);
    if (moving && st.found) await wait(180);
    await frame(from, animate);
    if (!live() || !ans) return;
    if (moving) {
      await tween(
        from ? 420 : 0,
        (k) => {
          if (!live() || !ans) return;
          ans.line = k;
          m.redraw();
        },
        easeInOut,
      );
      await tween(300, (k) => {
        if (!live() || !ans) return;
        ans.find = k;
        m.redraw();
      });
      if (!live() || !ans) return;
      ans.hitAt = now();
    }
    ans.line = ans.find = 1;
    if (animate) hitSound(st.tier);
    m.redraw();
    mark(round.name, place(), null);
    nameEl.textContent = round.name;
    nameEl.hidden = false;
    placeName();
    if (moving) {
      nameEl.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 160,
        easing: "steps(3, end)",
      });
      await wait(st.found ? 420 : 700);
      if (!live()) return;
    }

    setHow(false);
    fillCard();
    await panels(false, animate);
    if (!live()) return;
    root.classList.add("ll-done");
    card.hidden = false;
    const banner = makeBanner();
    if (animate) {
      announce.textContent = `${VERDICTS[st.tier]}. ${round.name}, ${round.where}. ${count(st.score)} points.`;
      q("[data-ll-card-name]").focus({ preventScroll: true });
    }
    if (moving) {
      // Laid out and painted just off the screen, with nothing moving, and only
      // then sent in.
      banner.style.transform = "translateY(-130%)";
      const up = stacked() && !side();
      card.style.transform = up ? "translateY(130%)" : "translateX(-120%)";
      banner.style.willChange = card.style.willChange = "transform";
      for (let i = 0; i < 5; i++) await nextFrame();
      banner.style.transform = card.style.transform = "";
      if (!live()) return;
      window.setTimeout(stampSound, 120);
      banner.animate(
        [
          { transform: "translateY(-110%)" },
          { transform: "translateY(16px)", offset: 0.4 },
          { transform: "translateY(-5px)", offset: 0.62 },
          { transform: "translateY(0)" },
        ],
        { duration: 300, easing: "steps(8, end)", fill: "backwards" },
      );
      card.animate(
        [
          { transform: up ? "translateY(110%)" : "translateX(-115%)" },
          {
            transform: up ? "translateY(-8px)" : "translateX(10px)",
            offset: 0.7,
          },
          { transform: "none" },
        ],
        { duration: 320, easing: "steps(12, end)" },
      );
    }
    const total = q("[data-ll-total]");
    if (!moving) {
      total.textContent = count(st.score);
      if (animate && lastOfDay) doneSound();
      return;
    }
    await wait(260);
    const plan = planForTier(st.tier);
    const ms = Math.min(plan.count, 500 + st.score / 4);
    await tween(
      ms,
      (k) => {
        if (!live()) return;
        const text = count(
          k >= 1
            ? st.score
            : Math.floor((st.score * countEase(plan, k)) / 10) * 10,
        );
        if (text !== total.textContent && st.score)
          tickSound(0.6 + 0.4 * k, true);
        total.textContent = text;
      },
      (k) => {
        const steps = Math.max(6, Math.round(ms / 40));
        return Math.round(k * steps) / steps;
      },
    );
    if (live() && lastOfDay) doneSound();
  }

  async function share(btn: HTMLButtonElement): Promise<void> {
    const label = btn.textContent!;
    const text = shareText(
      GAME,
      today.list,
      playDate(),
      shareLines(round, p),
      `trumanbrown.com/hobbies/${slug}`,
    );
    if (sharesNatively()) {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === "AbortError") return;
      }
    }
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = false;
    }
    btn.textContent = ok ? "Copied" : "Couldn't copy";
    window.setTimeout(() => {
      btn.textContent = label;
    }, 1800);
  }
  cardKeys.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!b) return;
    if (b.matches("[data-ll-copy]")) return void share(b);
    nextSound();
    if (b.matches("[data-ll-to-more]")) setMode("more", true);
    else if (b.matches("[data-ll-to-daily]")) setMode("daily", true);
    else if (b.matches("[data-ll-next]")) dealMore();
  });

  /* ------------------------------------------------------------ keys */

  // Browsers only start sound inside a gesture.
  let woke = false;
  const wake = () => {
    if (woke) return;
    woke = true;
    unlockSound();
  };
  root.addEventListener("pointerdown", wake);
  root.addEventListener("keydown", wake);
  // Every key presses the moment it's touched, not on release.
  root.addEventListener("pointerdown", (e) => {
    const k = (e.target as Element).closest<HTMLButtonElement>(".dl-key");
    if (!k || k.disabled) return;
    k.classList.add("is-down");
    const up = () => {
      k.classList.remove("is-down");
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  });

  function setHow(open: boolean): void {
    howPanel.hidden = !open;
    howBtn.setAttribute("aria-expanded", String(open));
    if (open) q<HTMLButtonElement>("[data-ll-how-close]").focus();
  }
  howBtn.addEventListener("click", () => setHow(howPanel.hidden));
  const closeHow = () => {
    setHow(false);
    howBtn.focus();
  };
  q("[data-ll-how-close]").addEventListener("click", closeHow);
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !howPanel.hidden) closeHow();
  });

  /* ------------------------------------------------------------ rounds */

  /** Resolves once the hobby scene that opened the page has gone. */
  const uncovered = new Promise<void>((resolve) => {
    if (covered()) whenUncovered(resolve);
    else resolve();
  });

  /** Put a view on the board, as far along as `saved` says. */
  async function loadView(next: Round, saved: Progress): Promise<void> {
    const g = ++gen;
    stopHold();
    round = next;
    p = saved;
    st = stateOf(round, p);
    busy = false;
    pin = null;
    ans = null;
    bytes = null;
    clearMarks();
    nameEl.hidden = true;
    dayEl.textContent = kicker();
    ui.querySelectorAll(".dl-banner").forEach((el) => el.remove());
    const back = root.classList.contains("ll-done");
    root.classList.remove("ll-done");
    card.hidden = true;
    card.style.willChange = "";
    void panels(true, back);
    setWorth(st.upTo, false);
    syncHand();
    tell();
    layOut();
    void m.reset(back && !reduced());
    try {
      const got = await pictureOf(round.id);
      if (g !== gen) return;
      bytes = got;
    } catch {
      if (g === gen)
        tell("The view didn't load. Reload the page to try again.");
      return;
    }
    const seen = [
      ...new Set(round.kinds.map((k) => GROUND[k]).filter(Boolean)),
    ];
    view.setAttribute(
      "aria-label",
      `A real landscape in pixels, looking ${round.facing}, with ${seen.slice(0, 5).join(", ")}`,
    );
    paintPicture();
    st.off.forEach((_, i) => markPin(i));
    m.redraw();
    if (st.done) return finish(false, null);
    announce.textContent = "Where in the world is this view?";
    await uncovered;
    if (g !== gen || reduced() || p.pins.length) return;
    pickSound(1);
    view.animate(
      [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0 0)" }],
      { duration: 420, easing: "steps(18, end)" },
    );
  }

  /** Deal the next More view: one this browser has never started, if any. */
  function dealMore(): boolean {
    const i = pickMore(moreOrder(data, day), more, Infinity);
    if (i == null) return false;
    more = { ...startMore(more, i), current: null };
    more.played = [...more.played, i];
    more.current = { i, ...fresh() };
    writeStore(MORE_STORE, more);
    void loadView(data.rounds[i], fresh());
    return true;
  }

  let wanted: Mode = "daily";
  function setMode(next: Mode, fromUser: boolean): void {
    if (next === "more" && toToday()) return;
    wanted = next;
    modes
      .querySelectorAll<HTMLElement>('[role="radio"]')
      .forEach((o) =>
        o.setAttribute("aria-checked", String(o.dataset.value === next)),
      );
    if (fromUser)
      history.replaceState(
        history.state,
        "",
        `${location.pathname}${location.search}${next === "more" ? HASH : ""}`,
      );
    mode = next;
    if (next === "daily") {
      const saved = readDay(readStore(STORE), day, readProgress);
      void loadView(data.rounds[today.i], saved ?? fresh());
      return;
    }
    const raw = readStore(MORE_STORE) as MoreSaved | null;
    const state = readMore(raw, day);
    const i = raw?.current?.i;
    let current: MoreSaved["current"] =
      typeof i === "number" && data.rounds[i]
        ? { i, ...readProgress(raw!.current) }
        : null;
    // One left half played carries over as the day's first.
    if (current && raw!.day !== day) {
      if (stateOf(data.rounds[current.i], current).done) current = null;
      else state.played = [current.i];
    }
    more = { ...state, current };
    if (current) void loadView(data.rounds[current.i], { ...current });
    else dealMore();
  }

  initUnderlineTabs(modes);
  modes.addEventListener("utabs:change", (event) => {
    const next: Mode =
      (event as CustomEvent<string>).detail === "more" ? "more" : "daily";
    if (next === wanted) return;
    nextSound();
    setMode(next, true);
  });
  q("[data-ll-trow]").append(soundKey("dl-key dl-key-small"));

  /* ------------------------------------------------------------ sizes */

  /** The view and the map for the room there is now. */
  function layOut(): void {
    sizeUp();
    paintPicture();
    m.measure();
    placeMarks();
  }
  let relay = 0;
  let size = "";
  const watch = new ResizeObserver(() => {
    const next = `${pic.clientWidth}x${pic.clientHeight}x${mapBox.clientWidth}x${mapBox.clientHeight}`;
    if (next === size) return;
    size = next;
    cancelAnimationFrame(relay);
    relay = requestAnimationFrame(() => {
      layOut();
      if (root.classList.contains("ll-done") && ans)
        void frame(ans.from, false);
    });
  });
  watch.observe(pic);
  watch.observe(mapBox);
  addEventListener("resize", sizeUp);
  new MutationObserver(paintPicture).observe(document.documentElement, {
    attributeFilter: ["class"],
  });

  setMode(location.hash === HASH ? "more" : "daily", false);

  // For the checks in a browser: the view, and any one of them put on the board.
  (window as unknown as { __ll: unknown }).__ll = {
    near: NEAR,
    round: () => round,
    state: () => ({ ...st, busy, mode }),
    names: () => data.rounds.map(({ name }) => name),
    pin: (lon: number, lat: number) => placePin({ lon, lat }, "tap"),
    load(name: string) {
      mode = "more";
      more = { ...more, current: null };
      return loadView(
        data.rounds.find((r) => r.name === name)!,
        fresh(),
      );
    },
  };
}

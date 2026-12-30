/**
 * Getting warmer's page: the globe, the box you type in, the guesses with the
 * nearest at the top, the hints and the answer's card. The rules are
 * getting-warmer-core.ts, the globe warm-globe.ts, and the miles and the
 * outlines are built by scripts/build-getting-warmer.mjs.
 *
 * Today's country is the same for everyone. More countries keeps dealing from
 * the rest, leaving out the ones the daily list is about to play. Each answer's
 * miles are a file of their own, so the page loads about 1 KB of them, and the
 * world's outlines come as one piece after the page. Bound through [data-gw-*].
 */
import {
  darken,
  easeOut,
  flashFrame,
  now,
  planForTier,
  ripple,
  tierRgb,
  tween,
  wait,
} from "./pixel-game";
import {
  countEase,
  crawl,
  flashAt,
  hitEnds,
  ripplesAt,
} from "./day-list-reveal";
import { hexRgb, type RGB } from "./day-list-tints";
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
  holdSound,
  lockSound,
  nextSound,
  pickSound,
  soundKey,
  stampSound,
  stopHold,
  tickSound,
  unlockSound,
  unpickSound,
} from "./puzzle-sound";
import type { Suggestion } from "./good-neighbors-core";
import {
  aboutPlace,
  countryNamed,
  isPlace,
  lookUp,
  moreNames,
  placeNamed,
  type Place,
} from "./getting-warmer-names";
import {
  GUESS_COST,
  HEAT,
  HINTS,
  TOUCHING,
  VERDICTS,
  WARMER,
  byNearness,
  fresh,
  heatOf,
  moreOrder,
  readCurrent,
  readProgress,
  saidMiles,
  shareLines,
  shortMiles,
  stateOf,
  tierOf,
  todays,
  turnOf,
  type Answer,
  type Country,
  type Data,
  type Hint,
  type Progress,
  type State,
} from "./getting-warmer-core";
import { HEAT_HEX } from "./warm-colors";
import { createWarmGlobe, type PackedWorld } from "./warm-globe";
import { count } from "../units";
import { initUnderlineTabs, prefersReducedMotion } from "../motion";
import { covered, whenUncovered } from "../covered";
import built from "./getting-warmer.json";

const data = built as unknown as Data;
const answers = import.meta.glob<{ default: Answer }>(
  "./getting-warmer-far/*.json",
);
const RELIEF = "/getting-warmer/v1/relief.webp";

type Mode = "daily" | "more";
type MoreSaved = MoreState & { current: ({ i: number } & Progress) | null };

/** How long the globe takes to turn to a guess, and to the answer. */
const TURN_MS = 690;
const FIND_MS = 900;
/**
 * How long a guess's miles run, from freezing to touching, and for the answer
 * itself: the nearer, the longer it's kept to itself.
 */
const RUN_MS = [330, 420, 540, 720, 980, 1300, 1600, 2100] as const;
/** From here up the globe darkens round it as they run. */
const HUSH_FROM = 4;
/** Where the first guess's miles start from. */
const FAR_MILES = 9000;

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

export async function initGettingWarmer(root: HTMLElement): Promise<void> {
  const STORE = `${WARMER.slug}-v1`;
  const MORE_STORE = `${WARMER.slug}-more-v1`;
  const HASH = "#more-countries";
  const day = dayNumber();
  // There's no round from before the puzzle: that day's page is today's.
  if (isYesterday() && day < dayOf(WARMER.since)) {
    location.replace(location.pathname);
    return;
  }
  initSet(root);
  const q = <T extends Element = HTMLElement>(sel: string) =>
    root.querySelector<T>(sel)!;
  const surface = q("[data-gw-map]");
  const canvas = q<HTMLCanvasElement>("[data-gw-map] canvas");
  const labels = q("[data-gw-labels]");
  const ui = q(".dl-ui");
  const title = q(".gw-title");
  const dayEl = q("[data-gw-day]");
  const worth = q("[data-gw-worth]");
  const score = q(".gw-score");
  const guesses = q(".gw-guesses");
  const rows = q("[data-gw-rows]");
  const foot = q("[data-gw-foot]");
  const viewBtn = q<HTMLButtonElement>("[data-gw-view]");
  const say = q("[data-gw-say]");
  const hintsEl = q("[data-gw-hints]");
  const form = q<HTMLFormElement>("[data-gw-form]");
  const input = q<HTMLInputElement>("[data-gw-input]");
  const listEl = q("[data-gw-list]");
  const goBtn = q<HTMLButtonElement>("[data-gw-go]");
  const showBtn = q<HTMLButtonElement>("[data-gw-show]");
  const card = q("[data-gw-card]");
  const cardKeys = q("[data-gw-card-keys]");
  const announce = q("[data-gw-announce]");
  const howBtn = q<HTMLButtonElement>("[data-gw-how]");
  const howPanel = q("[data-gw-howpanel]");
  const modes = q("[data-gw-modes]");
  const hintKeys = hintsEl.innerHTML;

  const index = new Map(data.names.map((n, i) => [n.c, i]));
  const nameOf = (c: string): Country => data.names[index.get(c)!];
  /** "The Netherlands", "the Netherlands". */
  const said = (c: string) => `${nameOf(c).the ? "the " : ""}${nameOf(c).n}`;
  const reduced = () => prefersReducedMotion();
  const stacked = () => innerWidth < 980;
  const side = () => innerHeight <= 520 && innerWidth / innerHeight >= 4 / 3;
  const touch = matchMedia("(pointer: coarse)");
  const today = todays(data, day);

  /* ------------------------------------------------------------ the round */

  let mode: Mode = "daily";
  let i = today.i;
  let code = data.rounds[i].c;
  let answer: Answer = { mi: [], in: "", facts: [] };
  let p: Progress = fresh();
  let st: State = stateOf(code, p);
  /** Bumped by every new round, so the last one's motion stops touching this one. */
  let gen = 0;
  let more: MoreSaved = { ...readMore(null, day), current: null };
  /** While something plays that a guess would land in the middle of. */
  let busy = true;
  let hit: {
    at: number;
    tier: 0 | 1 | 2 | 3 | 4;
    c: string;
    col?: RGB;
  } | null = null;
  /** The dark closing in on a near guess while its miles run. */
  let hush: { c: string; at: number; ms: number; dim: number } | null = null;
  const milesTo = (c: string): number => answer.mi[index.get(c)!];

  /* ------------------------------------------------------------ the globe */

  // The outlines are asked for with the round, not after it.
  const worldFile = import("./getting-warmer-world.json");
  const firstAnswer =
    answers[`./getting-warmer-far/${data.rounds[today.i].id}.json`]();
  firstAnswer.catch(() => {});
  const world = (await worldFile).default as unknown as PackedWorld;

  /** The one with its name up, and what's written on it. */
  let tag: { c: string; el: HTMLElement } | null = null;
  const made = createWarmGlobe({
    canvas,
    surface,
    world,
    at: data.names.map((n) => n.at),
    colors: HEAT_HEX,
    relief: RELIEF,
    pixel: () => (stacked() ? 4 / 3 : Math.max(2, innerHeight / 430)),
    onTap(k) {
      const c = k === null ? undefined : data.names[k].c;
      if (c && (st.wrong.includes(c) || (st.done && c === code)))
        showTag(c, false);
      else if (!st.done && !touch.matches) input.focus({ preventScroll: true });
    },
    onDraw() {
      placeTag();
      const near = made!.view.zoom > 1.05;
      if (viewBtn.hidden === near) viewBtn.hidden = !near;
    },
    over(f, t) {
      if (hush) {
        const k = Math.min(1, Math.max(0, (t - hush.at) / hush.ms));
        const at = made!.project(...nameOf(hush.c).at);
        const light = f.ball.R * (1.25 - 0.85 * easeOut(k));
        darken(f, at.x * f.s, at.y * f.s, light, light * 1.7, hush.dim);
        return true;
      }
      if (!hit) return false;
      const plan = planForTier(hit.tier);
      const ms = t - hit.at;
      const at = made!.project(...nameOf(hit.c).at);
      const col = hit.col ?? tierRgb(hit.tier);
      const reach = f.ball.R * 0.8;
      for (const k of ripplesAt(plan, ms))
        ripple(
          f,
          Math.round(at.x * f.s),
          Math.round(at.y * f.s),
          Math.round(4 + (Math.min(reach, f.H * 0.45) - 4) * easeOut(k)),
          col,
          k > 0.55,
        );
      flashFrame(f, col, flashAt(plan, ms));
      if (ms < hitEnds(plan) + 100) return true;
      hit = null;
      return true;
    },
  });
  if (!made) return;
  const globe = made;

  interface Rect {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }
  /** Whether a panel is up: one that's slid off still has a box. */
  const showing = (el: HTMLElement) =>
    !el.hidden &&
    el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility !== "hidden";
  const rectOf = (el: Element, pad: number): Rect => {
    const r = el.getBoundingClientRect();
    const o = root.getBoundingClientRect();
    return {
      x0: r.left - o.left - pad,
      y0: r.top - o.top - pad,
      x1: r.right - o.left + pad,
      y1: r.bottom - o.top + pad,
    };
  };

  /** The biggest circle there's room for between `panels`. */
  function roomFor(panels: Rect[]): { x: number; y: number; r: number } {
    const [W, H] = [root.clientWidth, root.clientHeight];
    const edge = stacked() ? 8 : 16;
    const fits = (x: number, y: number) => {
      let r = Math.min(x, y, W - x, H - y) - edge;
      for (const b of panels) {
        const dx = Math.max(b.x0 - x, 0, x - b.x1);
        const dy = Math.max(b.y0 - y, 0, y - b.y1);
        r = Math.min(r, Math.hypot(dx, dy));
      }
      return r;
    };
    // Of two as good, the one nearer the middle.
    const pull = stacked() ? 0.12 : 0;
    let best = { x: W / 2, y: H / 2, r: 0, v: -Infinity };
    const look = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      n: number,
    ) => {
      for (let a = 0; a <= n; a++)
        for (let b = 0; b <= n; b++) {
          const x = x0 + ((x1 - x0) * a) / n;
          const y = y0 + ((y1 - y0) * b) / n;
          const r = fits(x, y);
          const v = r - pull * Math.abs(x - W / 2);
          if (v > best.v) best = { x, y, r, v };
        }
    };
    look(0, W, 0, H, 40);
    const [dx, dy] = [W / 40, H / 40];
    look(best.x - dx, best.x + dx, best.y - dy, best.y + dy, 12);
    return { x: best.x, y: best.y, r: Math.max(60, best.r) };
  }
  function playRoom() {
    const gap = stacked() ? 8 : 20;
    const panels = [title, score, foot];
    if (!stacked()) panels.push(guesses);
    const rects = panels.filter(showing).map((el) => rectOf(el, gap));
    if (!stacked()) {
      // The guesses' whole column is theirs, however few there are yet.
      const s = rectOf(q("[data-gw-side]"), gap);
      rects.push(s);
    } else if (!root.classList.contains("gw-typing")) {
      const f = rectOf(foot, gap);
      // The globe gives the list a row at a time, until that starts to scroll.
      const n = Math.min(st.wrong.length, rowsShown());
      const h = n ? n * 28 + 7 : -10;
      rects.push(
        side()
          ? { ...f, y0: 0 }
          : { x0: 0, x1: root.clientWidth, y0: f.y0 - h - 20, y1: f.y1 },
      );
    }
    return roomFor(rects);
  }
  function answerRoom() {
    const banner = ui.querySelector<HTMLElement>(".dl-banner");
    if (stacked() && !side()) {
      // Whatever's left between the verdict and the card.
      const top = banner ? rectOf(banner, 6).y1 : 8;
      const bottom = rectOf(card, 10).y0;
      return {
        x: root.clientWidth / 2,
        y: (top + bottom) / 2 + 10,
        r: Math.max(80, (bottom - top) * 0.62),
      };
    }
    const rects = [rectOf(card, stacked() ? 10 : 22)];
    if (banner) rects.push(rectOf(banner, 12));
    return roomFor(rects);
  }

  /** How many guesses the list shows on a phone before it scrolls. */
  function rowsShown(): number {
    const H = root.clientHeight;
    return side() ? 4 : H < 600 ? 2 : H < 720 ? 4 : 6;
  }
  /** On a phone the zoom keys sit over whatever's at the bottom. */
  function liftZoom(): void {
    const over = showing(guesses) ? guesses : foot;
    root.style.setProperty(
      "--zoom-b",
      `${Math.round(root.clientHeight - rectOf(over, 0).y0 + 14)}px`,
    );
  }
  function sizeUp(): void {
    const [W, H] = [root.clientWidth, root.clientHeight];
    const z =
      W >= 980 ? Math.min(1.6, Math.max(1, Math.min(W / 1440, H / 900))) : 1;
    root.style.setProperty("--gw-z", z.toFixed(3));
    root.style.setProperty("--foot-h", `${foot.offsetHeight}px`);
    root.style.setProperty("--rows-h", `${rowsShown() * 28 - 3}px`);
    root.style.setProperty(
      "--how-top",
      `${title.offsetTop + title.offsetHeight + 10}px`,
    );
    liftZoom();
  }

  /* ------------------------------------------------------------ the label */

  function dropTag(): void {
    tag?.el.remove();
    tag = null;
  }
  function placeTag(): void {
    if (!tag) return;
    const n = nameOf(tag.c);
    const at = globe.project(...n.at);
    tag.el.hidden = !at.front;
    if (!at.front) return;
    const [w, h] = [tag.el.offsetWidth, tag.el.offsetHeight];
    // Over the top of it, so the country shows under its own name.
    const up = Math.min(
      root.clientHeight * 0.2,
      (n.w * Math.PI * globe.radius) / 360 + 10,
    );
    const clear = 8;
    const banner = ui.querySelector<HTMLElement>(".dl-banner");
    const roof = banner && stacked() ? banner.offsetHeight + 12 : clear;
    const x = Math.max(
      clear,
      Math.min(root.clientWidth - w - clear, at.x - w / 2),
    );
    const top = at.y - up - h;
    // Under it if there's no room over it, and never under the card.
    const floor =
      stacked() && !side() && !card.hidden
        ? card.offsetTop - h - clear
        : root.clientHeight - h - clear;
    const y = top < roof ? Math.min(at.y + up, floor) : top;
    // `translate`, so the pop's `scale` works on the label and not on its place.
    tag.el.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  }
  /** Put a country's name and miles up on the globe, in place of the last. */
  function showTag(c: string, animate: boolean): void {
    const it = st.done && c === code;
    const mi = milesTo(c);
    const el = putTag(c, it ? nameOf(c).n : (nameOf(c).s ?? nameOf(c).n));
    el.classList.toggle("is-it", it);
    el.classList.toggle("is-missed", it && !st.found);
    if (!it) {
      el.style.setProperty("--heat", `var(--heat-${heatOf(mi)})`);
      el.insertAdjacentHTML("beforeend", `<span>${shortMiles(mi)}</span>`);
    }
    placeTag();
    if (!animate || reduced()) return;
    el.animate([{ scale: 1.4 }, { scale: 0.94, offset: 0.55 }, { scale: 1 }], {
      duration: 220,
      easing: "steps(6, end)",
    });
  }
  function putTag(c: string, name: string): HTMLElement {
    dropTag();
    const el = document.createElement("span");
    el.className = "gw-tag dl-px15";
    el.innerHTML = `<b>${esc(name)}</b>`;
    labels.append(el);
    tag = { c, el };
    return el;
  }

  /* ------------------------------------------------------------ the list */

  /** The guesses with the nearest at the top, the newest of them marked. */
  function fillRows(newest: string | null, animate: boolean): void {
    const was = new Map<string, number>();
    if (animate && !reduced())
      for (const li of rows.children)
        was.set(
          (li as HTMLElement).dataset.c!,
          li.getBoundingClientRect().top - rows.getBoundingClientRect().top,
        );
    const list = byNearness(st.wrong, milesTo);
    rows.innerHTML = list
      .map(({ c, mi, heat }) => {
        const n = nameOf(c);
        const last = c === newest;
        return `<li data-c="${c}"${last ? ' class="is-new"' : ""} style="--heat:var(--heat-${heat})"><button type="button"><span class="gw-chip"></span><span class="gw-who"><b>${esc(n.s ?? n.n)}</b>${heat === 6 ? "" : `<small>${HEAT[heat]}</small>`}${last ? '<span class="dl-sr">your last guess</span>' : ""}</span><span class="gw-far">${heat === 6 ? "touches it" : shortMiles(mi)}</span></button></li>`;
      })
      .join("");
    guesses.classList.toggle("is-empty", !list.length);
    liftZoom();
    q("[data-gw-ghead]").textContent = list.length
      ? "Nearest first"
      : "Your guesses go here";
    q("[data-gw-gcount]").textContent = list.length
      ? plural(list.length, "guess", "guesses")
      : "";
    const mine = rows.querySelector<HTMLElement>(".is-new");
    if (mine) {
      // Only the list moves: scrollIntoView can move the page on a phone.
      const [a, b] = [mine.offsetTop, mine.offsetTop + mine.offsetHeight];
      if (a < rows.scrollTop) rows.scrollTop = a - 2;
      else if (b > rows.scrollTop + rows.clientHeight)
        rows.scrollTop = b - rows.clientHeight + 6;
    }
    if (!animate || reduced()) return;
    for (const li of rows.children as HTMLCollectionOf<HTMLElement>) {
      const from = was.get(li.dataset.c!);
      if (from === undefined) {
        li.animate(
          [
            { transform: "scaleY(0.1)" },
            { transform: "scaleY(1.08)", offset: 0.7 },
            { transform: "none" },
          ],
          { duration: 200, easing: "steps(5, end)" },
        );
        continue;
      }
      const by =
        from -
        (li.getBoundingClientRect().top - rows.getBoundingClientRect().top);
      if (Math.abs(by) > 1)
        li.animate(
          [{ transform: `translateY(${by}px)` }, { transform: "none" }],
          { duration: 180, easing: "steps(6, end)" },
        );
    }
  }
  rows.addEventListener("click", (e) => {
    const li = (e.target as Element).closest<HTMLElement>("li");
    if (!li || busy) return;
    settle?.(true);
    flush();
    const c = li.dataset.c!;
    showTag(c, true);
    pickSound(1);
    const [lon, lat] = nameOf(c).at;
    void globe.turnTo({ lon, lat }, TURN_MS);
  });

  /* ------------------------------------------------------------ the words */

  /** The line over the hints: what to do, or how the last guess went. */
  function tell(text: string, turn?: { word: string; heat: number }): void {
    say.innerHTML = `${turn ? `<span class="gw-turn" data-heat="${turn.heat}" style="--heat:var(--heat-${turn.heat})">${turn.word}</span>` : ""}<span>${esc(text)}</span>`;
  }
  function tellLast(): void {
    const c = st.wrong[st.wrong.length - 1];
    if (!c) return tell("Type any country to start");
    const { text, turn } = wordsFor(st.wrong.length - 1);
    tell(text, turn);
  }
  /** How the `at`th guess went, on its own and against the one before. */
  function wordsFor(at: number): {
    text: string;
    turn: { word: string; heat: number };
  } {
    const c = st.wrong[at];
    const mi = milesTo(c);
    const heat = heatOf(mi);
    const before = st.wrong.slice(0, at).map(milesTo);
    const turn = before.length ? turnOf(mi, before[before.length - 1]) : null;
    const word = turn
      ? { warmer: "Warmer", colder: "Colder", same: "The same" }[turn]
      : HEAT[heat];
    // A phone hasn't the room, and the list shows it's at the top.
    const best = !stacked() && before.length > 1 && mi < Math.min(...before);
    const name = cap(said(c));
    const text =
      mi <= 0
        ? `${name} touches it`
        : `${name} is ${saidMiles(mi)} away${best && turn === "warmer" ? ", the nearest yet" : ""}`;
    return { text, turn: { word, heat } };
  }

  function syncHints(): void {
    if (!hintsEl.querySelector("[data-gw-hint]")) hintsEl.innerHTML = hintKeys;
    const told: Record<Hint, string> = {
      continent: answer.in,
      letter: `Starts with ${nameOf(code).n[0]}`,
    };
    for (const h of Object.keys(HINTS) as Hint[]) {
      const have = p.hints.includes(h);
      const key = hintsEl.querySelector<HTMLElement>(`[data-gw-hint="${h}"]`);
      const note = hintsEl.querySelector(`[data-gw-told="${h}"]`);
      if (have && key && !note) {
        const el = document.createElement("span");
        el.className = "gw-told dl-px15";
        el.dataset.gwTold = h;
        el.textContent = told[h];
        key.hidden = true;
        key.before(el);
      } else if (!have && key) {
        note?.remove();
        key.hidden = false;
      }
    }
  }
  hintsEl.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!b || busy || st.done) return;
    const h = b.dataset.gwHint as Hint | undefined;
    if (!h) return;
    settle?.(true);
    flush();
    p = { ...p, hints: [...p.hints, h] };
    st = stateOf(code, p);
    save();
    buySound();
    syncHints();
    tellLast();
    setWorth(st.score, true);
    pop(HINTS[h]);
    const note = hintsEl.querySelector<HTMLElement>(`[data-gw-told="${h}"]`)!;
    announce.textContent =
      h === "continent"
        ? `It's in ${answer.in}.`
        : `It ${note.textContent!.toLowerCase().slice(0, -1)}${nameOf(code).n[0]}.`;
    if (!reduced())
      note.animate(
        [
          { transform: "scale(1.3)", opacity: 0 },
          { transform: "scale(0.95)", opacity: 1, offset: 0.6 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 200, easing: "steps(5, end)" },
      );
  });

  /** The price pops off the score it came out of. */
  function pop(cost: number): void {
    if (reduced()) return;
    const el = document.createElement("span");
    el.className = "gw-pop dl-px25";
    el.setAttribute("aria-hidden", "true");
    el.textContent = `\u2212${cost}`;
    score.append(el);
    const a = el.animate(
      [
        { transform: "translateY(-6px) scale(1.4)", opacity: 1 },
        { transform: "translateY(0) scale(1)", opacity: 1, offset: 0.2 },
        { transform: "translateY(8px)", opacity: 1, offset: 0.65 },
        { transform: "translateY(18px)", opacity: 0 },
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

  /* ------------------------------------------------------------ typing */

  const names = moreNames(data.names);
  let offers: Suggestion<Country | Place>[] = [];
  let at = -1;
  const used = (): Set<string> => new Set(p.tries);

  function shut(): void {
    offers = [];
    at = -1;
    listEl.hidden = true;
    listEl.innerHTML = "";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function point(k: number): void {
    at = k;
    [...listEl.children].forEach((el, n) =>
      el.setAttribute("aria-selected", String(n === k)),
    );
    if (k >= 0) input.setAttribute("aria-activedescendant", `gw-opt-${k}`);
    else input.removeAttribute("aria-activedescendant");
  }
  function offer(): void {
    const text = input.value;
    offers = lookUp(text, names, used(), stacked() ? 4 : 6);
    goBtn.disabled = !text.trim() || busy;
    if (!offers.length) {
      const known = countryNamed(text, names);
      shut();
      if (text.trim().length >= 3 && !busy)
        tell(
          known
            ? `You've had ${said(known.c)} already`
            : "No country by that name",
        );
      return;
    }
    listEl.innerHTML = offers
      .map(
        ({ name, via }, k) =>
          `<li role="option" id="gw-opt-${k}" aria-selected="false" data-i="${k}"${isPlace(name) ? ' class="is-place"' : ""}>${esc(name.n)}${isPlace(name) ? "<small>Not one to guess</small>" : via ? `<small>${esc(via)}</small>` : ""}</li>`,
      )
      .join("");
    listEl.hidden = false;
    input.setAttribute("aria-expanded", "true");
    point(0);
  }
  input.addEventListener("input", offer);
  input.addEventListener("focus", () => {
    if (input.value) offer();
  });
  input.addEventListener("blur", () => window.setTimeout(shut, 120));
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!offers.length) return;
      e.preventDefault();
      const by = e.key === "ArrowDown" ? 1 : -1;
      point((at + by + offers.length) % offers.length);
    } else if (e.key === "Escape" && offers.length) {
      e.preventDefault();
      e.stopPropagation();
      shut();
    } else if (e.key === "Tab" && at >= 0 && offers.length) {
      input.value = offers[at].name.n;
      shut();
    }
  });
  // Down on a name picks it before the field loses the keyboard.
  listEl.addEventListener("pointerdown", (e) => e.preventDefault());
  listEl.addEventListener("click", (e) => {
    const li = (e.target as Element).closest<HTMLElement>("li");
    if (!li) return;
    take(offers[Number(li.dataset.i)].name);
  });
  /** A real place that isn't one of the countries: what it is, for nothing. */
  function tellPlace(place: Place): void {
    shut();
    const text = aboutPlace(place, said);
    tell(text);
    announce.textContent = `${text}. That one costs nothing.`;
    unpickSound();
    input.select();
  }
  /** Put a name in the field, ready to guess. */
  function take(name: Country | Place): void {
    input.value = name.n;
    shut();
    if (isPlace(name)) return tellPlace(name);
    goBtn.disabled = busy;
    pickSound(0);
    if (!touch.matches) goBtn.focus({ preventScroll: true });
  }
  // On a phone the keyboard stays up from one guess to the next.
  goBtn.addEventListener("pointerdown", (e) => {
    if (document.activeElement === input) e.preventDefault();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy || st.done) return;
    const typed = input.value;
    // The whole name goes straight in. Part of one becomes the name that's
    // pointed at, so a guess is never a surprise.
    const whole = countryNamed(typed, names);
    if (whole && !used().has(whole.c)) return guess(whole.c);
    if (whole) return tell(`You've had ${said(whole.c)} already`);
    const place = placeNamed(typed);
    if (place) return tellPlace(place);
    if (offers.length) return take(offers[Math.max(0, at)].name);
    tell(
      typed.trim() ? "No country by that name" : "Type any country to start",
    );
    if (!reduced())
      input.parentElement!.animate(
        [0, -6, 6, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 240, easing: "steps(6, end)" },
      );
  });

  /* ------------------------------------------------------------ guessing */

  function save(): void {
    if (mode === "daily") {
      writeStore(STORE, { day, ...p });
      return;
    }
    if (!more.current) return;
    more.current = { i: more.current.i, ...p };
    writeStore(MORE_STORE, more);
  }

  /** Lands the guess whose miles are still running, at once if `rush`. */
  let settle: ((rush: boolean) => void) | null = null;

  /**
   * Every guess starts the same way, the right one too: the globe turns to it
   * and the miles run from the last guess's to its own. Nothing says how it
   * went until they stop, and the nearer it is the longer that takes.
   */
  function guess(c: string): void {
    settle?.(true);
    flush();
    input.value = "";
    shut();
    goBtn.disabled = true;
    calmShow();
    const last = st.wrong[st.wrong.length - 1];
    p = { ...p, tries: [...p.tries, c] };
    st = stateOf(code, p);
    save();
    const found = c === code;
    busy = found;
    lockSound();
    if (!touch.matches) input.focus({ preventScroll: true });
    settle = (rush) => {
      settle = null;
      hush = null;
      stopHold();
      if (found) void reveal();
      else landed(c, last, rush);
    };
    const [lon, lat] = nameOf(c).at;
    void globe.turnTo(
      { lon, lat, zoom: Math.min(globe.view.zoom, 4) },
      TURN_MS,
    );
    if (reduced()) return settle(true);
    const heat = found ? HEAT.length : heatOf(milesTo(c));
    approach(c, last ? milesTo(last) : FAR_MILES, RUN_MS[heat], heat);
  }

  /** The miles running down (or up) to a guess's own, on its label. */
  function approach(c: string, from: number, ms: number, heat: number): void {
    const land = settle;
    const to = milesTo(c);
    const near = heat >= HUSH_FROM;
    const wait = TURN_MS * 0.5;
    const el = putTag(c, nameOf(c).s ?? nameOf(c).n);
    el.classList.add("is-running");
    const digits = document.createTextNode(shortMiles(Math.max(1, from)));
    const out = document.createElement("span");
    out.append(digits);
    el.append(out);
    placeTag();
    el.animate(
      [
        { scale: 1.5, opacity: 0 },
        { scale: 0.94, opacity: 1, offset: 0.55 },
        { scale: 1, opacity: 1 },
      ],
      {
        duration: 220,
        delay: wait * 0.6,
        easing: "steps(6, end)",
        fill: "backwards",
      },
    );
    inTurn([() => tell(`${cap(said(c))}...`)]);
    if (near) {
      hush = { c, at: now() + wait, ms, dim: 0.26 + 0.09 * (heat - HUSH_FROM) };
      window.setTimeout(() => {
        if (settle === land) holdSound(ms);
      }, wait);
    }
    void tween(
      wait + ms,
      (k) => {
        if (settle !== land) return;
        const t = (k * (wait + ms) - wait) / ms;
        if (t <= 0) return;
        const steps = Math.round(ms / 28);
        const e = crawl(Math.round(t * steps) / steps, near ? 3.4 : 2.6);
        const text = shortMiles(Math.max(1, from + (to - from) * e));
        if (text === digits.data) return;
        digits.data = text;
        if (!near) tickSound(t, true);
      },
      (k) => k,
    ).then(() => {
      if (settle === land) land?.(false);
    });
  }

  /** A wrong guess's miles have stopped: its color, its words and its cost. */
  function landed(c: string, last: string | undefined, rush: boolean): void {
    const mi = milesTo(c);
    const heat = heatOf(mi);
    const turn = last ? turnOf(mi, milesTo(last)) : null;
    const { text, turn: chip } = wordsFor(st.wrong.length - 1);
    globe.fill(index.get(c)!, heat, reduced() || rush ? null : 0);
    if (heat === TOUCHING && !rush && !reduced())
      hit = { at: now(), tier: 2, c, col: hexRgb(HEAT_HEX[heat]) };
    if (heat === TOUCHING) stampSound();
    if (turn === "colder") unpickSound();
    else pickSound(Math.min(5, heat));
    // A piece to a frame, so a slow phone doesn't hold the globe up.
    inTurn([
      () => {
        showTag(c, !rush);
        tell(text, chip);
        if (!reduced())
          say.firstElementChild!.animate(
            [
              { transform: "scale(1.35)" },
              { transform: "scale(0.94)", offset: 0.6 },
              { transform: "none" },
            ],
            { duration: 200, easing: "steps(5, end)" },
          );
        announce.textContent = `${text}. ${turn ? `${chip.word} than ${said(last!)}. ` : ""}${HEAT[heat]}. ${plural(st.wrong.length, "guess", "guesses")} so far.`;
      },
      () => {
        setWorth(st.score, true);
        pop(GUESS_COST);
      },
      () => listIt(c),
    ]);
    if (rush) flush();
  }
  let queue: (() => void)[] = [];
  function flush(): void {
    const left = queue;
    queue = [];
    left.forEach((step) => step());
  }
  /** Do each of `steps` on a frame of its own, while it's still this round. */
  function inTurn(steps: (() => void)[]): void {
    if (reduced()) return steps.forEach((step) => step());
    const g = gen;
    const idle = !queue.length;
    queue.push(...steps);
    const next = () => {
      if (g !== gen) return;
      queue.shift()?.();
      if (queue.length) requestAnimationFrame(next);
    };
    if (idle) requestAnimationFrame(next);
  }
  /** A new guess on the list, and on a phone the room it takes. */
  function listIt(c: string): void {
    fillRows(c, true);
    if (!stacked() || st.wrong.length > rowsShown()) return;
    sizeUp();
    globe.setRoom(playRoom(), true);
  }

  /** Asked twice, since it ends the round for nothing. */
  let sure = 0;
  function calmShow(): void {
    clearTimeout(sure);
    sure = 0;
    const b = hintsEl.querySelector<HTMLElement>("[data-gw-show]");
    if (b) b.textContent = "Show me";
  }
  hintsEl.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>(
      "[data-gw-show]",
    );
    if (!b || busy || st.done) return;
    if (!sure) {
      b.textContent = stacked() ? "Sure?" : "Sure? It scores 0";
      announce.textContent =
        "Press again to be shown the country. The round scores 0.";
      sure = window.setTimeout(calmShow, 3200);
      return;
    }
    calmShow();
    settle?.(true);
    flush();
    buySound();
    p = { ...p, shown: true };
    st = stateOf(code, p);
    save();
    void reveal();
  });

  /**
   * How near to come to a country: most of the way across for a big one, and
   * for a small one near enough to know it by with others still round it.
   */
  const zoomFor = (n: Country) =>
    Math.min(
      (2400 * globe.view.zoom) / globe.radius,
      Math.max(1.15, 0.62 / Math.sin(Math.min(80, n.w) * (Math.PI / 180))),
    );

  /** It's filled in, its name goes up, and the globe comes in to it. */
  async function reveal(): Promise<void> {
    const g = gen;
    const live = () => g === gen;
    busy = true;
    goBtn.disabled = showBtn.disabled = true;
    if (touch.matches) input.blur();
    const it = nameOf(code);
    const [lon, lat] = it.at;
    const close = { lon, lat, zoom: zoomFor(it) };
    if (!st.found) {
      dropTag();
      tell("Here it is...");
      await globe.turnTo(close, FIND_MS);
      if (!live()) return;
    }
    const tier = tierOf(st.score);
    globe.fill(index.get(code)!, "amber", reduced() ? null : 0);
    if (!reduced())
      hit = {
        at: now(),
        tier: st.found ? (Math.max(3, tier) as 3 | 4) : 0,
        c: code,
      };
    hitSound(tier);
    showTag(code, true);
    tell(st.found ? `It's ${said(code)}` : `It was ${said(code)}`);
    announce.textContent = st.found
      ? `Yes, it's ${said(code)}.`
      : `It was ${said(code)}.`;
    globe.redraw();
    if (st.found) {
      await wait(620);
      if (!live()) return;
      await globe.turnTo(close, FIND_MS);
    } else await wait(800);
    if (live()) void finish(true);
  }

  /* ------------------------------------------------------------ the answer */

  function fillCard(): void {
    q("[data-gw-kicker]").textContent =
      mode === "daily"
        ? `${WARMER.name} ${today.list} \u00b7 ${shortDate()}`
        : `More countries \u00b7 number ${moreN()} today`;
    q("[data-gw-card-name]").textContent = nameOf(code).n;
    q("[data-gw-facts]").textContent = answer.facts.join(" ");
    const n = p.tries.length;
    const near = byNearness(st.wrong, milesTo)[0];
    const how = st.found
      ? n === 1
        ? "Found first try"
        : `Found in ${n} guesses`
      : n
        ? `Not found in ${plural(n, "guess", "guesses")}`
        : "Not found";
    const best =
      !st.found && near
        ? `. ${cap(said(near.c))} was nearest, ${near.mi <= 0 ? "and touches it" : `${saidMiles(near.mi)} away`}`
        : "";
    q("[data-gw-trail]").innerHTML =
      `<span>${esc(how + best)}</span><span class="gw-steps" aria-hidden="true">${st.wrong
        .map((c) => `<i style="--heat:var(--heat-${heatOf(milesTo(c))})"></i>`)
        .join("")}<i class="${st.found ? "is-it" : "is-missed"}"></i></span>`;
    const off: string[] = [];
    if (st.found) {
      if (st.guesses)
        off.push(
          `<dt>${plural(st.wrong.length, "wrong guess", "wrong guesses")}</dt><dd>\u2212${count(st.guesses)}</dd>`,
        );
      for (const h of p.hints)
        off.push(
          `<dt>${h === "continent" ? "The continent" : "The first letter"}</dt><dd>\u2212${count(HINTS[h])}</dd>`,
        );
    }
    q("[data-gw-points]").innerHTML =
      off.join("") +
      `<dt class="is-total">Score</dt><dd class="is-total" data-gw-total>0</dd>`;
    fillKeys();
  }
  /** Whether there's another More country to deal today. */
  const moreLeft = () =>
    pickMore(moreOrder(data, day), more, Infinity) !== null;
  /** "4 today, 15,300 points", once there's more than one to add up. */
  function moreSoFar(): string {
    const all = Object.values(more.scores);
    const points = all.reduce((a, b) => a + b, 0);
    return all.length > 1 ? `${all.length} today, ${count(points)} points` : "";
  }
  function fillKeys(): void {
    const key = (what: string, text: string, amber = false) =>
      `<button type="button" class="dl-key dl-key-small${amber ? " dl-key-amber" : ""}" data-gw-${what}>${text}</button>`;
    const total = q("[data-gw-more-total]");
    const back = backKey("dl-key dl-key-small");
    let words = "";
    if (mode === "daily") {
      cardKeys.innerHTML =
        setKey(WARMER.slug, "dl-key dl-key-small dl-key-amber") +
        key("to-more", otherName("country", "countries")) +
        key("copy", sharesNatively() ? "Share result" : "Copy result") +
        back;
      words = setLine();
    } else if (moreLeft()) {
      words = moreSoFar();
      cardKeys.innerHTML =
        key("next", "Next country", true) +
        key("to-daily", "Today's country") +
        back;
    } else {
      words = `${moreSoFar()}. That's every one there is today`;
      cardKeys.innerHTML = key("to-daily", "Today's country", true) + back;
    }
    total.innerHTML = words;
    total.hidden = !words;
  }

  function showBanner(animate: boolean): void {
    const tier = tierOf(st.score);
    const el = document.createElement("div");
    el.className = "dl-banner";
    el.dataset.tier = String(tier);
    el.innerHTML = `<b class="dl-px25"></b><span class="dl-px15"></span>`;
    el.children[0].textContent = VERDICTS[tier];
    const n = p.tries.length;
    el.children[1].textContent = st.found
      ? plural(n, "guess", "guesses")
      : "Not this time";
    ui.append(el);
    if (!animate || reduced()) return;
    window.setTimeout(stampSound, 120);
    el.animate(
      [
        { transform: "translateY(-110%)" },
        { transform: "translateY(16px)", offset: 0.4 },
        { transform: "translateY(-5px)", offset: 0.62 },
        { transform: "translateY(0)" },
      ],
      { duration: 300, easing: "steps(8, end)", fill: "backwards" },
    );
  }

  /** The round's over: the verdict, and the card with what it was. */
  async function finish(animate: boolean): Promise<void> {
    const g = gen;
    const live = () => g === gen;
    busy = true;
    goBtn.disabled = showBtn.disabled = true;
    shut();
    input.blur();
    fitKeyboard();
    if (mode === "daily") rememberToday(WARMER.slug, day, st.score);
    else if (more.current) {
      more.scores[String(more.current.i)] = st.score;
      save();
    }
    const lastOfDay = mode === "more" && !moreLeft();
    const tier = tierOf(st.score);
    const plan = planForTier(tier);
    const up = stacked() && !side();
    // A piece to a frame, so a slow phone doesn't hold the globe up.
    const breath = animate && !reduced() ? nextFrame : () => Promise.resolve();
    fillCard();
    // Laid out on this frame and shown on a later one.
    card.style.visibility = "hidden";
    card.hidden = false;
    await breath();
    if (!live()) return;
    root.classList.add("gw-done");
    setHow(false);
    // Off the screen by a transform and not hidden: it's painted there, so
    // its first frame on the way in isn't also the first it's drawn.
    const off = up ? "translateY(110vh)" : "translateX(110%)";
    showBanner(animate);
    // Measured where it'll be, before it's put off the screen to come in.
    globe.setRoom(answerRoom(), animate);
    if (animate && !reduced()) card.style.transform = off;
    card.style.visibility = "";
    await breath();
    if (!live()) return;
    if (animate)
      announce.textContent = `${VERDICTS[tier]}. ${nameOf(code).n}. ${answer.facts.join(" ")} ${count(st.score)} points.`;
    for (let k = 0; k < 3 && animate && !reduced(); k++) await nextFrame();
    if (!live()) return;
    root.classList.add("gw-card-up");
    if (animate) q("[data-gw-card-name]").focus({ preventScroll: true });
    const total = q("[data-gw-total]");
    card.style.transform = "";
    if (!animate || reduced()) {
      total.textContent = count(st.score);
      if (animate && lastOfDay) doneSound();
      return;
    }
    card.animate(
      [
        { transform: up ? "translateY(110%)" : "translateX(110%)" },
        {
          transform: up ? "translateY(-8px)" : "translateX(-10px)",
          offset: 0.7,
        },
        { transform: "none" },
      ],
      { duration: 320, easing: "steps(8, end)" },
    );
    await wait(260);
    const ms = Math.min(plan.count, 500 + st.score / 4);
    await tween(
      ms,
      (k) => {
        if (!live()) return;
        const v = st.score * countEase(plan, k);
        const text = count(k >= 1 ? st.score : Math.floor(v / 10) * 10);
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
      WARMER.name,
      today.list,
      playDate(),
      shareLines(code, p, milesTo),
      `trumanbrown.com/hobbies/${WARMER.slug}`,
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
    if (b.matches("[data-gw-copy]")) void share(b);
    else if (b.matches("[data-gw-to-more]")) {
      nextSound();
      void setMode("more", true);
    } else if (b.matches("[data-gw-to-daily]")) {
      nextSound();
      void setMode("daily", true);
    } else if (b.matches("[data-gw-next]")) {
      nextSound();
      dealMore();
    }
  });

  /* ------------------------------------------------------------ keys */

  root.querySelectorAll<HTMLButtonElement>("[data-gw-zoom]").forEach((b) => {
    b.addEventListener("click", () =>
      globe.zoomBy(b.dataset.gwZoom === "in" ? 1.6 : 1 / 1.6),
    );
  });
  viewBtn.addEventListener("click", () => globe.home());
  surface.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "+" || e.key === "=") return globe.zoomBy(1.6);
    if (e.key === "-" || e.key === "_") return globe.zoomBy(1 / 1.6);
    if (e.key === "0") return globe.home();
    const turn = (
      {
        ArrowUp: [0, 1],
        ArrowDown: [0, -1],
        ArrowLeft: [1, 0],
        ArrowRight: [-1, 0],
      } as Record<string, [number, number]>
    )[e.key];
    if (!turn) return;
    e.preventDefault();
    const by = e.shiftKey ? 160 : 56;
    globe.turnBy(turn[0] * by, turn[1] * by);
  });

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
    if (open) {
      sizeUp();
      howPanel.scrollTop = 0;
      q<HTMLButtonElement>("[data-gw-how-close]").focus({
        preventScroll: true,
      });
    }
  }
  howBtn.addEventListener("click", () => setHow(howPanel.hidden));
  q("[data-gw-how-close]").addEventListener("click", () => {
    setHow(false);
    howBtn.focus();
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !howPanel.hidden) {
      setHow(false);
      howBtn.focus();
    }
  });

  /* ------------------------------------------------------------ rounds */

  const moreN = () =>
    more.current
      ? Math.max(1, more.played.indexOf(more.current.i) + 1)
      : more.played.length;
  function syncMeta(): void {
    dayEl.textContent =
      mode === "daily"
        ? `${WARMER.name} ${today.list} \u00b7 ${shortDate()}`
        : `More countries \u00b7 number ${moreN()} today`;
    const n = q("[data-gw-count]");
    n.textContent = mode === "more" ? `Number ${moreN()}` : "";
    n.hidden = mode !== "more";
  }

  /** Put a round on the board, as far along as `saved` says. */
  async function loadRound(next: number, saved: Progress): Promise<void> {
    gen++;
    const g = gen;
    const file = answers[`./getting-warmer-far/${data.rounds[next].id}.json`];
    const got = (await file()).default;
    if (g !== gen) return;
    stopHold();
    i = next;
    code = data.rounds[i].c;
    answer = got;
    p = saved;
    st = stateOf(code, p);
    hit = hush = settle = null;
    queue = [];
    busy = false;
    dropTag();
    globe.clear();
    ui.querySelectorAll(".dl-banner").forEach((el) => el.remove());
    // The panels come back in from off the screen. Everything's laid out round
    // where they'll be, so they go straight there and slide in once it's done.
    const back = root.classList.contains("gw-done");
    root.classList.add("gw-still");
    root.classList.remove("gw-done", "gw-card-up");
    card.hidden = true;
    card.style.visibility = "";
    card.style.transform = "";
    input.value = "";
    shut();
    hintsEl.innerHTML = hintKeys;
    calmShow();
    syncMeta();
    syncHints();
    setWorth(st.score, false);
    for (const c of st.wrong)
      globe.fill(index.get(c)!, heatOf(milesTo(c)), null);
    fillRows(st.wrong[st.wrong.length - 1] ?? null, false);
    tellLast();
    goBtn.disabled = true;
    sizeUp();
    if (st.done) {
      const it = nameOf(code);
      globe.fill(index.get(code)!, "amber", null);
      const [lon, lat] = it.at;
      void globe.turnTo({ lon, lat, zoom: zoomFor(it) }, 0);
      showTag(code, false);
      await finish(false);
      root.classList.remove("gw-still");
      return;
    }
    globe.setRoom(playRoom(), back);
    const last = st.wrong[st.wrong.length - 1];
    if (last) {
      const [lon, lat] = nameOf(last).at;
      showTag(last, false);
      void globe.turnTo({ lon, lat, zoom: 1 }, 0);
    } else if (back) void globe.turnTo({ ...opensOn(), zoom: 1 }, 700);
    else void globe.turnTo({ ...opensOn(), zoom: 1 }, 0);
    root.classList.remove("gw-still");
    if (back) slideIn();
    announce.textContent = "A new country to find. Type any country to start.";
    if (!touch.matches && !covered()) input.focus({ preventScroll: true });
  }
  /** Facing the Atlantic, with the visitor's side of the world in sight. */
  const opensOn = () => ({ lon: stacked() ? -30 : -35, lat: 18 });

  function slideIn(): void {
    if (reduced()) return;
    const how = { easing: "cubic-bezier(0.23, 1, 0.32, 1)", duration: 220 };
    title.animate([{ transform: "translateY(calc(-100% - 40px))" }, {}], how);
    foot.animate([{ transform: "translateY(calc(100% + 40px))" }, {}], how);
    if (stacked())
      score.animate([{ transform: "translateY(-140px)" }, {}], how);
    else
      q("[data-gw-side]").animate(
        [{ transform: "translateX(calc(100% + 40px))" }, {}],
        how,
      );
  }

  /** Deal the next More country: one this browser has never started, if any. */
  function dealMore(): boolean {
    const next = pickMore(moreOrder(data, day), more, Infinity);
    if (next == null) return false;
    more = { ...startMore(more, next), current: null };
    more.played = [...more.played, next];
    more.current = { i: next, ...fresh() };
    writeStore(MORE_STORE, more);
    void load(next, fresh());
    return true;
  }

  /**
   * What the first guess brings up, drawn once while the page is still and too
   * faint to see: the graphics chip works out each new kind of drawing the first
   * time it meets it, and that held up the start of the first turn.
   */
  async function rehearse(): Promise<void> {
    if (reduced()) return;
    const el = document.createElement("div");
    el.dataset.rehearsal = "";
    el.style.cssText = "position:absolute;inset:0;opacity:0.01";
    el.innerHTML = `<span class="gw-tag dl-px15" style="--heat:var(--heat-3);left:40%;top:40%"><b>Peru</b><span>1,234 mi</span></span><span class="gw-pop dl-px25" style="right:20px;top:90px">\u2212250</span><div class="gw-say dl-px15" style="position:absolute;left:30%;top:80%"><span class="gw-turn" style="--heat:var(--heat-4)">Warmer</span></div><ol class="gw-rows" style="position:absolute;right:20px;top:160px;width:280px"><li class="is-new" style="--heat:var(--heat-5)"><button type="button" tabindex="-1"><span class="gw-chip"></span><span class="gw-who"><b>Peru</b><small>Hot</small></span><span class="gw-far">250 mi</span></button></li></ol>`;
    labels.append(el);
    for (const part of el.querySelectorAll<HTMLElement>(
      ".gw-tag, .gw-pop, .gw-turn, li",
    ))
      part.animate(
        [
          { transform: "scale(1.4)", opacity: 0.4 },
          { transform: "scale(0.94) translateY(6px)", opacity: 1 },
        ],
        { duration: 160, easing: "steps(6, end)" },
      );
    await wait(200);
    el.remove();
  }

  let wanted: Mode = "daily";
  /** Load a round, or say so if its miles won't come. */
  async function load(next: number, saved: Progress): Promise<void> {
    try {
      await loadRound(next, saved);
    } catch {
      tell("The country didn't load. Reload the page to try again");
    }
  }
  async function setMode(next: Mode, fromUser: boolean): Promise<void> {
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
      const saved = readDay(readStore(STORE), day, (s) =>
        readProgress(s, data.names),
      );
      await load(today.i, saved ?? fresh());
      return;
    }
    const raw = readStore(MORE_STORE);
    const state = readMore(raw, day);
    let current = readCurrent(raw, data);
    // One left half played carries over as the day's first.
    if (current && (raw as MoreSaved).day !== day) {
      if (stateOf(data.rounds[current.i].c, current).done) current = null;
      else state.played = [current.i];
    }
    more = { ...state, current };
    if (current) await load(current.i, { ...current });
    else dealMore();
  }

  initUnderlineTabs(modes);
  modes.addEventListener("utabs:change", (event) => {
    const next: Mode =
      (event as CustomEvent<string>).detail === "more" ? "more" : "daily";
    if (next === wanted) return;
    nextSound();
    void setMode(next, true);
  });
  q(".gw-trow").append(soundKey("dl-key dl-key-small"));

  /* ------------------------------------------------------------ sizes */

  /** Lay everything out again for the room there is now. */
  let relay = 0;
  function layAgain(): void {
    cancelAnimationFrame(relay);
    relay = requestAnimationFrame(() => {
      relay = 0;
      sizeUp();
      globe.measure();
      globe.setRoom(
        root.classList.contains("gw-done") ? answerRoom() : playRoom(),
      );
    });
  }
  // A phone's keyboard covers the page without resizing it, so the game takes
  // whatever's left above it: the title and the list go, and the globe moves up.
  const vv = window.visualViewport;
  function fitKeyboard(): void {
    if (!vv || !touch.matches) return;
    const typing =
      document.activeElement === input &&
      innerHeight - vv.height > 120 &&
      vv.scale < 1.05;
    root.classList.toggle("gw-typing", typing);
    root.style.height = typing ? `${Math.round(vv.height)}px` : "";
    root.style.transform = typing
      ? `translateY(${Math.round(vv.offsetTop)}px)`
      : "";
  }
  vv?.addEventListener("resize", fitKeyboard);
  vv?.addEventListener("scroll", fitKeyboard);
  input.addEventListener("blur", () => window.setTimeout(fitKeyboard, 60));
  let size = "";
  new ResizeObserver(() => {
    const next = `${root.clientWidth}x${root.clientHeight}`;
    if (next === size) return;
    size = next;
    layAgain();
  }).observe(root);

  await (document.fonts ? document.fonts.ready : Promise.resolve());
  sizeUp();
  size = `${root.clientWidth}x${root.clientHeight}`;
  globe.setRoom(playRoom());
  void globe.turnTo(opensOn(), 0);
  globe.measure();
  await setMode(location.hash === HASH ? "more" : "daily", false);
  const ready = () => {
    if (st.done) return;
    if (!touch.matches) input.focus({ preventScroll: true });
    void rehearse();
  };
  if (covered()) whenUncovered(ready);
  else ready();

  // For the checks in a browser: the round, and any country put on the board.
  (window as unknown as { __gw: unknown }).__gw = {
    answer: () => code,
    state: () => ({ ...st, busy, mode }),
    globe,
    guess,
    async load(c: string) {
      const next = data.rounds.findIndex((x) => x.c === c);
      if (next < 0) return false;
      mode = "more";
      more = { ...more, current: null };
      await loadRound(next, fresh());
      return true;
    },
  };
}

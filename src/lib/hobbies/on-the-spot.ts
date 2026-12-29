/**
 * On the spot: five places a day to find on a globe. It names one, you tap
 * where you think it is, move the pin till you're happy and lock it in. Then
 * the line runs from your pin to the place, and says how many miles off you
 * were and one thing about it.
 *
 * A pin is never a guess until it's locked in, and a drag only ever turns the
 * globe. Today's five are the same for everyone. More places keeps dealing sets
 * of five, leaving out the ones the days are about to play.
 *
 * The globe is turn-globe.ts, the rules on-the-spot-core.ts, the places
 * scripts/build-on-the-spot.mjs. Bound through [data-ots-*].
 */
import { covered, whenUncovered } from "../covered";
import { initUnderlineTabs, prefersReducedMotion } from "../motion";
import { count } from "../units";
import { PIN } from "./day-list-pixel";
import { countEase, revealPlan } from "./day-list-reveal";
import { PATH_PIECES } from "./globe-gl";
import { angle, between, holdBoth } from "./globe-math";
import {
  MAX_SCORE,
  NEARNESS,
  PLACES,
  SPOT,
  VERDICTS,
  dealMore,
  linkOf,
  placeOf,
  readGuesses,
  shareLines,
  stateOf,
  tierScore,
  todays,
  type Data,
  type Facts,
  type Guess,
  type LonLat,
  type Place,
  type Row,
  type State,
} from "./on-the-spot-core";
import { clamp, easeInOut, isDark, tween, wait } from "./pixel-game";
import {
  backKey,
  dayNumber,
  dayOf,
  isYesterday,
  otherName,
  playDate,
  readDay,
  readStore,
  rememberToday,
  shareText,
  sharesNatively,
  shortDate,
  toToday,
  writeStore,
} from "./puzzle-daily";
import { initSet, setKey, setLine } from "./puzzle-set";
import {
  hitSound,
  lockSound,
  nextSound,
  pickSound,
  soundKey,
  stampSound,
  tickSound,
  unlockSound,
} from "./puzzle-sound";
import { createTurnGlobe } from "./turn-globe";

type Mode = "daily" | "more";
interface MoreSaved {
  day: number;
  /** Rounds finished today, and their points. */
  sets: number;
  points: number;
  /** The day each place was last asked, by its number. */
  seen: Record<string, number>;
  current: { five: number[]; guesses: Guess[] } | null;
}

const { slug, name: GAME } = SPOT;
const STORE = `${slug}-v1`;
const MORE_STORE = `${slug}-more-v1`;
const HASH = "#more-places";
const RELIEF = `/${slug}/v1/relief.webp`;

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** The puzzles' own amber pin, a square to each of its pixels. */
function pinArt(): string {
  const key: Record<string, string> = {
    o: "var(--drop)",
    a: "var(--amber)",
    h: "var(--amber-hi)",
    d: "var(--amber-lo)",
  };
  const cells = PIN.flatMap((row, y) =>
    [...row].flatMap((c, x) =>
      key[c]
        ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${key[c]}"/>`
        : "",
    ),
  );
  return `<svg viewBox="0 0 7 8" shape-rendering="crispEdges" aria-hidden="true">${cells.join("")}</svg>`;
}

/** Fast most of the way, then slower and slower into the last of it. */
const easeLate = (t: number): number => 1 - (1 - t) ** 3.4;

export async function initOnTheSpot(root: HTMLElement): Promise<void> {
  const day = dayNumber();
  // There's no five from before the puzzle: that day's page is today's.
  if (isYesterday() && day < dayOf(SPOT.since)) {
    location.replace(location.pathname);
    return;
  }
  initSet(root);
  const q = <T extends Element = HTMLElement>(sel: string) =>
    root.querySelector<T>(sel)!;
  const surface = q("[data-ots-globe]");
  const labels = q("[data-ots-labels]");
  const title = q("[data-ots-title]");
  const dayEl = q("[data-ots-day]");
  const side = q("[data-ots-side]");
  const wholeBtn = q<HTMLButtonElement>("[data-ots-whole]");
  const scoreEl = q("[data-ots-score]");
  const pips = q("[data-ots-pips]");
  const foot = q("[data-ots-foot]");
  const nth = q("[data-ots-nth]");
  const askEl = q("[data-ots-ask]");
  const guessing = q("[data-ots-guessing]");
  const say = q("[data-ots-say]");
  const told = q("[data-ots-told]");
  const lockBtn = q<HTMLButtonElement>("[data-ots-lock]");
  const nextBtn = q<HTMLButtonElement>("[data-ots-next]");
  const card = q("[data-ots-card]");
  const cardKeys = q("[data-ots-card-keys]");
  const announce = q("[data-ots-announce]");
  const howBtn = q<HTMLButtonElement>("[data-ots-how]");
  const howPanel = q("[data-ots-howpanel]");
  const modes = q("[data-ots-modes]");
  const ui = q(".dl-ui");

  const reduced = () => prefersReducedMotion();
  /** A phone on its side: the panels go down the right of it. */
  const low = () => innerHeight <= 520 && innerWidth * 3 >= innerHeight * 4;
  const phone = () => innerWidth < 760 || low();
  /** The result goes under the globe, not beside it. */
  const stacked = () =>
    !low() && (phone() || (innerWidth <= 1100 && innerHeight > innerWidth));

  /* ------------------------------------------------------------ the globe */

  let pin: LonLat | null = null;
  let locked = false;
  /** The far corner of the title's panel, read when the panels are measured. */
  let past = { x: 0, y: 0 };
  const globe = createTurnGlobe({
    canvas: q<HTMLCanvasElement>("[data-ots-globe] canvas"),
    surface,
    relief: RELIEF,
    pixel: () => (phone() ? 4 / 3 : Math.max(2, innerHeight / 430)),
    insets,
    start: { lon: -35, lat: 20 },
    focus: () => (locked ? null : pin),
    onTap: (at) => {
      if (locked) return;
      placePin(at, "tap");
    },
    onDraw: (g) => {
      placeMarks();
      const near = !g.isWhole();
      if (wholeBtn.hidden === near) wholeBtn.hidden = !near;
    },
  });

  /** What the panels cover. Heights are read without their slides. */
  function insets() {
    const h = (el: HTMLElement) => el.getBoundingClientRect().height;
    const w = (el: HTMLElement) => el.getBoundingClientRect().width;
    const edge = phone() ? 8 : 15;
    past = { x: edge + w(title) + 14, y: edge + h(title) + 10 };
    if (root.classList.contains("is-done")) {
      const banner = h(q(".dl-banner")) + 6;
      if (stacked())
        return { top: banner, right: 0, bottom: h(card) + edge + 12, left: 0 };
      return {
        top: low() ? banner : 16,
        right: w(card) + (low() ? 26 : 40),
        bottom: low() ? 8 : 22,
        left: 0,
      };
    }
    const below = foot.hidden ? 0 : h(foot);
    root.style.setProperty("--foot", `${Math.round(below)}px`);
    if (low()) return { top: past.y, right: w(foot) + 26, bottom: 8, left: 0 };
    // An answer is framed clear of the panels in the corners too, or under
    // them where there's no room between. While you're looking for the place,
    // the whole globe sits in the middle.
    const told = root.classList.contains("is-told");
    const beside = told && innerWidth - w(title) - w(side) > 660;
    return {
      top: phone() || (told && !beside) ? past.y - 2 : 14,
      right: beside ? w(side) + edge + 10 : 0,
      bottom: below ? below + edge + 18 : 20,
      left: beside ? w(title) + edge + 10 : 0,
    };
  }

  /* ------------------------------------------------------------ the marks */

  interface Mark {
    el: HTMLElement;
    at: LonLat;
    /** A plate goes beside its point, on whichever side has room. */
    side?: "over" | "under";
  }
  let marks: Mark[] = [];
  function mark(
    cls: string,
    html: string,
    at: LonLat,
    side?: Mark["side"],
  ): Mark {
    const el = document.createElement("div");
    el.className = `ots-mark ${cls}`;
    // A plate's words are in before it's measured, or it sits off its place.
    if (side) el.textContent = html;
    else el.innerHTML = html;
    labels.append(el);
    const m = { el, at, side };
    marks.push(m);
    placeMarks();
    return m;
  }
  function unmark(m: Mark | null): void {
    if (!m) return;
    m.el.remove();
    marks = marks.filter((x) => x !== m);
  }
  function clearMarks(): void {
    for (const m of marks) m.el.remove();
    marks = [];
    pinMark = null;
  }
  const sizes = new WeakMap<HTMLElement, { w: number; h: number }>();
  const sizeOf = (el: HTMLElement) => {
    let s = sizes.get(el);
    if (!s?.w) {
      s = { w: el.offsetWidth, h: el.offsetHeight };
      sizes.set(el, s);
    }
    return s;
  };
  function placeMarks(): void {
    if (!marks.length) return;
    const W = labels.clientWidth;
    const H = labels.clientHeight;
    const corner = phone() || root.classList.contains("is-done") ? null : past;
    for (const m of marks) {
      const s = globe.at(m.at);
      const show = s.z > 0.02;
      if (m.el.hidden === show) m.el.hidden = !show;
      if (!show) continue;
      let x = Math.round(s.x);
      let y = Math.round(s.y);
      if (m.side) {
        const { w, h } = sizeOf(m.el);
        const off = phone() ? 12 : 16;
        x = Math.round(clamp(x - w / 2, 6, W - w - 9));
        // Past the title's panel, not up against it.
        if (corner && y - h - off < corner.y) x = Math.max(x, corner.x);
        y = Math.round(
          clamp(m.side === "over" ? y - h - off : y + off, 6, H - h - 9),
        );
      }
      m.el.style.transform = `translate(${x}px, ${y}px)`;
    }
  }

  let pinMark: Mark | null = null;
  function placePin(at: LonLat, how: "tap" | "key"): void {
    const again = Boolean(pin);
    pin = at;
    if (pinMark) {
      // The old one lifts out where it stood while the new one drops.
      const old = pinMark;
      if (reduced()) unmark(old);
      else {
        const art = old.el.firstElementChild!;
        const a = art.animate(
          [
            { transform: "translateY(0)", opacity: 1 },
            { transform: "translateY(-9px)", opacity: 0 },
          ],
          { duration: 140, easing: "steps(4, end)", fill: "forwards" },
        );
        a.onfinish = a.oncancel = () => unmark(old);
      }
    }
    pinMark = mark("ots-pin", `${pinArt()}<i></i>`, at);
    if (!reduced()) {
      const [art, ring] = pinMark.el.children;
      art.animate(
        [
          { transform: "translateY(-24px)" },
          { transform: "translateY(0) scale(1.25, .75)", offset: 0.72 },
          { transform: "none" },
        ],
        { duration: 180, easing: "steps(7, end)" },
      );
      ring.animate(
        [
          { transform: "scale(.4)", opacity: 0 },
          { transform: "scale(.5)", opacity: 1, offset: 0.35 },
          { transform: "scale(2)", opacity: 0 },
        ],
        { duration: 460, easing: "steps(9, end)" },
      );
    }
    if (how === "tap") pickSound(again ? 1 : 0);
    if (lockBtn.disabled) lockBtn.disabled = false;
    tell();
    announce.textContent = `Pin at ${coords(at)}.`;
  }
  const coords = (at: LonLat) =>
    `${Math.abs(at.lat).toFixed(1)}\u00b0 ${at.lat >= 0 ? "north" : "south"}, ${Math.abs(at.lon).toFixed(1)}\u00b0 ${at.lon >= 0 ? "east" : "west"}`;
  function tell(): void {
    const text = pin
      ? "Zoom in and tap again to move it, or lock it in"
      : "Turn the globe and tap where you think it is";
    if (say.textContent !== text) say.textContent = text;
  }

  wholeBtn.addEventListener("click", () => globe.home());
  root.querySelectorAll<HTMLButtonElement>("[data-ots-zoom]").forEach((b) => {
    b.addEventListener("click", () =>
      globe.zoomBy(b.dataset.otsZoom === "in" ? 2 : 0.5),
    );
  });
  surface.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const way = (
      {
        ArrowUp: [0, 1],
        ArrowDown: [0, -1],
        ArrowLeft: [1, 0],
        ArrowRight: [-1, 0],
      } as Record<string, [number, number]>
    )[e.key];
    if (way) {
      const by = e.shiftKey ? 90 : 24;
      globe.turnBy(way[0] * by, way[1] * by);
    } else if (e.key === "+" || e.key === "=") globe.zoomBy(1.6);
    else if (e.key === "-" || e.key === "_") globe.zoomBy(1 / 1.6);
    else if (e.key === "0") globe.home();
    else if (e.key === "Enter" || e.key === " ") {
      if (locked) return;
      const { lon, lat } = globe.view;
      // The pin goes in the middle, and once it's there Enter locks it in.
      if (pin && angle(pin, { lon, lat }) < 1e-4) lock();
      else placePin({ lon, lat }, "key");
    } else return;
    e.preventDefault();
  });

  /* ------------------------------------------------------------ the data */

  const [data, factsReady] = await (async (): Promise<
    [Data, Promise<Facts | null>]
  > => {
    const { default: got } = await import("./on-the-spot.json");
    // What's said about each place comes once the globe's up: it's only
    // wanted after the first guess.
    const facts = globe.ready.then(() =>
      import("./on-the-spot-facts.json").then(
        (m) => m.default as unknown as Facts,
        () => null,
      ),
    );
    return [got as unknown as Data, facts];
  })();
  const today = todays(data, day);
  let mode: Mode = "daily";
  let five = today.five;
  let guesses: Guess[] = [];
  let st: State = stateOf(data, five, guesses);
  let more: MoreSaved = { day, sets: 0, points: 0, seen: {}, current: null };
  /** Bumped by every new round and place, so the last one's motion stops here. */
  let gen = 0;

  const kicker = () =>
    mode === "daily"
      ? `${GAME} ${today.list} \u00b7 ${shortDate()}`
      : `More places \u00b7 round ${more.sets + (st.done ? 0 : 1)} today`;

  /* ------------------------------------------------------------ panels */

  let scoreRun = 0;
  function setScore(to: number, animate: boolean): void {
    const run = ++scoreRun;
    const from = Number(scoreEl.textContent?.replace(/,/g, "")) || 0;
    const node = scoreEl.firstChild as Text;
    if (!animate || reduced()) {
      node.data = count(to);
      return;
    }
    void tween(
      360,
      (k) => {
        if (run === scoreRun)
          node.data = count(Math.round((from + (to - from) * k) / 10) * 10);
      },
      (k) => Math.round(k * 9) / 9,
    );
  }
  function setPips(): void {
    const telling = root.classList.contains("is-told");
    pips.innerHTML = five
      .map((_, k) => {
        const row = st.rows[k];
        return row
          ? `<i class="is-on" data-tier="${row.tier}"></i>`
          : `<i${k === st.rows.length && !telling ? ' class="is-now"' : ""}></i>`;
      })
      .join("");
    pips.setAttribute(
      "aria-label",
      `${st.rows.length} of ${PLACES} places guessed`,
    );
  }

  /** The panel along the bottom, out or in, its inside changed while it's away. */
  async function footTo(change: () => void, animate: boolean): Promise<void> {
    const away = `translateY(calc(100% + 40px))`;
    if (animate && !reduced() && !foot.hidden)
      await foot
        .animate([{ transform: "none" }, { transform: away }], {
          duration: 150,
          easing: "ease-in",
          fill: "forwards",
        })
        .finished.catch(() => undefined);
    change();
    foot.hidden = false;
  }
  async function footIn(animate: boolean): Promise<void> {
    foot.getAnimations().forEach((a) => a.cancel());
    if (!animate || reduced()) return;
    foot.animate(
      [
        { transform: "translateY(calc(100% + 40px))" },
        { transform: "translateY(-6px)", offset: 0.75 },
        { transform: "none" },
      ],
      { duration: 240, easing: "steps(12, end)" },
    );
  }

  /* ------------------------------------------------------------ a place */

  /** Name the next place, with the whole globe to find it on. */
  async function ask(animate: boolean): Promise<void> {
    const g = ++gen;
    const k = st.rows.length;
    const place = placeOf(data, five[k]);
    await footTo(() => {
      nth.textContent = `Place ${k + 1} of ${PLACES}`;
      askEl.textContent = place.ask;
      guessing.hidden = false;
      told.hidden = true;
      root.classList.remove("is-told");
      lockBtn.disabled = true;
    }, animate);
    if (g !== gen) return;
    clearMarks();
    globe.line(null);
    pin = null;
    locked = false;
    tell();
    setPips();
    globe.measure(animate);
    void globe.fly(globe.whole(globe.view), animate ? 620 : 0);
    await footIn(animate);
    announce.textContent = `${place.ask} Place ${k + 1} of ${PLACES}.`;
  }

  function save(): void {
    if (mode === "daily") return writeStore(STORE, { day, guesses });
    if (more.current) more.current.guesses = guesses;
    writeStore(MORE_STORE, more);
  }

  function lock(): void {
    if (!pin || locked) return;
    locked = true;
    const at = pin;
    guesses = [...guesses, [+at.lon.toFixed(4), +at.lat.toFixed(4)]];
    st = stateOf(data, five, guesses);
    if (mode === "daily")
      rememberToday(
        slug,
        day,
        st.done ? st.score : `${st.rows.length} of ${PLACES} places played`,
      );
    else if (st.done) {
      more.sets++;
      more.points += st.score;
    }
    save();
    lockSound();
    void reveal(st.rows.length - 1, true);
  }
  lockBtn.addEventListener("click", lock);

  /** What's said once it's in: how far off, its name, and one thing about it. */
  async function fillTold(row: Row): Promise<void> {
    const facts = await factsReady;
    q("[data-ots-far]").textContent =
      row.mi < 1
        ? "Less than a mile off"
        : `${count(row.mi)} ${row.mi === 1 ? "mile" : "miles"} off`;
    const chip = q("[data-ots-chip]");
    chip.dataset.tier = String(row.tier);
    chip.textContent = NEARNESS[row.tier];
    q("[data-ots-plus]").textContent = `+${count(row.points)}`;
    q("[data-ots-name]").textContent = row.place.name;
    q("[data-ots-where]").textContent =
      row.place.where === row.place.name ? "" : row.place.where;
    const fact = q("[data-ots-fact]");
    fact.textContent = facts ? `${facts.facts[row.place.i]} ` : "";
    if (facts) {
      const link = document.createElement("a");
      link.href = linkOf(facts, row.place.i);
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Read about it";
      fact.append(link);
    }
    nextBtn.textContent = st.done ? "See how you did" : "Next place";
  }

  const pathTo = (a: LonLat, b: LonLat, k: number): LonLat[] =>
    Array.from({ length: PATH_PIECES + 1 }, (_, i) =>
      between(a, b, (i / PATH_PIECES) * k),
    );

  /** The place itself, squared off in the color of how near you were. */
  const markPlace = (row: Row, plate = true): void => {
    mark("ots-spot", `<i data-tier="${row.tier}"></i>`, row.place.at);
    if (plate)
      mark("ots-plate is-place dl-px25", row.place.name, row.place.at, "over");
  };

  async function reveal(k: number, animate: boolean): Promise<void> {
    const g = ++gen;
    const live = () => g === gen;
    const row = st.rows[k];
    const from: LonLat = { lon: guesses[k][0], lat: guesses[k][1] };
    const to = row.place.at;
    const moving = animate && !reduced();
    if (!pinMark) pinMark = mark("ots-pin", `${pinArt()}<i></i>`, from);
    if (moving)
      pinMark.el.firstElementChild!.animate(
        [
          { transform: "none" },
          { transform: "scale(1.2, .7)", offset: 0.4 },
          { transform: "none" },
        ],
        { duration: 210, easing: "steps(6, end)" },
      );
    // Out of the way for the flight and the line, and back with what it found.
    const filled = fillTold(row);
    await footTo(() => {
      nth.textContent = `Place ${k + 1} of ${PLACES}`;
      guessing.hidden = true;
      told.hidden = false;
      root.classList.add("is-told");
    }, animate);
    await filled;
    if (!live()) return;
    globe.measure(animate);
    const far = angle(from, to);
    const view = globe.holding(from, to);
    // The nearer the guess, the longer it's drawn out: the last miles tick by.
    const near = row.tier >= 3;
    const ms = near
      ? 1500 + 250 * (row.tier - 3)
      : clamp(420 + far * 520, 520, 1300);
    if (moving) {
      const flown = globe.fly(view, ms);
      await wait(180);
      if (!live()) return;
      const tape = mark("ots-plate ots-tape dl-px15", "", from, "under");
      const node = document.createTextNode("0 mi");
      tape.el.append(node);
      sizes.set(tape.el, {
        w: tape.el.offsetWidth + 34,
        h: tape.el.offsetHeight,
      });
      let shown = -1;
      await tween(
        ms,
        (e) => {
          if (!live()) return;
          globe.line(pathTo(from, to, Math.max(0.002, e)));
          tape.at = between(from, to, e);
          const mi = Math.round(row.mi * e);
          if (mi !== shown) {
            node.data = `${count(mi)} mi`;
            tickSound(e, true);
            shown = mi;
          }
        },
        near ? easeLate : easeInOut,
      );
      await flown;
      if (near) await wait(260);
      if (!live()) return;
      unmark(tape);
    } else void globe.fly(view, 0);
    globe.line(pathTo(from, to, 1));
    markPlace(row);
    mark(
      "ots-plate dl-px15",
      `${count(row.mi)} mi`,
      from,
      "under",
    ).el.dataset.tier = String(row.tier);
    if (animate) hitSound(row.tier);
    if (moving) ripple(row);
    setPips();
    setScore(st.score, animate);
    await footIn(animate);
    if (!live()) return;
    if (animate) {
      announce.textContent = `${row.place.name}, ${row.place.where}. ${count(row.mi)} miles off. ${count(row.points)} points.`;
      nextBtn.focus({ preventScroll: true });
    }
  }
  /** Rings out from the place, more of them the nearer you were. */
  function ripple(row: Row): void {
    const rings = 1 + Math.max(0, row.tier - 1);
    for (let i = 0; i < rings; i++) {
      const m = mark(
        "ots-ring",
        `<i data-tier="${row.tier}"></i>`,
        row.place.at,
      );
      const a = m.el.firstElementChild!.animate(
        [
          { transform: "scale(.2)", opacity: 1 },
          { transform: "scale(1)", opacity: 0 },
        ],
        {
          duration: 620,
          delay: i * 150,
          easing: "steps(14, end)",
          fill: "both",
        },
      );
      a.onfinish = a.oncancel = () => unmark(m);
    }
  }

  nextBtn.addEventListener("click", () => {
    if (nextBtn.dataset.busy) return;
    nextSound();
    if (st.done) void finish(true);
    else void ask(true);
  });

  /* ------------------------------------------------------------ the result */

  function fillCard(): void {
    q("[data-ots-kicker]").textContent = kicker();
    q("[data-ots-rows]").innerHTML = st.rows
      .map(
        (r, k) =>
          `<li><button type="button" data-row="${k}"><i data-tier="${r.tier}"></i><span class="ots-who"></span><span class="ots-mi">${count(r.mi)} mi</span><b>${count(r.points)}</b></button></li>`,
      )
      .join("");
    root.querySelectorAll(".ots-who").forEach((el, k) => {
      el.textContent = st.rows[k].place.name;
    });
    const key = (what: string, text: string, amber = false) =>
      `<button type="button" class="dl-key dl-key-small${amber ? " dl-key-amber" : ""}" data-ots-${what}>${text}</button>`;
    const back = backKey("dl-key dl-key-small");
    const line = q("[data-ots-more-total]");
    if (mode === "daily") {
      cardKeys.innerHTML =
        setKey(slug, "dl-key dl-key-small dl-key-amber") +
        key("to-more", otherName("place")) +
        key("copy", sharesNatively() ? "Share result" : "Copy result") +
        back;
      line.innerHTML = setLine();
    } else {
      cardKeys.innerHTML =
        key("again", "Five more", true) +
        key("to-daily", "Today's five") +
        back;
      line.textContent =
        more.sets > 1
          ? `${more.sets} rounds today, ${count(more.points)} points`
          : "";
    }
    line.hidden = !line.textContent;
  }

  function makeBanner(): HTMLElement {
    const tier = tierScore(st.score);
    const el = document.createElement("div");
    el.className = "dl-banner";
    el.dataset.tier = String(tier);
    el.innerHTML = `<b class="dl-px25"></b><span class="dl-px15"></span>`;
    el.children[0].textContent = VERDICTS[tier];
    el.children[1].textContent = `${count(st.score)} of ${count(MAX_SCORE)}`;
    ui.append(el);
    return el;
  }

  /** All five on one globe, and the card. */
  async function finish(animate: boolean): Promise<void> {
    const g = ++gen;
    const live = () => g === gen;
    const moving = animate && !reduced();
    locked = true;
    setHow(false);
    clearMarks();
    globe.line(null);
    fillCard();
    const banner = makeBanner();
    const from = phone()
      ? "translateY(calc(100% + 40px))"
      : "translateX(calc(100% + 50px))";
    if (moving) {
      // Laid out and painted off the screen while nothing moves, then sent in.
      banner.style.transform = "translateY(-140%)";
      card.style.transform = from;
    }
    card.hidden = false;
    foot.hidden = true;
    root.classList.add("is-done");
    setPips();
    globe.measure(animate);
    st.rows.forEach((r, k) => {
      const m = mark(
        "ots-spot is-count dl-px15",
        `<i data-tier="${r.tier}">${k + 1}</i>`,
        r.place.at,
      );
      m.el.dataset.k = String(k);
    });
    const best = st.rows.reduce((a, b) => (b.mi < a.mi ? b : a));
    const whole = globe.whole(best.place.at);
    if (!moving) void globe.fly(whole, 0);
    if (animate) {
      announce.textContent = `${VERDICTS[tierScore(st.score)]}. ${count(st.score)} of ${count(MAX_SCORE)} points.`;
      q("[data-ots-kicker]").focus({ preventScroll: true });
    }
    const total = q("[data-ots-total]").firstChild as Text;
    total.data = count(moving ? 0 : st.score);
    if (!moving) return;
    for (let i = 0; i < 4; i++) await nextFrame();
    if (!live()) return;
    void globe.fly(whole, 700);
    banner.style.transform = card.style.transform = "";
    window.setTimeout(stampSound, 120);
    banner.animate(
      [
        { transform: "translateY(-110%)" },
        { transform: "translateY(14px)", offset: 0.4 },
        { transform: "translateY(-5px)", offset: 0.62 },
        { transform: "none" },
      ],
      { duration: 300, easing: "steps(8, end)" },
    );
    card.animate(
      [
        { transform: from },
        {
          transform: phone() ? "translateY(-8px)" : "translateX(-10px)",
          offset: 0.72,
        },
        { transform: "none" },
      ],
      { duration: 340, easing: "steps(13, end)" },
    );
    await wait(330);
    const plan = revealPlan([9000, 2400, 900, 120, 0][tierScore(st.score)]);
    const ms = 500 + st.score / 6;
    let text = "";
    await tween(
      ms,
      (e) => {
        if (!live()) return;
        const next = count(
          e >= 1
            ? st.score
            : Math.floor((st.score * countEase(plan, e)) / 10) * 10,
        );
        if (next === text) return;
        text = next;
        tickSound(0.6 + 0.4 * e, true);
        total.data = next;
      },
      (e) => Math.round(e * Math.round(ms / 40)) / Math.round(ms / 40),
    );
  }

  /** Go and look at one of the five again, from the card or its number. */
  function visit(k: number): void {
    const row = st.rows[k];
    if (!row) return;
    const from: LonLat = { lon: guesses[k][0], lat: guesses[k][1] };
    marks.filter((m) => m.el.matches(".ots-plate, .ots-pin")).forEach(unmark);
    mark("ots-pin", `${pinArt()}<i></i>`, from);
    mark("ots-plate is-place dl-px25", row.place.name, row.place.at, "over");
    globe.line(pathTo(from, row.place.at, 1));
    root.querySelectorAll<HTMLElement>("[data-row]").forEach((b) => {
      b.setAttribute("aria-pressed", String(Number(b.dataset.row) === k));
    });
    void globe.fly(
      globe.holding(from, row.place.at, phone() ? undefined : 96),
      700,
    );
  }

  async function share(btn: HTMLButtonElement): Promise<void> {
    const label = btn.textContent!;
    const text = shareText(
      GAME,
      today.list,
      playDate(),
      shareLines(st),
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
  card.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!b) return;
    if (b.dataset.row) return visit(Number(b.dataset.row));
    if (b.matches("[data-ots-copy]")) return void share(b);
    if (b.matches("[data-set-share]")) return;
    nextSound();
    if (b.matches("[data-ots-to-more]")) setMode("more", true);
    else if (b.matches("[data-ots-to-daily]")) setMode("daily", true);
    else if (b.matches("[data-ots-again]")) deal();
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
    if (open) q<HTMLButtonElement>("[data-ots-how-close]").focus();
  }
  howBtn.addEventListener("click", () => setHow(howPanel.hidden));
  const closeHow = () => {
    setHow(false);
    howBtn.focus();
  };
  q("[data-ots-how-close]").addEventListener("click", closeHow);
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !howPanel.hidden) closeHow();
  });

  /* ------------------------------------------------------------ rounds */

  function load(next: number[], saved: Guess[], animate: boolean): void {
    gen++;
    five = next;
    guesses = saved;
    st = stateOf(data, five, guesses);
    ui.querySelectorAll(".dl-banner").forEach((el) => el.remove());
    const back = root.classList.contains("is-done");
    root.classList.remove("is-done");
    card.hidden = true;
    clearMarks();
    globe.line(null);
    dayEl.textContent = kicker();
    setScore(st.score, false);
    if (back && !reduced())
      for (const el of [title, side])
        el.animate(
          [{ transform: "translateY(-120%)" }, { transform: "none" }],
          { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
        );
    if (st.done) void finish(false);
    else void ask(animate);
  }

  function deal(): void {
    const next = dealMore(data, day, more.seen);
    for (const i of next) more.seen[String(i)] = day;
    more.current = { five: next, guesses: [] };
    writeStore(MORE_STORE, more);
    load(next, [], true);
  }

  function readMore(): MoreSaved {
    const raw = readStore(MORE_STORE) as Partial<MoreSaved> | null;
    const seen: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw?.seen ?? {}))
      if (data.places[Number(k)] && Number.isFinite(v)) seen[k] = v;
    const now = raw?.day === day;
    const c = raw?.current;
    const good =
      c?.five?.length === PLACES && c.five.every((i) => data.places[i]);
    const current = good
      ? { five: c.five, guesses: readGuesses(c.guesses) }
      : null;
    return {
      day,
      sets: now ? Number(raw?.sets) || 0 : 0,
      points: now ? Number(raw?.points) || 0 : 0,
      seen,
      // One left half played carries over. One that's over stays with its day.
      current:
        current && !now && current.guesses.length >= PLACES ? null : current,
    };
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
      const saved = readDay(readStore(STORE), day, (s) =>
        readGuesses(s.guesses),
      );
      load(today.five, saved ?? [], fromUser);
      return;
    }
    more = readMore();
    if (more.current) load(more.current.five, more.current.guesses, fromUser);
    else deal();
  }

  initUnderlineTabs(modes);
  modes.addEventListener("utabs:change", (event) => {
    const next: Mode =
      (event as CustomEvent<string>).detail === "more" ? "more" : "daily";
    if (next === wanted) return;
    nextSound();
    setMode(next, true);
  });
  q("[data-ots-trow]").append(soundKey("dl-key dl-key-small"));

  /* ------------------------------------------------------------ sizes */

  let relay = 0;
  let size = "";
  function sizeUp(): void {
    const z = phone()
      ? 1
      : clamp(Math.min(innerWidth / 1440, innerHeight / 900), 1, 1.5);
    root.style.setProperty("--ots-z", z.toFixed(3));
    globe.measure();
  }
  new ResizeObserver(() => {
    const next = `${surface.clientWidth}x${surface.clientHeight}`;
    if (next === size) return;
    size = next;
    cancelAnimationFrame(relay);
    relay = requestAnimationFrame(sizeUp);
  }).observe(surface);
  // A question that wraps when its own font comes in changes the panel's height.
  void document.fonts?.ready.then(() => globe.measure());

  setMode(location.hash === HASH ? "more" : "daily", false);
  sizeUp();
  if (covered()) whenUncovered(() => globe.measure());

  // For the checks in a browser.
  (window as unknown as { __ots: unknown }).__ots = {
    globe,
    dark: isDark,
    holdBoth,
    state: () => ({ ...st, mode, locked, asked: st.rows.length }),
    place: (): Place =>
      placeOf(data, five[Math.min(st.rows.length, PLACES - 1)]),
    pin: (lon: number, lat: number) => placePin({ lon, lat }, "tap"),
    /** Put any place on the board, by its name. */
    load(...names: string[]) {
      mode = "more";
      const at = names.map((n) =>
        data.places.findIndex((p) => p[0].toLowerCase() === n.toLowerCase()),
      );
      load([...at, ...today.five].slice(0, PLACES), [], false);
    },
    names: () => data.places.map((p) => p[0]),
  };
}

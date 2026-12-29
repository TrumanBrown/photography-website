/**
 * Top ten: a list of ten things in order, and you name them. A right one takes
 * its own row and fills it with a bar as long as its real number. A wrong one
 * says where it came if it was close, and the fifth ends it. Then the rows
 * nobody named fill in from the bottom up.
 *
 * Today's list is the same for everyone. More lists keeps dealing from the
 * rest, leaving out the ones the days are about to play.
 *
 * Drawn with the page, not a map: the rows are HTML and the ground behind
 * them one small canvas. The rules are top-ten-core.ts, the lists
 * scripts/build-top-ten.mjs. Bound through [data-tt-*].
 */
import { clamp, isDark, planForTier, tween, wait } from "./pixel-game";
import { countEase } from "./day-list-reveal";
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
  nextSound,
  pickSound,
  soundKey,
  stampSound,
  stopHold,
  tickSound,
  unlockSound,
  wrongSound,
} from "./puzzle-sound";
import {
  MISSES,
  MISS_COST,
  TEN,
  TOP_TEN,
  VERDICTS,
  boardOf,
  find,
  fresh,
  keyOf,
  lettersOf,
  missLine,
  moreOrder,
  offersFor,
  ordinal,
  readProgress,
  shareLines,
  stateOf,
  subject,
  tierOf,
  todays,
  worthNow,
  type Board,
  type Data,
  type Names,
  type Offer,
  type Progress,
  type State,
} from "./top-ten-core";
import built from "./top-ten.json";
import { count } from "../units";
import { initUnderlineTabs, prefersReducedMotion } from "../motion";
import { covered, whenUncovered } from "../covered";

type Mode = "daily" | "more";
type MoreSaved = MoreState & { current: ({ i: number } & Progress) | null };

const { slug, name: GAME } = TOP_TEN;
const STORE = `${slug}-v1`;
const MORE_STORE = `${slug}-more-v1`;
const HASH = "#more-lists";
const data = built as unknown as Data;
/** Everything that can be typed for a list, a file each. */
const files = import.meta.glob<{ default: Names }>("./top-ten-names/*.json");

/** How long the longest bar takes to run out. */
const BAR_MS = 460;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));
const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** The ground: the sea's blue, lighter up top, in the pixels of the maps. */
const GROUND = {
  day: ["#5e9ee6", "#4f8edb", "#3f7fcf", "#3572bf"].map(hexRgb),
  night: ["#18336a", "#142b5b", "#10224a", "#0c1a3b"].map(hexRgb),
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export async function initTopTen(root: HTMLElement): Promise<void> {
  const day = dayNumber();
  // There's no list from before the puzzle: that day's page is today's.
  if (isYesterday() && day < dayOf(TOP_TEN.since)) {
    location.replace(location.pathname);
    return;
  }
  initSet(root);
  const q = <T extends Element = HTMLElement>(sel: string) =>
    root.querySelector<T>(sel)!;
  const ground = q<HTMLCanvasElement>("[data-tt-ground]");
  const ui = q(".dl-ui");
  const title = q("[data-tt-title]");
  const dayEl = q("[data-tt-day]");
  const askEl = q("[data-tt-title-text]");
  const scoreEl = q("[data-tt-score]");
  const rows = q("[data-tt-rows]");
  const hand = q("[data-tt-hand]");
  const say = q("[data-tt-say]");
  const lives = q("[data-tt-lives]");
  const form = q<HTMLFormElement>("[data-tt-form]");
  const input = q<HTMLInputElement>("[data-tt-input]");
  const listEl = q("[data-tt-list]");
  const goBtn = q<HTMLButtonElement>("[data-tt-go]");
  const showBtn = q<HTMLButtonElement>("[data-tt-show]");
  const wrong = q("[data-tt-wrong]");
  const card = q("[data-tt-card]");
  const cardKeys = q("[data-tt-card-keys]");
  const announce = q("[data-tt-announce]");
  const howBtn = q<HTMLButtonElement>("[data-tt-how]");
  const howPanel = q("[data-tt-howpanel]");
  const modes = q("[data-tt-modes]");

  const reduced = () => prefersReducedMotion();
  const stacked = () => innerWidth < 980;
  const side = () => innerHeight <= 520 && innerWidth / innerHeight >= 4 / 3;
  const touch = matchMedia("(pointer: coarse)");

  const today = todays(data, day);
  const boards = new Map<number, Promise<Board>>();
  /** A list with its names, fetched once. A failed fetch is tried again. */
  function boardAt(i: number): Promise<Board> {
    const had = boards.get(i);
    if (had) return had;
    const list = data.lists[i];
    const next = files[`./top-ten-names/${list.id}.json`]()
      .then(({ default: names }) => boardOf(list, data.pools, names))
      .catch((error: unknown) => {
        boards.delete(i);
        throw error;
      });
    boards.set(i, next);
    return next;
  }

  let mode: Mode = "daily";
  /** The ten alone until the names arrive, so the page has something to draw. */
  let board = boardOf(data.lists[today.i], data.pools, {
    r: data.lists[today.i].top.map(({ n }) => n).join("\n"),
  });
  let p: Progress = fresh();
  let st: State = stateOf(board, p);
  let more: MoreSaved = { ...readMore(null, day), current: null };
  /** Bumped by every new list, so the last one's motion stops touching this one. */
  let gen = 0;
  /** The empty row that's been tapped once. */
  let armed = 0;
  let busy = false;

  const nameOf = (c: string): string => board.byCode.get(c)!.n;

  /* ------------------------------------------------------------ the ground */

  function paintGround(): void {
    const px = stacked() ? 2 : 4;
    const W = Math.max(1, Math.ceil(root.clientWidth / px));
    const H = Math.max(1, Math.ceil(innerHeight / px));
    ground.width = W;
    ground.height = H;
    const ctx = ground.getContext("2d")!;
    const img = ctx.createImageData(W, H);
    const bands: RGB[] = GROUND[isDark() ? "night" : "day"];
    for (let y = 0; y < H; y++) {
      const at = (y / H) * (bands.length - 1);
      const i = Math.min(bands.length - 2, Math.floor(at));
      for (let x = 0; x < W; x++) {
        const on = at - i > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
        const c = bands[on ? i + 1 : i];
        const k = (y * W + x) * 4;
        img.data[k] = c[0];
        img.data[k + 1] = c[1];
        img.data[k + 2] = c[2];
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  /* ------------------------------------------------------------ the rows */

  const rowOf = (rank: number) => rows.children[rank - 1] as HTMLElement;

  const letters = (name: string): string =>
    lettersOf(name)
      .map(
        ([first, gaps]) =>
          `<span class="tt-letters">${esc(first)}${"<i></i>".repeat(gaps)}</span>`,
      )
      .join("");

  /** Put a row the way it stands: empty, tapped, showing letters, or filled. */
  function paintRow(rank: number, missed = false): void {
    const el = rowOf(rank);
    const { s, w } = board.list.top[rank - 1];
    const name = board.ten[rank - 1].n;
    const filled = missed || st.found.has(rank);
    const hinted = st.hints.has(rank);
    el.className = `tt-row ${filled ? (missed ? "is-missed" : "is-found") : "is-open"}`;
    if (filled) {
      el.style.setProperty("--w", String((w ?? 1000) / 1000));
      el.innerHTML = `<span class="tt-bar"></span><span class="tt-n">${rank}</span><b>${esc(name)}</b><span class="tt-v">${esc(s ?? "")}</span>${missed ? '<span class="dl-sr">not named</span>' : ""}`;
      const b = el.querySelector("b")!;
      if (b.scrollWidth > b.clientWidth) el.classList.add("is-long");
      return;
    }
    const pay = worthNow(rank, st.hints);
    const ask = armed === rank;
    el.classList.toggle("is-armed", ask);
    el.innerHTML =
      `<span class="tt-n">${rank}</span>` +
      `<b aria-hidden="true">${ask ? "Show its first letters" : hinted ? letters(name) : ""}</b>` +
      `<span class="tt-v" aria-hidden="true">${ask ? `\u2212${pay / 2}` : `${pay} pts`}</span>` +
      (hinted
        ? `<span class="dl-sr">Not named yet. ${lettersOf(name)
            .map(([first, gaps]) => `${first} and ${gaps} more`)
            .join(", ")}</span>`
        : `<button type="button" class="tt-hint" data-tt-hint="${rank}" aria-label="Number ${rank}, not named yet. ${ask ? "Press again to show" : "Show"} its first letters for half of its ${pay} points"></button>`);
  }
  function paintRows(): void {
    for (let r = 1; r <= TEN; r++) paintRow(r, st.done && !st.found.has(r));
  }

  /** A filled row's bar runs out from its number. */
  function runBar(rank: number): void {
    if (reduced()) return;
    const el = rowOf(rank);
    const w = (board.list.top[rank - 1].w ?? 1000) / 1000;
    const ms = BAR_MS * (0.45 + 0.55 * w);
    el.querySelector(".tt-bar")!.animate(
      [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }],
      {
        duration: ms,
        // A step every 20 ms. Any coarser and a short bar looks stuck.
        easing: `steps(${Math.ceil(ms / 20)}, end)`,
      },
    );
    el.querySelector(".tt-v")!.animate(
      [{ opacity: 0 }, { opacity: 0, offset: 0.99 }, { opacity: 1 }],
      { duration: ms },
    );
  }
  function bump(el: Element): void {
    if (reduced()) return;
    el.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.02, 1.12)", offset: 0.4 },
        { transform: "scale(1)" },
      ],
      { duration: 220, easing: "steps(6, end)" },
    );
  }
  function shake(el: Element): void {
    if (reduced()) return;
    el.animate(
      [0, -8, 8, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 260, easing: "steps(6, end)" },
    );
  }
  /** What it brought or cost pops off the thing it was paid for. */
  function pop(host: HTMLElement, text: string, good = false): void {
    if (reduced()) return;
    const el = document.createElement("span");
    el.className = `tt-pop${good ? " is-good" : ""}`;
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
  let scoreRun = 0;
  function setScore(to: number, animate: boolean): void {
    const run = ++scoreRun;
    const from = Number(scoreEl.textContent?.replace(/,/g, "")) || 0;
    if (!animate || reduced()) {
      scoreEl.textContent = count(to);
      return;
    }
    void tween(
      320,
      (k) => {
        if (run === scoreRun)
          scoreEl.textContent = count(
            k >= 1 ? to : Math.round((from + (to - from) * k) / 10) * 10,
          );
      },
      (k) => Math.round(k * 6) / 6,
    );
  }

  /* ------------------------------------------------------------ the hand */

  /** The line over the box: what to do, or how the last guess went. */
  function tell(text?: string): void {
    say.textContent =
      text ??
      (st.found.size
        ? `${TEN - st.found.size} to go`
        : "Ten to name, in any order");
    const left = MISSES - st.misses.length;
    [...lives.querySelectorAll("i")].forEach((el, i) =>
      el.classList.toggle("is-gone", i >= left),
    );
    lives.setAttribute("aria-label", `${plural(left, "miss", "misses")} left`);
  }

  /** A wrong guess, and where it came if it's on the list at all. */
  function fillWrong(): void {
    wrong.hidden = !st.misses.length;
    wrong.innerHTML = st.misses
      .map((c) => {
        const rank = board.rank.get(c);
        return `<li>${esc(nameOf(c))}${rank ? ` <em>${ordinal(rank)}</em>` : ""}</li>`;
      })
      .join("");
  }

  let offers: Offer[] = [];
  let at = -1;
  const used = () => new Set(p.picks);

  function shut(): void {
    offers = [];
    at = -1;
    listEl.hidden = true;
    listEl.innerHTML = "";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function point(i: number): void {
    at = i;
    [...listEl.children].forEach((el, k) =>
      el.setAttribute("aria-selected", String(k === i)),
    );
    if (i >= 0) {
      input.setAttribute("aria-activedescendant", `tt-opt-${i}`);
      const el = listEl.children[i] as HTMLElement;
      const room = listEl.clientHeight;
      if (el.offsetTop < listEl.scrollTop) listEl.scrollTop = el.offsetTop - 5;
      else if (el.offsetTop + el.offsetHeight > listEl.scrollTop + room)
        listEl.scrollTop = el.offsetTop + el.offsetHeight + 5 - room;
    } else input.removeAttribute("aria-activedescendant");
  }
  /** One letter of a chain's name says nothing yet. One of a country's does. */
  const short = (text: string) =>
    !board.list.pool && keyOf(text).replace(/ /g, "").length < 2;
  function offer(): void {
    const text = input.value;
    goBtn.disabled = !text.trim() || busy;
    if (!text.trim()) {
      shut();
      tell();
      return;
    }
    offers = short(text) ? [] : offersFor(text, board, used(), 40);
    if (!offers.length) {
      const known = find(text, board);
      shut();
      if (busy) return;
      if (known && used().has(known.c)) tell(`You've had ${known.n} already`);
      else if (known || short(text)) tell();
      else tell("I don't know that one");
      return;
    }
    tell();
    listEl.innerHTML = offers
      .map(
        ({ name, via }, i) =>
          `<li role="option" id="tt-opt-${i}" aria-selected="false" data-i="${i}">${esc(name.n)}${via ? `<small>${esc(via)}</small>` : ""}</li>`,
      )
      .join("");
    // As much as fits over the box on a phone, or under it. The last name's
    // cut through, to show there are more.
    const box = input.getBoundingClientRect();
    const page = root.getBoundingClientRect();
    const room =
      stacked() && !side() ? box.top - page.top : page.bottom - box.bottom;
    listEl.style.maxHeight = `${Math.round(clamp(room - 28, 88, 234))}px`;
    listEl.hidden = false;
    listEl.scrollTop = 0;
    input.setAttribute("aria-expanded", "true");
    point(0);
  }
  input.addEventListener("input", () => {
    disarm();
    offer();
  });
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
    if (li) take(offers[Number(li.dataset.i)].name.n);
  });
  /** Put a name in the field, ready to guess. */
  function take(name: string): void {
    input.value = name;
    shut();
    goBtn.disabled = busy;
    pickSound(0);
    if (!touch.matches) goBtn.focus({ preventScroll: true });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy || st.done) return;
    // The whole name goes straight in. Part of one becomes the name that's
    // pointed at, so a guess is never a surprise.
    const whole = find(input.value, board);
    if (whole && !used().has(whole.c)) return guess(whole.c);
    if (whole) return tell(`You've had ${whole.n} already`);
    if (offers.length) return take(offers[Math.max(0, at)].name.n);
    if (input.value.trim())
      tell("I don't know that one, so it's free. Check the spelling");
    shake(input.parentElement!);
  });

  /* ------------------------------------------------------------ guessing */

  function save(): void {
    if (mode === "daily") return writeStore(STORE, { day, ...p });
    if (!more.current) return;
    more.current = { i: more.current.i, ...p };
    writeStore(MORE_STORE, more);
  }

  function guess(c: string): void {
    input.value = "";
    shut();
    disarm();
    goBtn.disabled = true;
    pick(c);
    if (!st.done) input.focus({ preventScroll: true });
  }

  function pick(c: string): void {
    const n = subject(board, c);
    const note = board.free.get(c);
    if (note) {
      pickSound(0);
      tell(note);
      announce.textContent = `${note} That one costs nothing.`;
      return;
    }
    p = { ...p, picks: [...p.picks, c] };
    st = stateOf(board, p);
    save();
    setScore(st.score, true);
    const rank = board.rank.get(c);
    if (rank && rank <= TEN) {
      paintRow(rank);
      const row = rowOf(rank);
      runBar(rank);
      bump(row);
      pop(row, `+${st.found.get(rank)}`, true);
      pickSound(st.found.size - 1);
      const left = TEN - st.found.size;
      tell(
        left
          ? `${n} is ${ordinal(rank)}. ${left} to go`
          : `${n} is ${ordinal(rank)}, and that's all ten`,
      );
      announce.textContent = `${say.textContent}. ${board.list.top[rank - 1].s ?? ""}`;
    } else {
      wrongSound();
      pop(lives, `\u2212${MISS_COST}`);
      tell(missLine(board, c));
      fillWrong();
      announce.textContent = `${say.textContent}. ${plural(MISSES - st.misses.length, "miss", "misses")} left.`;
      shake(hand);
    }
    if (st.done) void finish(true);
  }

  function disarm(): void {
    const was = armed;
    armed = 0;
    if (was && !st.done) paintRow(was);
  }
  // A tap asks, a second one on the same row buys.
  rows.addEventListener("pointerdown", (e) => {
    if ((e.target as Element).closest("[data-tt-hint]")) e.preventDefault();
  });
  rows.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-tt-hint]");
    if (!b || busy || st.done) return;
    const rank = Number(b.dataset.ttHint);
    const byKey = document.activeElement === b;
    if (armed !== rank) {
      disarm();
      armed = rank;
      paintRow(rank);
      pickSound(0);
    } else {
      armed = 0;
      p = { ...p, hints: [...p.hints, rank] };
      st = stateOf(board, p);
      save();
      paintRow(rank);
      buySound();
      bump(rowOf(rank));
      const spelled = lettersOf(board.ten[rank - 1].n)
        .map(([first]) => first)
        .join(" ");
      announce.textContent = `Number ${rank} starts with ${spelled}. It's worth ${worthNow(rank, st.hints)} now.`;
    }
    if (byKey)
      (rowOf(rank).querySelector<HTMLElement>(".tt-hint") ?? input).focus({
        preventScroll: true,
      });
  });

  showBtn.addEventListener("click", () => {
    if (busy || st.done) return;
    buySound();
    p = { ...p, shown: true };
    st = stateOf(board, p);
    save();
    void finish(true);
  });

  /* ------------------------------------------------------------ the result */

  const nextMore = () => pickMore(moreOrder(data, day), more, Infinity);
  const moreLeft = () => nextMore() !== null;
  const moreN = () =>
    more.current
      ? Math.max(1, more.played.indexOf(more.current.i) + 1)
      : more.played.length;
  const kicker = () =>
    mode === "daily"
      ? `${GAME} ${today.list} \u00b7 ${shortDate()}`
      : `More lists \u00b7 number ${moreN()} today`;

  function fillCard(): void {
    q("[data-tt-kicker]").textContent = kicker();
    q("[data-tt-card-name]").textContent = `${st.found.size} of ${TEN}`;
    const cost = st.misses.length * MISS_COST;
    const points = [...st.found.values()].reduce((a, b) => a + b, 0);
    const helped = [...st.found.keys()].filter((r) => st.hints.has(r)).length;
    q("[data-tt-points]").innerHTML =
      `<dt>Named${helped ? `, ${helped} with a hint` : ""}</dt><dd>${count(points)}</dd>` +
      (cost
        ? `<dt>${plural(st.misses.length, "miss", "misses")}</dt><dd>\u2212${count(Math.min(cost, points))}</dd>`
        : "") +
      `<dt class="is-total">Score</dt><dd class="is-total" data-tt-total>0</dd>`;
    const after = [...board.rank.keys()].slice(TEN, TEN + 3).map(nameOf);
    const next = q("[data-tt-after]");
    next.hidden = !after.length;
    next.textContent = `11th to 13th: ${after.join(", ")}.`;
    const { source, date, url } = board.list;
    const src = q("[data-tt-src]");
    src.innerHTML = `From <a target="_blank" rel="noopener"></a>, ${esc(date)}.`;
    const a = src.querySelector("a")!;
    a.href = url;
    a.textContent = source;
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
      `<button type="button" class="dl-key dl-key-small${amber ? " dl-key-amber" : ""}" data-tt-${what}>${text}</button>`;
    const total = q("[data-tt-more-total]");
    const back = backKey("dl-key dl-key-small");
    let words = "";
    if (mode === "daily") {
      cardKeys.innerHTML =
        setKey(slug, "dl-key dl-key-small dl-key-amber") +
        key("to-more", otherName("list")) +
        key("copy", sharesNatively() ? "Share result" : "Copy result") +
        back;
      words = setLine();
    } else if (moreLeft()) {
      words = moreSoFar();
      cardKeys.innerHTML =
        key("next", "Next list", true) + key("to-daily", "Today's list") + back;
    } else {
      words = `${moreSoFar()}. That's every one there is today`;
      cardKeys.innerHTML = key("to-daily", "Today's list", true) + back;
    }
    total.innerHTML = words;
    total.hidden = !words;
  }

  function makeBanner(): HTMLElement {
    const tier = tierOf(st.score);
    const el = document.createElement("div");
    el.className = "dl-banner";
    el.dataset.tier = String(tier);
    el.innerHTML = `<b class="dl-px25"></b><span class="dl-px15"></span>`;
    el.children[0].textContent = VERDICTS[tier];
    el.children[1].textContent = `${st.found.size} of ${TEN} named`;
    ui.append(el);
    return el;
  }
  function dropBanner(el: HTMLElement): void {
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

  /** Slide the title and the hand off, or back on. */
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

  /** It's over: the rows nobody named, from the tenth up, then the result. */
  async function finish(animate: boolean): Promise<void> {
    const g = gen;
    const live = () => g === gen;
    busy = true;
    disarm();
    showBtn.disabled = goBtn.disabled = true;
    shut();
    input.blur();
    if (mode === "daily") rememberToday(slug, day, st.score);
    else if (more.current) {
      more.scores[String(more.current.i)] = st.score;
      save();
    }
    const lastOfDay = mode === "more" && !moreLeft();
    // The next list's names, so its first letter finds them already here.
    const after = mode === "more" ? nextMore() : null;
    if (after !== null) void boardAt(after).catch(() => undefined);
    const missed = Array.from({ length: TEN }, (_, i) => TEN - i).filter(
      (r) => !st.found.has(r),
    );
    if (animate && !reduced()) {
      await wait(missed.length ? 620 : 520);
      for (const [i, r] of missed.entries()) {
        if (!live()) return;
        paintRow(r, true);
        runBar(r);
        tickSound(i / missed.length);
        await wait(130);
      }
      if (!missed.length)
        for (let r = TEN; r >= 1; r--) {
          if (!live()) return;
          bump(rowOf(r));
          tickSound(1 - r / TEN);
          await wait(45);
        }
      await wait(missed.length ? 520 : 200);
      if (!live()) return;
    } else for (const r of missed) paintRow(r, true);

    const tier = tierOf(st.score);
    setHow(false);
    fillCard();
    await panels(false, animate);
    if (!live()) return;
    root.classList.add("tt-done");
    card.hidden = false;
    const banner = makeBanner();
    if (animate && !reduced()) {
      // Laid out and painted just off the screen, with nothing moving, and only
      // then sent in.
      banner.style.transform = "translateY(-130%)";
      card.style.transform =
        stacked() && !side() ? "translateY(130%)" : "translateX(-120%)";
      banner.style.willChange = card.style.willChange = "transform";
      for (let i = 0; i < 3; i++) await nextFrame();
      banner.style.transform = card.style.transform = "";
      if (!live()) return;
      dropBanner(banner);
    }
    if (animate) {
      hitSound(tier);
      announce.textContent = `${VERDICTS[tier]}. ${st.found.size} of ${TEN} named, ${count(st.score)} points. In order: ${board.ten.map(({ n }) => n).join(", ")}.`;
      q("[data-tt-card-name]").focus({ preventScroll: true });
    }
    const total = q("[data-tt-total]");
    if (!animate || reduced()) {
      total.textContent = count(st.score);
      if (animate && lastOfDay) doneSound();
      return;
    }
    const up = stacked() && !side();
    card.animate(
      [
        { transform: up ? "translateY(110%)" : "translateX(-115%)" },
        {
          transform: up ? "translateY(-8px)" : "translateX(10px)",
          offset: 0.7,
        },
        { transform: "none" },
      ],
      { duration: 320, easing: "steps(8, end)" },
    );
    await wait(260);
    const plan = planForTier(tier);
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
      shareLines(board, p),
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
    if (b.matches("[data-tt-copy]")) return void share(b);
    nextSound();
    if (b.matches("[data-tt-to-more]")) void setMode("more", true);
    else if (b.matches("[data-tt-to-daily]")) void setMode("daily", true);
    else if (b.matches("[data-tt-next]")) dealMore();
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
    if (open) q<HTMLButtonElement>("[data-tt-how-close]").focus();
  }
  howBtn.addEventListener("click", () => setHow(howPanel.hidden));
  const closeHow = () => {
    setHow(false);
    howBtn.focus();
  };
  q("[data-tt-how-close]").addEventListener("click", closeHow);
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !howPanel.hidden) closeHow();
  });

  /* ------------------------------------------------------------ rounds */

  /** Resolves once the hobby scene that opened the page has gone. */
  const uncovered = new Promise<void>((resolve) => {
    if (covered()) whenUncovered(resolve);
    else resolve();
  });

  /** Put a list on the board, as far along as `saved` says. */
  function loadList(next: Board, saved: Progress): void {
    const g = ++gen;
    stopHold();
    board = next;
    p = saved;
    st = stateOf(board, p);
    armed = 0;
    busy = false;
    const { list } = board;
    askEl.textContent = list.title;
    const note = q("[data-tt-note]");
    note.textContent = list.foot ?? "";
    note.hidden = !list.foot && !list.measure;
    // The year's enough here. The result says the day, where there is one.
    const year = list.date.slice(-4);
    q("[data-tt-measure]").textContent = list.measure
      ? `${list.measure}, ${year}`
      : year;
    input.setAttribute("aria-label", list.ask);
    dayEl.textContent = kicker();
    ui.querySelectorAll(".dl-banner").forEach((el) => el.remove());
    const back = root.classList.contains("tt-done");
    root.classList.remove("tt-done");
    card.hidden = true;
    card.style.willChange = "";
    input.value = "";
    shut();
    goBtn.disabled = true;
    showBtn.disabled = false;
    lives.innerHTML = "<i></i>".repeat(MISSES);
    paintRows();
    fillWrong();
    setScore(st.score, false);
    tell();
    if (st.done) {
      void finish(false);
      return;
    }
    void panels(true, back);
    announce.textContent = list.ask;
    if (!touch.matches && !covered()) input.focus({ preventScroll: true });
    void uncovered.then(() => {
      if (g === gen && !p.picks.length) dropIn();
    });
  }

  /** The empty rows land one after another, the first at the top. */
  function dropIn(): void {
    if (reduced()) return;
    pickSound(1);
    for (let r = 1; r <= TEN; r++)
      rowOf(r).animate(
        [
          { transform: "translateY(-14px)", opacity: 0 },
          { transform: "translateY(3px)", opacity: 1, offset: 0.7 },
          { transform: "none", opacity: 1 },
        ],
        {
          duration: 180,
          delay: (r - 1) * 28,
          easing: "steps(5, end)",
          fill: "backwards",
        },
      );
  }

  /** Bumped by every list asked for, so a slow one never lands on a newer. */
  let asked = 0;
  /** A list's board once its names are here, or null if it isn't wanted now. */
  async function fetchBoard(i: number): Promise<Board | null> {
    const mine = ++asked;
    // Whatever's up until then isn't the list being played.
    busy = goBtn.disabled = true;
    try {
      const next = await boardAt(i);
      return mine === asked ? next : null;
    } catch {
      if (mine === asked)
        tell("The list didn't load. Reload the page to try again.");
      return null;
    }
  }

  /** Deal the next More list: one this browser has never started, if any. */
  function dealMore(): void {
    const i = nextMore();
    if (i == null) return;
    more = { ...startMore(more, i), current: null };
    more.played = [...more.played, i];
    more.current = { i, ...fresh() };
    writeStore(MORE_STORE, more);
    void fetchBoard(i).then((next) => next && loadList(next, fresh()));
  }

  let wanted: Mode = "daily";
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
      const own = await fetchBoard(today.i);
      if (!own) return;
      const saved = readDay(readStore(STORE), day, (s) => readProgress(s, own));
      return loadList(own, saved ?? fresh());
    }
    const raw = readStore(MORE_STORE) as MoreSaved | null;
    const i = raw?.current?.i;
    more = { ...readMore(raw, day), current: null };
    if (typeof i !== "number" || !data.lists[i]) return dealMore();
    const own = await fetchBoard(i);
    if (!own) return;
    const saved = readProgress(raw!.current, own);
    // One left half played carries over as the day's first.
    if (raw!.day !== day) {
      if (stateOf(own, saved).done) return dealMore();
      more.played = [i];
    }
    more.current = { i, ...saved };
    loadList(own, saved);
  }

  initUnderlineTabs(modes);
  modes.addEventListener("utabs:change", (event) => {
    const next: Mode =
      (event as CustomEvent<string>).detail === "more" ? "more" : "daily";
    if (next === wanted) return;
    nextSound();
    void setMode(next, true);
  });
  q("[data-tt-trow]").append(soundKey("dl-key dl-key-small"));

  /* ------------------------------------------------------------ sizes */

  function sizeUp(): void {
    const z = stacked()
      ? 1
      : clamp(Math.min(innerWidth / 1440, innerHeight / 900), 1, 1.6);
    root.style.setProperty("--tt-z", z.toFixed(3));
    paintGround();
  }
  let size = "";
  addEventListener("resize", () => {
    const next = `${innerWidth}x${innerHeight}`;
    if (next === size) return;
    size = next;
    sizeUp();
  });
  new MutationObserver(paintGround).observe(document.documentElement, {
    attributeFilter: ["class"],
  });
  // A phone's keyboard covers the page without resizing it, so the game takes
  // whatever's left above it.
  const vv = window.visualViewport;
  function fitKeyboard(): void {
    if (!vv || !touch.matches) return;
    const typing =
      document.activeElement === input &&
      innerHeight - vv.height > 120 &&
      vv.scale < 1.05;
    root.classList.toggle("tt-typing", typing);
    root.style.height = typing ? `${Math.round(vv.height)}px` : "";
    root.style.transform = typing
      ? `translateY(${Math.round(vv.offsetTop)}px)`
      : "";
  }
  vv?.addEventListener("resize", fitKeyboard);
  vv?.addEventListener("scroll", fitKeyboard);
  input.addEventListener("blur", () => window.setTimeout(fitKeyboard, 60));

  sizeUp();
  void setMode(location.hash === HASH ? "more" : "daily", false);

  // For the checks in a browser: the list, and any one of them put on the board.
  (window as unknown as { __tt: unknown }).__tt = {
    board: () => ({
      id: board.list.id,
      ten: board.ten.map(({ n }) => n),
      after: [...board.rank.keys()].slice(TEN, TEN + 3).map(nameOf),
    }),
    state: () => ({
      score: st.score,
      done: st.done,
      busy,
      mode,
      misses: st.misses.length,
      found: [...st.found.keys()],
    }),
    ids: () => data.lists.map(({ id }) => id),
    async load(id: string) {
      mode = "more";
      more = { ...more, current: null };
      const next = await fetchBoard(data.lists.findIndex((l) => l.id === id));
      if (next) loadList(next, fresh());
    },
  };
}

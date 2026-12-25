/**
 * What was that?, a photo game: one of my worst animal photos, four animals
 * to pick from, and then the good photo of the same animal, if I ever got
 * one. Ten photos a game, and the end is a wall of the ten.
 *
 * The rounds, the deal and the layout sums are in ./what-was-that-game.ts.
 * The pictures' addresses come from the page (data-pics, WhatWasThat.astro),
 * never an import here, so the deploy can move them to Blob
 * (docs/hobbies.md#what-was-that).
 *
 * Photos are decoded before they show, everything that moves is a transform
 * or an opacity, and any press settles what's still moving.
 */
import { siteConfig } from "../../../site.config";
import { canvasFont, canvasFontReady } from "../canvas-font";
import { prefersReducedMotion } from "../motion";
import { loadPlate } from "../plate-dots";
import { speciesName } from "../species-name.js";
import {
  aName,
  askRect,
  deal,
  type Dealt,
  endLine,
  fit,
  OPENING,
  pairRects,
  type Rect,
  type Round,
  ROUNDS,
  shareLine,
  type Size,
  wallRows,
} from "./what-was-that-game";

const SHARE_URL = `${siteConfig.domain}/hobbies/what-was-that`;

export interface Picture extends Size {
  src: string;
}
/** One round's pictures: the bad one, a small copy for the wall, and the good one. */
export interface RoundPictures {
  bad: Picture & { small: string };
  good: Picture | null;
}

type State = "ask" | "wait" | "told" | "end";
interface Mark {
  ok: boolean;
  /** What they picked, or null for a photo that never loaded. */
  said: string | null;
}
interface Print {
  node: HTMLElement;
  rect: Rect;
}
type Play = Dealt & Round & { pics: RoundPictures };

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const phoneQuery = "(max-width: 767px)";

export function initWhatWasThat(root: HTMLElement): void {
  const need = <T extends HTMLElement>(name: string): T => {
    const node = root.querySelector<T>(`[data-wwt-${name}]`);
    if (!node) throw new Error(`What was that: missing ${name}`);
    return node;
  };
  const stage = need("stage");
  const title = need("title");
  const line = need("line");
  const count = need("count");
  const meterMarks = need("marks");
  const answers = need("answers");
  const after = need("after");
  const next = need<HTMLButtonElement>("next");
  const end = need("end");
  const copyLine = need("copyline");
  const copyKey = need<HTMLButtonElement>("copy");
  const saveKey = need<HTMLButtonElement>("save");
  const status = need("status");
  const pictures = JSON.parse(root.dataset.pics ?? "[]") as RoundPictures[];

  const narrow = matchMedia(phoneQuery);
  const phone = () => narrow.matches;
  const captionRoom = () => (phone() ? 20 : 26);
  const stageSize = (): Size => ({
    w: stage.clientWidth,
    h: stage.clientHeight,
  });

  /* ---------- Pictures, always decoded before they show ---------- */

  const kept = new Map<
    string,
    { img: HTMLImageElement; ready: Promise<boolean> }
  >();
  const keep = (src: string, img: HTMLImageElement) => {
    const entry = {
      img,
      ready: img.decode().then(
        () => true,
        () => false,
      ),
    };
    kept.set(src, entry);
    return entry;
  };
  const picture = (p: Picture) => {
    const had = kept.get(p.src);
    if (had) return had;
    const img = new Image(p.w, p.h);
    img.alt = "";
    img.draggable = false;
    img.src = p.src;
    return keep(p.src, img);
  };
  const load = (play: Play | undefined) =>
    play &&
    Promise.all([
      picture(play.pics.bad).ready,
      play.pics.good ? picture(play.pics.good).ready : true,
    ]);

  /* ---------- Motion ---------- */

  let running: Animation[] = [];
  const move = (
    node: Element,
    frames: Keyframe[],
    options: { duration: number; delay?: number; easing?: string },
  ): void => {
    if (prefersReducedMotion() || typeof node.animate !== "function") return;
    const animation = node.animate(frames, {
      fill: "both",
      easing: "cubic-bezier(.2,.8,.25,1)",
      ...options,
    });
    animation.onfinish = () => animation.cancel();
    running.push(animation);
  };
  const settle = () => {
    running.forEach((animation) => animation.cancel());
    running = [];
  };
  const put = (print: Print, rect: Rect) => {
    print.rect = rect;
    const { style } = print.node;
    style.left = `${rect.x}px`;
    style.top = `${rect.y}px`;
    style.width = `${rect.w}px`;
    style.height = `${rect.h}px`;
  };
  /** A place for a print of this shape, out of sight under another one. */
  const under = (over: Rect, shape: Size): Rect => {
    const size = fit(shape.w / shape.h, over.w * 0.9, over.h * 0.9);
    return {
      x: over.x + (over.w - size.w) / 2,
      y: over.y + (over.h - size.h) / 2,
      ...size,
    };
  };
  /** Where a print was, written as a transform of where it is now. */
  const from = (now: Rect, was: Rect) =>
    `translate(${was.x - now.x}px, ${was.y - now.y}px) scale(${was.w / now.w}, ${was.h / now.h})`;

  /* ---------- What's on the page ---------- */

  let games = 0;
  let deck: Play[] = [];
  let upcoming: Play[] = [];
  let at = 0;
  let marks: Mark[] = [];
  let state: State = "ask";
  /** Counts screens, so a late picture or timer can't touch the next one. */
  let screen = 0;
  let bad: Print | null = null;
  let good: Print | null = null;
  /** The good photo, already up behind the bad one while you decide. */
  let behind: Print | null = null;
  let bigIsBad = false;
  let review = false;

  const set = (to: State) => {
    state = to;
    root.dataset.state = to;
  };

  const dealt = (game: number): Play[] =>
    deal(game).map((d) => ({
      ...ROUNDS[d.index],
      ...d,
      pics: pictures[d.index],
    }));

  function print(p: Picture, alt: string): Print {
    const node = el("figure", "print");
    const { img } = picture(p);
    img.alt = alt;
    node.append(img);
    return { node, rect: { x: 0, y: 0, w: 0, h: 0 } };
  }

  function caption(
    rect: Rect,
    head: string,
    text: string,
    beside = false,
  ): HTMLElement {
    const node = el("div", "cap");
    if (head) node.append(el("b", "", head));
    node.append(beside ? el("span", "", text) : ` ${text}`);
    if (beside) {
      const x = rect.x + rect.w + 12;
      node.style.left = `${x}px`;
      node.style.bottom = `${stage.clientHeight - (rect.y + rect.h) - 3}px`;
      node.style.width = `${Math.max(80, stage.clientWidth - x)}px`;
    } else {
      node.style.left = `${rect.x}px`;
      node.style.top = `${rect.y + rect.h + (phone() ? 3 : 7)}px`;
      node.style.width = `${rect.w}px`;
    }
    stage.append(node);
    return node;
  }
  const clearExtras = () =>
    stage
      .querySelectorAll(".cap, .tick, .wait")
      .forEach((node) => node.remove());

  /** Two ticks in the margin, level with the animal, so nothing sits on it. */
  function ticks(rect: Rect, [fx, fy]: number[]): void {
    const long = phone() ? 7 : 10;
    const tick = (x: number, y: number, w: number, h: number) => {
      const node = el("i", "tick");
      node.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
      stage.append(node);
      return node;
    };
    const top = tick(
      Math.round(rect.x + rect.w * fx),
      rect.y - long - 3,
      1,
      long,
    );
    const left = tick(
      rect.x - long - 3,
      Math.round(rect.y + rect.h * fy),
      long,
      1,
    );
    const arrive = { duration: 260, delay: 420 };
    move(
      top,
      [
        { transform: "translateY(-12px)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      arrive,
    );
    move(
      left,
      [
        { transform: "translateX(-12px)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      arrive,
    );
  }

  /** Set a line of text, keeping hyphenated names in one piece. */
  function say(node: HTMLElement, text: string): void {
    if (node.textContent === text) return;
    const words = el("span");
    for (const word of text.split(/(\s+)/))
      words.append(word.includes("-") ? el("span", "keep", word) : word);
    node.replaceChildren(words);
    move(
      node,
      [
        { opacity: 0, transform: "translateY(5px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 220 },
    );
  }

  const right = () => marks.filter((mark) => mark?.ok).length;

  function meter(): void {
    count.textContent =
      state === "end"
        ? `${right()} of ${deck.length}`
        : `${at + 1} of ${deck.length}`;
    meterMarks.replaceChildren(
      ...deck.map((_, i) => {
        const mark = marks[i];
        const now = i === at && state !== "end" ? " now" : "";
        return el("i", `mark${mark ? (mark.ok ? " yes" : " no") : now}`);
      }),
    );
  }

  /* ---------- The question ---------- */

  function listAnswers(play: Play): void {
    answers.hidden = false;
    delete answers.dataset.done;
    delete answers.dataset.swap;
    answers.replaceChildren(
      ...play.answers.map((name, i) => {
        const button = el("button", "answer");
        button.type = "button";
        const key = el("span", "key", String(i + 1));
        key.setAttribute("aria-hidden", "true");
        button.append(key, el("span", "word", name));
        button.addEventListener("click", () => pick(name, button));
        return button;
      }),
    );
  }

  function showQuestion(play: Play, first: boolean): void {
    set("ask");
    review = bigIsBad = false;
    good = behind = null;
    end.hidden = after.hidden = true;
    meter();
    say(title, "What was that?");
    say(line, first ? OPENING : "");
    listAnswers(play);
  }

  /** The bad photo goes up, and the next two rounds start loading. */
  function hang(play: Play): HTMLElement {
    const rect = askRect(play.pics.bad, stageSize(), captionRoom());
    if (bad) put(bad, rect);
    const mine = screen;
    // Nothing else loads until the photo in front of you is in. The next four
    // used to share its line, and on a slow phone it took 5.5 s, not 2.8
    // (2026-12-25).
    const upFirst = picture(play.pics.bad).ready.then(() => load(play));
    // Once the bad one has landed on the table, so it hides what's under it.
    setTimeout(() => {
      void upFirst.then((pair) => {
        if (pair?.[1] && mine === screen && state === "ask") tuck(play);
      });
    }, 460);
    const from = at;
    void upFirst.then(() => {
      load(deck[from + 1]);
      load(deck[from + 2]);
    });
    return placeLine(rect, play);
  }

  /** Put the good photo up behind the bad one, where the turn starts from, so
   *  the browser has drawn it before it has to move. */
  function tuck(play: Play): void {
    behind?.node.remove();
    behind = null;
    const { good: photo, bad: question } = play.pics;
    if (!photo || !bad) return;
    const { big } = pairRects(
      question,
      photo,
      stageSize(),
      captionRoom(),
      phone(),
    );
    behind = print(photo, "");
    const { node } = behind;
    node.setAttribute("aria-hidden", "true");
    node.dataset.rehearsal = "";
    node.style.zIndex = "1";
    put(behind, big);
    node.style.transform = from(big, under(bad.rect, big));
    stage.append(node);
  }

  /** The question's line: one line, even under a photo narrower than it. */
  function placeLine(rect: Rect, play: Play): HTMLElement {
    const node = caption(rect, "", play.bad.when);
    node.style.width = "max-content";
    return node;
  }

  const BAD_ALT = "A bad photo of an animal. That's the question.";

  async function ask(i: number): Promise<void> {
    const mine = ++screen;
    at = i;
    set("wait");
    const play = deck[i];
    const old = [...stage.children];
    settle();
    let wait: HTMLElement | null = null;
    const slow = setTimeout(() => {
      old.forEach((node) => node.remove());
      wait = el("div", "wait", "Finding a bad one...");
      stage.append(wait);
    }, 160);
    const ok = await picture(play.pics.bad).ready;
    clearTimeout(slow);
    if (mine !== screen) return;
    (wait as HTMLElement | null)?.remove();
    showQuestion(play, i === 0);
    title.focus({ preventScroll: true });
    status.textContent = `Photo ${i + 1} of ${deck.length}. ${play.bad.when}.`;
    // The old prints get swept off as the new one is dealt.
    for (const node of old) {
      if (prefersReducedMotion() || !(node instanceof HTMLElement)) {
        node.remove();
        continue;
      }
      node.style.pointerEvents = "none";
      node.animate(
        [
          { opacity: 1, transform: "none" },
          { opacity: 0, transform: "translate(-36px, -6px) rotate(-1deg)" },
        ],
        { duration: 170, easing: "ease-in", fill: "forwards" },
      ).onfinish = () => node.remove();
    }
    if (!ok) {
      const box = el("div", "wait");
      const skip = el("button", "btn", "That photo didn't load. Skip it");
      skip.type = "button";
      marks[i] = { ok: false, said: null };
      answers.hidden = true;
      skip.addEventListener("click", () => step());
      box.append(skip);
      stage.append(box);
      return;
    }
    bad = print(play.pics.bad, BAD_ALT);
    bad.node.style.zIndex = "2";
    stage.append(bad.node);
    const cap = hang(play);
    move(
      bad.node,
      [
        { transform: "translate(46px, 26px) rotate(1.6deg)", opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 340, delay: i ? 60 : 0 },
    );
    move(cap, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 260 });
  }

  /* ---------- The answer ---------- */

  async function pick(name: string, button: HTMLElement): Promise<void> {
    if (state !== "ask" || !bad) return;
    const mine = screen;
    const play = deck[at];
    const ok = name === play.name;
    set("told");
    marks[at] = { ok, said: name };
    answers.dataset.done = "";
    [...answers.children].forEach((node, i) => {
      const isRight = play.answers[i] === play.name;
      node.classList.toggle("right", isRight);
      node.classList.toggle("picked", node === button);
      node.classList.toggle("dim", !isRight && node !== button);
      node.setAttribute("aria-disabled", "true");
    });
    meter();
    const mark = meterMarks.children[at];
    if (mark)
      move(
        mark,
        [
          { transform: "scale(.4)" },
          { transform: "scale(1.5)", offset: 0.55 },
          { transform: "none" },
        ],
        { duration: 300 },
      );
    const answer = `${capital(aName(play.name))}.`;
    const verdict = `${ok ? "Yes." : "No."} ${play.clue}`;
    say(title, answer);
    say(line, verdict);
    status.textContent = `${verdict} ${answer}${play.good ? "" : " I never got a better one."}`;
    const img = bad.node.querySelector("img");
    if (img) img.alt = `The bad photo of ${aName(play.name)}.`;
    next.textContent = at + 1 < deck.length ? "Next one" : "See the wall";
    // On a phone the answers stay lit for a beat before Next takes their place.
    const swap = () => {
      if (mine !== screen || state !== "told") return;
      answers.dataset.swap = "";
      after.hidden = false;
      next.focus({ preventScroll: true });
      move(
        after,
        [
          { opacity: 0, transform: "translateY(6px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 200 },
      );
    };
    if (phone()) setTimeout(swap, 420);
    else swap();
    const came = play.pics.good ? await picture(play.pics.good).ready : true;
    if (mine === screen) reveal(play, true, came);
  }

  /** With no good photo there's a beat to read the empty frame, and then the
   *  bad one comes back, since it's all there is to look at. */
  function comeBack(play: Play): void {
    const mine = screen;
    setTimeout(() => {
      if (mine !== screen || state !== "told" || bigIsBad) return;
      bigIsBad = true;
      reveal(play, false);
    }, 1500);
  }

  /** The bad print is moved aside, and whatever was under it comes up. */
  function reveal(play: Play, first: boolean, came = true): void {
    if (!bad) return;
    settle();
    clearExtras();
    const photo = play.pics.good;
    if (!photo && first) {
      if (prefersReducedMotion()) bigIsBad = true;
      else comeBack(play);
    }
    const FRAME: Size = { w: 1500, h: 1000 };
    const second = photo ?? FRAME;
    const layout = pairRects(
      bigIsBad ? second : play.pics.bad,
      bigIsBad ? play.pics.bad : second,
      stageSize(),
      captionRoom(),
      phone(),
    );
    const badRect = bigIsBad ? layout.big : layout.small;
    const goodRect = bigIsBad ? layout.small : layout.big;
    const badWas = bad.rect;
    let goodWas = good?.rect;
    if (!good) {
      if (photo && came) {
        good = behind ?? print(photo, "");
        const { node } = good;
        node.removeAttribute("aria-hidden");
        delete node.dataset.rehearsal;
        node.style.transform = "";
        const img = node.querySelector("img");
        if (img) img.alt = `The good photo of ${aName(play.name)}.`;
      } else {
        const node = el("div", "print none");
        node.append(
          el(
            "p",
            "",
            photo ? "The good one didn't load." : "I never got a better one.",
          ),
        );
        good = { node, rect: goodRect };
      }
      behind = null;
      good.node.style.zIndex = "1";
      if (!good.node.isConnected) stage.append(good.node);
      goodWas = under(badWas, goodRect);
    }
    put(bad, badRect);
    put(good, goodRect);
    if (photo) {
      swappable(bad, !bigIsBad, "See the bad one big");
      swappable(good, bigIsBad, "See the good one big");
    } else {
      good.node.classList.toggle("little", bigIsBad);
    }
    const badFrames = [
      { transform: from(badRect, badWas) },
      { transform: "none" },
    ];
    const goodFrames = [
      { transform: from(goodRect, goodWas ?? goodRect) },
      { transform: "none" },
    ];
    if (first) {
      move(bad.node, badFrames, {
        duration: 520,
        easing: "cubic-bezier(.3,.7,.2,1)",
      });
      move(
        bad.node,
        [
          { rotate: "0deg" },
          { rotate: "-3deg", offset: 0.4 },
          { rotate: "0.5deg", offset: 0.85 },
          { rotate: "0deg" },
        ],
        { duration: 560, easing: "linear" },
      );
      move(good.node, goodFrames, {
        duration: 500,
        delay: 90,
        easing: "cubic-bezier(.25,1.12,.4,1)",
      });
    } else {
      move(bad.node, badFrames, { duration: 360 });
      move(good.node, goodFrames, { duration: 360 });
    }
    const lines = [
      caption(
        badRect,
        photo || !bigIsBad ? "The bad one." : "The only one.",
        play.bad.when,
        !bigIsBad && !layout.beside,
      ),
    ];
    if (play.good)
      lines.push(
        caption(
          goodRect,
          "The good one.",
          play.good.when,
          bigIsBad && !layout.beside,
        ),
      );
    else if (play.onSite && bigIsBad)
      lines.push(
        caption(
          goodRect,
          "",
          "This one's in the archive anyway.",
          !layout.beside,
        ),
      );
    lines.forEach((node, i) =>
      move(node, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 220,
        delay: 340 + i * 80,
      }),
    );
    ticks(badRect, play.at);
  }

  /** The small print of a pair is a button that brings it up big. */
  function swappable(p: Print, on: boolean, label: string): void {
    p.node.classList.toggle("swap", on);
    p.node.onclick = on ? flip : null;
    if (on) {
      p.node.setAttribute("role", "button");
      p.node.setAttribute("aria-label", label);
      p.node.tabIndex = 0;
    } else {
      p.node.removeAttribute("role");
      p.node.removeAttribute("aria-label");
      p.node.removeAttribute("tabindex");
    }
  }
  function flip(): void {
    if (state !== "told") return;
    const held = document.activeElement;
    bigIsBad = !bigIsBad;
    reveal(deck[at], false);
    // Keep a keyboard on whichever print is the small one now.
    if (held === bad?.node || held === good?.node)
      (bigIsBad ? good : bad)?.node.focus({ preventScroll: true });
  }

  function step(): void {
    if (at + 1 < deck.length) void ask(at + 1);
    else finish(false);
  }
  function forward(): void {
    if (state !== "told") return;
    if (review) finish(true);
    else step();
  }

  /* ---------- The wall ---------- */

  const smallOf = ({ pics }: Play): Picture => ({
    ...pics.bad,
    src: pics.bad.small,
  });

  function wall(first: boolean): void {
    const small = phone();
    const under = small ? 20 : 26;
    const width = stage.clientWidth;
    const { boxes, height } = wallRows(
      deck.map(({ pics }) => pics.bad.w / pics.bad.h),
      width,
      small ? 420 : stage.clientHeight,
      small ? 6 : 12,
      under,
      small,
    );
    stage.style.height = small ? `${height}px` : "";
    const top = small ? 0 : Math.max(0, (stage.clientHeight - height) / 2);
    stage.replaceChildren(
      ...deck.map((play, i) => {
        const { ok } = marks[i];
        const box = boxes[i];
        const button = el("button", "wall-item");
        button.type = "button";
        button.setAttribute(
          "aria-label",
          `${play.name}, ${ok ? "you got it" : "you missed it"}. Look at it again.`,
        );
        button.style.cssText = `left:${box.x}px;top:${box.y + top}px;width:${box.w}px`;
        const { bad: photo } = play.pics;
        const { img } = picture(
          box.w * devicePixelRatio > 520 ? photo : smallOf(play),
        );
        img.alt = "";
        const label = el("span", "under");
        label.append(el("span", `mark ${ok ? "yes" : "no"}`));
        if (!small)
          label.append(
            el(
              "i",
              "",
              box.w < 140
                ? capital(play.name.split(" ").pop() ?? "")
                : play.name,
            ),
          );
        button.append(img, label);
        button.addEventListener("click", () => void lookAgain(i));
        if (first)
          move(
            button,
            [
              {
                transform: `translate(0, 26px) rotate(${i % 2 ? 1.4 : -1.4}deg)`,
                opacity: 0,
              },
              { opacity: 1, offset: 0.4 },
              { transform: "none", opacity: 1 },
            ],
            { duration: 340, delay: 60 + i * 45 },
          );
        return button;
      }),
    );
  }

  function finish(back: boolean): void {
    settle();
    const mine = ++screen;
    const seen = at;
    review = false;
    set("end");
    good = bad = null;
    const n = right();
    meter();
    answers.hidden = after.hidden = true;
    end.hidden = false;
    say(title, `You got ${n} of ${deck.length}.`);
    say(line, endLine(n, deck.length));
    status.textContent = `You got ${n} of ${deck.length}.`;
    copyLine.replaceChildren(
      `${shareLine(n, deck.length)} `,
      el("span", "url", SHARE_URL),
    );
    copyKey.textContent = "Copy that";
    upcoming = dealt(games);
    const smalls = deck.map((play) => picture(smallOf(play)).ready);
    void Promise.all(smalls).then(() => {
      if (mine !== screen) return;
      wall(!back);
      if (back) {
        const items = stage.querySelectorAll<HTMLElement>(".wall-item");
        items[seen]?.focus({ preventScroll: true });
      } else {
        title.focus({ preventScroll: true });
        scrollTo(0, 0);
      }
      load(upcoming[0]);
    });
  }

  /** A photo on the wall opens as the pair it was. */
  async function lookAgain(i: number): Promise<void> {
    const mine = ++screen;
    settle();
    at = i;
    const play = deck[i];
    const mark = marks[i];
    await load(play);
    if (mine !== screen) return;
    stage.style.height = "";
    set("told");
    review = true;
    bigIsBad = false;
    good = null;
    end.hidden = answers.hidden = true;
    after.hidden = false;
    next.textContent = "Back to the wall";
    count.textContent = `${i + 1} of ${deck.length}`;
    say(title, `${capital(aName(play.name))}.`);
    say(
      line,
      mark.ok
        ? "You got this one."
        : mark.said
          ? `You said ${speciesName(mark.said, { midSentence: true })}.`
          : "You skipped this one.",
    );
    status.textContent = `${title.textContent} ${line.textContent}`;
    bad = print(play.pics.bad, `The bad photo of ${aName(play.name)}.`);
    bad.node.style.zIndex = "2";
    stage.replaceChildren(bad.node);
    put(bad, askRect(play.pics.bad, stageSize(), captionRoom()));
    reveal(play, true);
    next.focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  /* ---------- Something to send ---------- */

  /** The wall as one picture, drawn here and saved. */
  async function wallPicture(): Promise<Blob | null> {
    const width = 1500;
    const pad = 60;
    const { boxes, height } = wallRows(
      deck.map(({ pics }) => pics.bad.w / pics.bad.h),
      width - pad * 2,
      1040,
      14,
      34,
    );
    // Asked for again with CORS (loadPlate): the photos come from Blob once
    // the site's deployed, and a canvas can't be saved with one drawn plain.
    const [photos] = await Promise.all([
      Promise.all(deck.map(({ pics }) => loadPlate(pics.bad.src))),
      canvasFontReady(),
    ]);
    const canvas = el("canvas");
    canvas.width = width;
    canvas.height = Math.round(height + 250);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue("--ink").trim();
    ctx.fillStyle = css.getPropertyValue("--paper").trim();
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.font = canvasFont(58, 300);
    ctx.fillText("What was that?", pad, 108);
    ctx.font = canvasFont(26);
    ctx.textAlign = "right";
    ctx.fillText(`I got ${right()} of ${deck.length}`, width - pad, 106);
    ctx.textAlign = "left";
    ctx.lineWidth = 1.5;
    photos.forEach((photo, i) => {
      const box = boxes[i];
      const x = box.x + pad;
      const y = box.y + 150;
      ctx.drawImage(photo, x, y, box.w, box.h);
      const mark = [x + 1, y + box.h + 10] as const;
      ctx.strokeRect(...mark, 14, 14);
      if (marks[i].ok) ctx.fillRect(...mark, 14, 14);
      else {
        ctx.beginPath();
        ctx.moveTo(mark[0], mark[1] + 14);
        ctx.lineTo(mark[0] + 14, mark[1]);
        ctx.stroke();
      }
    });
    ctx.fillStyle = css.getPropertyValue("--ink-2").trim();
    ctx.font = canvasFont(22);
    ctx.fillText(
      `Truman Brown's worst animal photos. ${SHARE_URL}`,
      pad,
      canvas.height - 48,
    );
    return new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.88));
  }

  /** Say how a press went on its own button, then put the word back. */
  const told = (button: HTMLButtonElement, text: string, back: string) => {
    button.textContent = text;
    setTimeout(() => {
      if (button.textContent === text) button.textContent = back;
    }, 1800);
  };

  async function save(): Promise<void> {
    if (saveKey.getAttribute("aria-busy")) return;
    saveKey.setAttribute("aria-busy", "true");
    saveKey.textContent = "Saving...";
    const blob = await wallPicture().catch(() => null);
    saveKey.removeAttribute("aria-busy");
    if (!blob) return told(saveKey, "Didn't save", "Save the wall");
    const link = el("a");
    link.href = URL.createObjectURL(blob);
    link.download = "what-was-that.jpg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    told(saveKey, "Saved", "Save the wall");
  }

  async function copy(): Promise<void> {
    const text = copyLine.textContent ?? "";
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = el("textarea");
      area.value = text;
      area.style.cssText = "position:fixed;opacity:0";
      document.body.append(area);
      area.select();
      ok = document.execCommand("copy");
      area.remove();
      copyKey.focus();
    }
    told(copyKey, ok ? "Copied" : "Didn't copy", "Copy that");
  }

  /* ---------- Start ---------- */

  function again(): void {
    deck = upcoming.length ? upcoming : dealt(games);
    upcoming = [];
    games++;
    marks = [];
    stage.style.height = "";
    stage.replaceChildren();
    scrollTo(0, 0);
    void ask(0);
  }

  /** The first photo is already on the page, so nothing moves until a press. */
  function begin(): void {
    deck = dealt(games++);
    const play = deck[0];
    showQuestion(play, true);
    const node = stage.querySelector<HTMLElement>(".print");
    const img = node?.querySelector("img");
    if (!node || !img) return void ask(0);
    void keep(play.pics.bad.src, img).ready.then((ok) => {
      if (!ok && screen === 0 && state === "ask") void ask(0);
    });
    bad = { node, rect: { x: 0, y: 0, w: 0, h: 0 } };
    node.style.zIndex = "2";
    node.classList.remove("first");
    hang(play);
  }

  next.addEventListener("click", forward);
  need("again").addEventListener("click", again);
  copyKey.addEventListener("click", () => void copy());
  saveKey.addEventListener("click", () => void save());

  document.addEventListener("keydown", (event) => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("input, textarea, select, [role='dialog'], dialog"))
      return;
    const { key } = event;
    if (state === "ask" && /^[1-4]$/.test(key)) {
      (answers.children[Number(key) - 1] as HTMLElement | undefined)?.click();
    } else if (state === "told") {
      const press = key === "Enter" || key === " ";
      if (key === "ArrowRight" || (key === "Escape" && review)) forward();
      else if (press && target?.matches(".swap")) {
        event.preventDefault();
        flip();
      } else if (press && !target?.closest("button, a")) {
        event.preventDefault();
        forward();
      }
    }
  });

  let frame = 0;
  let last = stageSize();
  addEventListener("resize", () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const now = stageSize();
      if (now.w === last.w && (now.h === last.h || state === "end")) return;
      last = now;
      settle();
      if (state === "end") return wall(false);
      if (!bad) return;
      clearExtras();
      if (state === "ask") {
        const rect = askRect(deck[at].pics.bad, now, captionRoom());
        put(bad, rect);
        if (behind) tuck(deck[at]);
        placeLine(rect, deck[at]);
      } else if (state === "told" && good) {
        reveal(deck[at], false);
        settle();
      }
    });
  });

  begin();
}

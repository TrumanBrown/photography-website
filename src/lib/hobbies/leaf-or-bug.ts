/**
 * Leaf or bug?, a photo game: a small piece of one of my photos fills the
 * screen, you say leaf or bug, and it pulls back to the whole photo. Ten a
 * game, and the end is a wall of the ten pieces.
 *
 * The rounds, the deal and the zoom's sums are in ./leaf-or-bug-game.ts. The
 * pictures' addresses come from the page (data-pics, LeafOrBug.astro), never
 * an import here, so the deploy can move them to Blob.
 *
 * It's drawn on one canvas, so pulling back is two pictures a frame. The whole
 * photo is drawn under the piece while you're deciding, so it's on the
 * graphics chip before it has to move.
 */
import { drawPiece } from "../draw-piece";
import { siteConfig } from "../../../site.config";
import { prefersReducedMotion } from "../motion";
import {
  type Answer,
  type Box,
  deal,
  endLine,
  fit,
  OPENING,
  PER_GAME,
  pullBack,
  ROUNDS,
  scoreLine,
  verdict,
} from "./leaf-or-bug-game";
import { sharesNatively } from "./puzzle-daily";

export interface Picture {
  src: string;
  w: number;
  h: number;
}
export interface RoundPictures {
  piece: Picture;
  whole: Picture;
}

const TITLE = "Leaf or bug?";
const SHARE_URL = `${siteConfig.domain}/hobbies/leaf-or-bug`;
const TIME = 1150;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export function initLeafOrBug(root: HTMLElement): void {
  const need = <T extends HTMLElement>(name: string): T => {
    const node = root.querySelector<T>(`[data-lob-${name}]`);
    if (!node) throw new Error(`Leaf or bug: missing ${name}`);
    return node;
  };
  const stage = need("stage");
  const canvas = need<HTMLCanvasElement>("canvas");
  const first = need("first");
  const title = need("title");
  const line = need("line");
  const count = need("count");
  const marks = need("marks");
  const pick = need("pick");
  const after = need("after");
  const next = need<HTMLButtonElement>("next");
  const end = need("end");
  const cap = need("cap");
  const wall = need("wall");
  const copyLine = need("copyline");
  const copyKey = need<HTMLButtonElement>("copy");
  const status = need("status");
  const pictures = JSON.parse(root.dataset.pics ?? "[]") as RoundPictures[];
  const ctx = canvas.getContext("2d")!;

  /* ------------------------------------------------------- the pictures */

  // As bitmaps: a canvas decodes an image again the first time it draws it,
  // right as the zoom starts.
  const kept = new Map<string, Promise<ImageBitmap | null>>();
  const picture = (p: Picture): Promise<ImageBitmap | null> => {
    let got = kept.get(p.src);
    if (!got) {
      const img = new Image();
      img.src = p.src;
      got = img
        .decode()
        .then(() => createImageBitmap(img))
        .catch(() => {
          kept.delete(p.src);
          return null;
        });
      kept.set(p.src, got);
    }
    return got;
  };

  /* ------------------------------------------------------------ the game */

  let game = 0;
  let order = deal(0);
  let at = 0;
  let given: { answer: Answer; right: boolean }[] = [];
  let state: "wait" | "ask" | "told" | "end" | "look" = "wait";
  let piece: ImageBitmap | null = null;
  let whole: ImageBitmap | null = null;
  let shown = 0;
  /** How far it has pulled back, 0 to 1. */
  let back = 0;
  let raf = 0;

  const room = (): Box => ({
    x: 0,
    y: 0,
    w: stage.clientWidth,
    h: Math.max(1, stage.clientHeight - cap.offsetHeight),
  });
  function draw(): void {
    const box = room();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const { rect } = ROUNDS[shown];
    const size = pictures[shown].whole;
    const bit = {
      x: rect[0] * size.w,
      y: rect[1] * size.h,
      w: rect[2] * size.w,
      h: rect[3] * size.h,
    };
    const { frame, view } = pullBack(back, bit, size, box);
    const k = frame.w / view.w;
    const place = [
      frame.x + (bit.x - view.x) * k,
      frame.y + (bit.y - view.y) * k,
      bit.w * k,
      bit.h * k,
    ] as const;
    if (whole)
      drawPiece(
        ctx,
        whole,
        view.x,
        view.y,
        view.w,
        view.h,
        frame.x,
        frame.y,
        frame.w,
        frame.h,
      );
    if (piece && back < 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(frame.x, frame.y, frame.w, frame.h);
      ctx.clip();
      ctx.globalAlpha = whole ? Math.min(1, (1 - back) * 3) : 1;
      ctx.drawImage(piece, ...place);
      ctx.restore();
    }
    // Where you were looking.
    const seen = Math.max(0, (back - 0.75) * 4);
    if (seen) {
      ctx.globalAlpha = seen;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#1a1915";
      ctx.strokeRect(...place);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#fffdf6";
      ctx.strokeRect(...place);
      ctx.globalAlpha = 1;
    }
  }
  /** The caption goes right under the photo, wherever that ends. */
  function placeCaption(): void {
    const box = room();
    const photo = fit(pictures[shown].whole, box);
    cap.style.translate = `0 ${Math.round(photo.y + photo.h - box.h)}px`;
  }
  function size(): void {
    const ratio = Math.min(2, devicePixelRatio || 1);
    const [w, h] = [stage.clientWidth, stage.clientHeight];
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.imageSmoothingQuality = "high";
    if (state === "wait" || state === "end") return;
    placeCaption();
    draw();
  }
  function pull(): void {
    cancelAnimationFrame(raf);
    if (prefersReducedMotion()) {
      back = 1;
      draw();
      return;
    }
    let from = 0;
    const step = (now: number) => {
      from ||= now;
      const t = Math.min(1, (now - from) / TIME);
      back = ease(t);
      draw();
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  function mark(): void {
    count.textContent = `${Math.min(PER_GAME, given.length + (state === "ask" || state === "wait" ? 1 : 0))} of ${PER_GAME}`;
    marks.replaceChildren(
      ...order.map((_, i) => {
        const m = document.createElement("i");
        m.className = `mark${i < given.length ? (given[i].right ? " yes" : " no") : i === given.length && (state === "ask" || state === "wait") ? " now" : ""}`;
        return m;
      }),
    );
  }
  const only = (which: HTMLElement | null) => {
    for (const part of [pick, after, end]) part.hidden = part !== which;
  };

  async function ask(focus: boolean): Promise<void> {
    const index = order[at];
    const pics = pictures[index];
    cancelAnimationFrame(raf);
    state = "wait";
    const mine = await picture(pics.piece);
    if (order[at] !== index || state !== "wait") return;
    if (!mine) {
      line.textContent = "That photo didn't load. Try the next one.";
      only(after);
      return;
    }
    shown = index;
    [piece, whole, back] = [mine, null, 0];
    state = "ask";
    wall.hidden = true;
    canvas.hidden = false;
    canvas.setAttribute("aria-label", "A close-up. Is it a leaf or a bug?");
    first.hidden = true;
    title.textContent = TITLE;
    line.textContent = OPENING;
    cap.textContent = "";
    only(pick);
    mark();
    size();
    if (focus) title.focus({ preventScroll: true });
    // Each is several megabytes once it's decoded, so what's played goes.
    const still = [index, order[at + 1]].flatMap((i) =>
      i === undefined ? [] : [pictures[i].piece.src, pictures[i].whole.src],
    );
    for (const [src, got] of kept)
      if (!still.includes(src)) {
        kept.delete(src);
        void got.then((b) => b?.close());
      }
    // The whole photo, ready under the piece, then the next round's two.
    void picture(pics.whole).then((img) => {
      if (shown !== index) return;
      whole = img;
      if (state === "ask") draw();
      else if (img && back < 1) pull();
      const soon = pictures[order[at + 1]];
      if (soon) void picture(soon.piece).then(() => picture(soon.whole));
    });
  }

  function caption(): void {
    const r = ROUNDS[shown];
    const link = document.createElement("a");
    link.className = "draw";
    link.href = `/sessions/${r.from.split("/")[0]}/`;
    link.textContent = r.when;
    cap.replaceChildren(r.name, " · ", link);
    canvas.setAttribute("aria-label", `The whole photo: ${r.name}`);
  }
  function answer(said: Answer): void {
    if (state !== "ask") return;
    const r = ROUNDS[shown];
    const right = said === r.answer;
    given.push({ answer: r.answer, right });
    state = "told";
    title.textContent = verdict(r.answer, right);
    line.textContent = r.says;
    status.textContent = `${verdict(r.answer, right)}. ${r.says}`;
    next.textContent =
      given.length === PER_GAME ? "See how you did" : "Next one";
    only(after);
    mark();
    caption();
    if (whole) pull();
    next.focus({ preventScroll: true });
  }

  function finish(): void {
    state = "end";
    cancelAnimationFrame(raf);
    const right = given.filter((g) => g.right).length;
    title.textContent = `${right} out of ${PER_GAME}`;
    line.textContent = endLine(right);
    copyLine.textContent = scoreLine(given);
    canvas.hidden = true;
    cap.textContent = "";
    wall.replaceChildren(
      ...order.map((index, i) => {
        const b = document.createElement("button");
        const img = document.createElement("img");
        const under = document.createElement("span");
        const m = document.createElement("i");
        const r = ROUNDS[index];
        b.type = "button";
        img.src = pictures[index].piece.src;
        img.alt = "";
        m.className = `mark ${given[i].right ? "yes" : "no"}`;
        under.append(m, r.answer === "bug" ? "Bug" : "Leaf");
        b.append(img, under);
        b.setAttribute(
          "aria-label",
          `${r.answer === "bug" ? "Bug" : "Leaf"}, you got it ${given[i].right ? "right" : "wrong"}. See the whole photo`,
        );
        b.addEventListener("click", () => void look(index));
        return b;
      }),
    );
    wall.hidden = false;
    only(end);
    mark();
    title.focus({ preventScroll: true });
  }
  /** One of the ten again, from the wall. */
  async function look(index: number): Promise<void> {
    const [a, b] = await Promise.all([
      picture(pictures[index].piece),
      picture(pictures[index].whole),
    ]);
    if (state !== "end") return;
    shown = index;
    [piece, whole, back] = [a, b, 0];
    state = "look";
    wall.hidden = true;
    canvas.hidden = false;
    title.textContent = ROUNDS[index].answer === "bug" ? "Bug" : "Leaf";
    line.textContent = ROUNDS[index].says;
    next.textContent = "Back to the ten";
    only(after);
    caption();
    size();
    pull();
    next.focus({ preventScroll: true });
  }

  next.addEventListener("click", () => {
    if (state === "look" || given.length === PER_GAME) return finish();
    // A photo that never loaded isn't held against you.
    if (state === "wait")
      given.push({ answer: ROUNDS[order[at]].answer, right: true });
    at++;
    if (given.length === PER_GAME) finish();
    else void ask(true);
  });
  pick.addEventListener("click", (e) => {
    const key = (e.target as Element).closest<HTMLElement>("[data-lob-say]");
    if (key) answer(key.dataset.lobSay as Answer);
  });
  need("again").addEventListener("click", () => {
    order = deal(++game);
    at = 0;
    given = [];
    void ask(true);
  });
  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const k = e.key.toLowerCase();
    if (state === "ask" && (k === "l" || k === "arrowleft")) answer("leaf");
    else if (state === "ask" && (k === "b" || k === "arrowright"))
      answer("bug");
    else if (state === "told" && k === "arrowright") next.click();
    else if (state === "look" && k === "escape") next.click();
    else return;
    e.preventDefault();
  });

  const label = () => (sharesNatively() ? "Share that" : "Copy that");
  copyKey.textContent = label();
  copyKey.addEventListener("click", async () => {
    const text = `${TITLE} ${scoreLine(given)}\n${SHARE_URL}`;
    if (sharesNatively())
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === "AbortError") return;
      }
    try {
      await navigator.clipboard.writeText(text);
      copyKey.textContent = "Copied";
    } catch {
      copyKey.textContent = "Couldn't copy";
    }
    setTimeout(() => (copyKey.textContent = label()), 1600);
  });

  new ResizeObserver(size).observe(stage);
  void ask(false);
}

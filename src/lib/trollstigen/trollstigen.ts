/**
 * Driving up Trollstigen: the page. Gas, brake and steering are yours, and so
 * is the edge. Trucks come down out of the fog, and after each one you get
 * past, one of my photos from that day comes up. At the top the fog lifts, and
 * the road you drove is below you in the photo I took there.
 *
 * The driving is in ./drive and ./car, the drawing in ./scene, and racing a
 * drive somebody already did in ./race. Mounted by
 * src/components/Trollstigen.astro through [data-tr-*].
 */
import { commas } from "../plain-format";
import {
  crashSound,
  glassSound,
  doneSound,
  engineSound,
  hornSound,
  rustleSound,
  scrapeSound,
  soundKey,
  unlockSound,
} from "../hobbies/puzzle-sound";
import { covered, whenUncovered } from "../covered";
import { readStore, sharesNatively, writeStore } from "../hobbies/puzzle-daily";
import { metresToFeet } from "../units";
import type { Input } from "./car";
import {
  pilot,
  putBack,
  shareText,
  startDrive,
  tick,
  truckPose,
  type Drive,
} from "./drive";
import { makePace, restingRefresh } from "./pace";
import {
  MINE,
  apart,
  carAt,
  codeIn,
  linkFor,
  newRun,
  pack,
  record,
  unpack,
  whenAt,
  type Run,
} from "./race";
import { FINISH, START, clock, headingAt, heightAt } from "./road";
import road from "./road.json";
import type { Look, World } from "./scene";
import type { V3 } from "./terrain";
import { dig } from "./dig";

const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const feet = (m: number) => `${commas(Math.round(metresToFeet(m)))} ft`;

/** How far you can see at each part of the climb, metres: clear in the valley, thick on the wall. */
function seeAt(s: number, t: number): number {
  const keys: [number, number][] = [
    [START, 1100],
    [START + 420, 800],
    [1720, 420],
    [2120, 250],
    [2420, 330],
    [2800, 190],
    [3300, 150],
    [3700, 230],
    [4200, 140],
    [FINISH, 210],
  ];
  let i = 0;
  while (i < keys.length - 2 && s > keys[i + 1][0]) i++;
  const [a, b] = [keys[i], keys[i + 1]];
  const k = Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0])));
  return (
    lerp(a[1], b[1], ease(k)) *
    (1 + 0.12 * Math.sin(t * 0.21) + 0.07 * Math.sin(t * 0.53))
  );
}

/** This browser's best drive, as a link's code. */
const BEST = "trollstigen-best-v1";
interface Rival {
  run: Run;
  who: "friend" | "me" | "you";
}
/** Who you're up against: whoever sent the link, then me until you've beaten me, then your own best. */
function rivalFor(hash: string): Rival | null {
  const from = (code: unknown, who: Rival["who"]): Rival | null => {
    const run = typeof code === "string" ? unpack(code) : null;
    return run && { run, who };
  };
  const best = from(
    (readStore(BEST) as { code?: unknown } | null)?.code,
    "you",
  );
  const mine = from(MINE, "me");
  return (
    from(codeIn(hash), "friend") ??
    (mine && !(best && best.run.time < mine.run.time) ? mine : best)
  );
}
const DARE = {
  friend: (t: string) =>
    `Someone got up here in ${t} and sent you their drive. They're the blue car you can see through.`,
  me: (t: string) => `I got up in ${t}. I'm the blue car you can see through.`,
  you: (t: string) =>
    `Your best is ${t}. It's the blue car you can see through.`,
};
/** How it went, `by` seconds quicker than them or slower. */
function verdict(who: Rival["who"], by: number): string {
  if (!by) return "Dead even.";
  const gap = apart(by);
  if (who === "you")
    return by > 0 ? `Your best yet, by ${gap}.` : `${gap} off your best.`;
  const [them, they] = who === "me" ? ["me", "I was"] : ["them", "They were"];
  return by > 0 ? `You beat ${them} by ${gap}.` : `${they} ${gap} quicker.`;
}

export function initTrollstigen(root: HTMLElement): void {
  const need = <T extends HTMLElement>(n: string): T => {
    const el = root.querySelector<T>(`[data-tr-${n}]`);
    if (!el) throw new Error(`trollstigen: no ${n}`);
    return el;
  };
  const canvas = need<HTMLCanvasElement>("canvas");
  const pad = need("pad");
  const intro = need("intro");
  const go = need<HTMLButtonElement>("go");
  const hud = need("hud");
  const place = need("place");
  const high = need("high");
  const timer = need("time");
  const gap = need("gap");
  const say = need("say");
  const live = need("live");
  const back = need<HTMLButtonElement>("back");
  const print = need("print");
  const printOpen = need<HTMLButtonElement>("print-open");
  const printCaption = need("print-caption");
  const photos = [...need("photos").querySelectorAll<HTMLAnchorElement>("a")];
  const end = need("end");
  const knob = need("knob");
  const lastPhoto = need<HTMLButtonElement>("last");
  const lastImg = need<HTMLImageElement>("last-img");
  const flip = need<HTMLButtonElement>("flip");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const isDark = () => document.documentElement.classList.contains("dark");
  root
    .querySelectorAll("[data-tr-sound]")
    .forEach((el) => el.append(soundKey("tr-snd")));

  let world: World | null = null;
  let g: Drive;
  let mode: "ready" | "driving" | "arriving" | "top" = "ready";
  let raf = 0;
  let last = 0;
  let clockT = 0;
  let sayUntil = 0;

  /* ----------------------------------------------------- the other car */

  let rival: Rival | null = null;
  let drove: Run = newRun();
  let ahead: { p: V3; f: V3 } | null = null;
  let seen = 0;
  let gapAt = 0;
  function meet(): void {
    rival = rivalFor(location.hash);
    const dare = need("dare");
    dare.hidden = !rival;
    if (rival) dare.textContent = DARE[rival.who](clock(rival.run.time));
  }
  function other(dt: number): Look["rival"] {
    if (!rival || mode !== "driving") return null;
    const at = carAt(rival.run, g.time);
    // It thins out as you drive through it, and goes when it's over the edge.
    const far = at ? Math.hypot(at.p[0] - g.car.p[0], at.p[1] - g.car.p[1]) : 0;
    const show = Math.max(0, Math.min(1, (far - 2.4) / 4));
    seen += (show - seen) * Math.min(1, dt * 5);
    ahead = at ?? ahead;
    return ahead && { ...ahead, seen };
  }
  function sayGap(): void {
    if (!rival || clockT < gapAt || g.s < START + 40) return;
    gapAt = clockT + 0.5;
    const s = Math.round(g.time - whenAt(rival.run, g.s));
    put(
      gap,
      s
        ? `${Math.abs(s) < 60 ? `${Math.abs(s)} s` : apart(s)} ${s > 0 ? "behind" : "ahead"}`
        : "Level",
    );
    gap.hidden = false;
  }

  /* ------------------------------------------------------- the controls */

  const keys = new Set<string>();
  const thumbs = {
    wheel: null as number | null,
    from: 0,
    steer: 0,
    gas: false,
    brake: false,
  };
  let driver: ((d: Drive) => Input) | null = null;
  /** Looking round: how far the view is turned from straight behind the car. */
  const look = {
    yaw: 0,
    up: 0,
    id: null as number | null,
    x: 0,
    y: 0,
    until: 0,
  };
  const has = (...k: string[]) => k.some((x) => keys.has(x));
  function input(): Input {
    if (driver) return driver(g);
    let steer =
      (has("ArrowRight", "d") ? 1 : 0) -
      (has("ArrowLeft", "a") ? 1 : 0) +
      thumbs.steer;
    let gas = has("ArrowUp", "w") || thumbs.gas ? 1 : 0;
    let brake = has("ArrowDown", "s") || thumbs.brake ? 1 : 0;
    let hand = has(" ");
    const stick = navigator.getGamepads?.().find((p) => p?.connected);
    if (stick) {
      const x = stick.axes[0] ?? 0;
      if (Math.abs(x) > 0.12)
        steer += Math.sign(x) * ((Math.abs(x) - 0.12) / 0.88) ** 1.4;
      gas = Math.max(gas, stick.buttons[7]?.value ?? 0);
      brake = Math.max(brake, stick.buttons[6]?.value ?? 0);
      hand ||= Boolean(stick.buttons[0]?.pressed);
      if (stick.buttons[3]?.pressed) returnCar();
    }
    return { steer: Math.max(-1, Math.min(1, steer)), gas, brake, hand };
  }
  const DRIVE = [
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    " ",
    "w",
    "a",
    "s",
    "d",
    "r",
  ];
  const letter = (e: KeyboardEvent) =>
    e.key.length === 1 ? e.key.toLowerCase() : e.key;
  window.addEventListener("keydown", (e) => {
    if (mode === "arriving" && (e.key === " " || e.key === "Enter")) hurry = 4;
    if (
      mode !== "driving" ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      document.querySelector(".pswp--open")
    )
      return;
    const k = letter(e);
    if (!DRIVE.includes(k)) return;
    if (k === " " && (e.target as HTMLElement).closest?.("button, a")) return;
    e.preventDefault();
    unlockSound();
    if (k === "r") returnCar();
    else keys.add(k);
  });
  window.addEventListener("keyup", (e) => keys.delete(letter(e)));
  const letGo = () => {
    keys.clear();
    Object.assign(thumbs, { wheel: null, steer: 0, gas: false, brake: false });
    knob.hidden = true;
    root
      .querySelectorAll(".is-down")
      .forEach((b) => b.classList.remove("is-down"));
  };
  window.addEventListener("blur", letGo);

  const range = () => Math.min(80, Math.max(48, root.clientWidth * 0.14));
  pad.addEventListener("pointerdown", (e) => {
    if (mode === "arriving") hurry = 4;
    if (mode !== "driving") return;
    e.preventDefault();
    unlockSound();
    if (pad.setPointerCapture) pad.setPointerCapture(e.pointerId);
    if (e.pointerType === "mouse") {
      Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY });
      return;
    }
    if (thumbs.wheel !== null) return;
    thumbs.wheel = e.pointerId;
    thumbs.from = e.clientX;
    knob.hidden = false;
    knob.style.translate = `${Math.round(e.clientX)}px ${Math.round(e.clientY)}px`;
    knob.style.setProperty("--x", "0px");
  });
  pad.addEventListener("pointermove", (e) => {
    if (e.pointerId === look.id) {
      look.yaw -= (e.clientX - look.x) * 0.006;
      look.up = Math.max(
        -0.35,
        Math.min(1.1, look.up + (e.clientY - look.y) * 0.004),
      );
      Object.assign(look, { x: e.clientX, y: e.clientY, until: clockT + 1.6 });
      return;
    }
    if (e.pointerId !== thumbs.wheel) return;
    const r = range();
    // Past the end of the wheel its middle follows, so turning back is quick.
    if (e.clientX - thumbs.from > r) thumbs.from = e.clientX - r;
    if (thumbs.from - e.clientX > r) thumbs.from = e.clientX + r;
    const u = (e.clientX - thumbs.from) / r;
    thumbs.steer = Math.abs(u) < 0.05 ? 0 : Math.sign(u) * Math.abs(u) ** 1.35;
    knob.style.setProperty("--x", `${Math.round(u * 38)}px`);
  });
  const lift = (e: PointerEvent) => {
    if (e.pointerId === look.id) look.id = null;
    if (e.pointerId !== thumbs.wheel) return;
    thumbs.wheel = null;
    thumbs.steer = 0;
    knob.hidden = true;
  };
  pad.addEventListener("pointerup", lift);
  pad.addEventListener("pointercancel", lift);
  root.addEventListener("contextmenu", (e) => e.preventDefault());
  for (const which of ["gas", "brake"] as const) {
    const b = need<HTMLButtonElement>(which);
    const set = (on: boolean) => {
      thumbs[which] = on;
      b.classList.toggle("is-down", on);
    };
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      unlockSound();
      b.setPointerCapture(e.pointerId);
      set(true);
    });
    for (const off of ["pointerup", "pointercancel", "lostpointercapture"])
      b.addEventListener(off, () => set(false));
  }

  /* ---------------------------------------------------------- the words */

  function tell(text: string, ms = 3400, aloud = true): void {
    say.textContent = text;
    say.hidden = !text;
    sayUntil = performance.now() + ms;
    if (aloud && text) live.textContent = text;
  }
  const texts = new Map<HTMLElement, string>();
  const put = (el: HTMLElement, t: string) => {
    if (texts.get(el) === t) return;
    texts.set(el, t);
    el.textContent = t;
  };

  /* --------------------------------------------------------- the photos */

  const ready = new Map<number, Promise<HTMLImageElement>>();
  let nextPhoto = 0;
  let shown = -1;
  let shownUntil = 0;
  function prepare(i: number): Promise<HTMLImageElement> | null {
    const a = photos[i];
    if (!a) return null;
    let got = ready.get(i);
    if (!got) {
      const img = new Image();
      img.alt = a.getAttribute("aria-label") ?? "";
      img.sizes = "(min-width: 760px) 340px, 46vw";
      img.srcset = a.dataset.srcset ?? "";
      img.src = a.dataset.thumb ?? a.href;
      got = img.decode().then(
        () => img,
        () => img,
      );
      ready.set(i, got);
    }
    return got;
  }
  async function putUp(i: number): Promise<void> {
    const img = await prepare(i);
    if (!img || shown === i || mode !== "driving") return;
    shown = i;
    shownUntil = clockT + 6.5;
    const a = photos[i];
    printOpen.replaceChildren(img);
    printOpen.setAttribute("aria-label", `${img.alt}. Open full size`);
    printOpen.style.aspectRatio = `${a.dataset.pswpWidth} / ${a.dataset.pswpHeight}`;
    print.classList.toggle(
      "is-tall",
      Number(a.dataset.pswpHeight) > Number(a.dataset.pswpWidth),
    );
    printCaption.textContent = a.dataset.pswpCaption ?? "";
    print.hidden = false;
    if (!calm.matches)
      print.animate(
        [
          { transform: "translateY(16px)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 300, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
      );
    void prepare(i + 1);
  }
  function takeDown(): void {
    if (shown < 0) return;
    shown = -1;
    if (calm.matches) {
      print.hidden = true;
      return;
    }
    const a = print.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 260,
      fill: "forwards",
    });
    a.onfinish = () => {
      if (shown < 0) print.hidden = true;
      a.cancel();
    };
  }
  printOpen.addEventListener("click", () => {
    letGo();
    photos[Math.max(0, shown)]?.click();
  });

  /* --------------------------------------------------------- the camera */

  let camYaw = 0;
  let cam: V3 | null = null;
  let aim: V3 | null = null;
  let shake = 0;
  let drop = 0;
  function chase(dt: number): Look {
    const c = g.car;
    const flat = Math.hypot(c.f[0], c.f[1]);
    const speed = Math.hypot(c.v[0], c.v[1]);
    // Behind where it's going when it slides or falls, behind where it points otherwise.
    const loose = g.air > 0.25 || c.u[2] < 0.5;
    const facing =
      loose && speed > 2
        ? Math.atan2(c.v[1], c.v[0])
        : flat > 0.3
          ? Math.atan2(c.f[1], c.f[0])
          : camYaw;
    let turn = facing - camYaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    camYaw +=
      turn *
      Math.min(1, dt * (loose ? 1.3 : calm.matches ? 8 : 3.2 + speed * 0.05));
    if (look.id === null && clockT > look.until) {
      look.yaw *= Math.max(0, 1 - dt * 3);
      look.up *= Math.max(0, 1 - dt * 3);
    }
    // Further back and higher once it has left the road, so you see where it's going.
    drop += ((g.fall ? 1 : 0) - drop) * Math.min(1, dt * 2.2);
    const tall = root.clientHeight > root.clientWidth;
    const far = (tall ? 8.2 : 6.6) + Math.min(2.4, speed * 0.07) + drop * 4;
    const up = (tall ? 3.1 : 2.25) + drop * 4.2 + look.up * 5;
    const a = camYaw + look.yaw;
    const slope = loose
      ? 0
      : Math.max(-0.3, Math.min(0.3, c.f[2])) * (1 - drop * 0.4);
    const want: V3 = [
      c.p[0] - Math.cos(a) * far,
      c.p[1] - Math.sin(a) * far,
      c.p[2] + up - slope * far * 0.72,
    ];
    if (world)
      want[2] = Math.max(
        want[2],
        world.ground.height(want[0], want[1]) + 1.1 + drop * 2.6,
      );
    const at: V3 = [
      c.p[0] + Math.cos(a) * 3.2,
      c.p[1] + Math.sin(a) * 3.2,
      c.p[2] + 0.85 + slope * 3.2,
    ];
    if (!cam || !aim) [cam, aim] = [[...want], [...at]];
    for (let i = 0; i < 3; i++) {
      cam[i] = lerp(cam[i], want[i], 1 - Math.exp(-dt * (i === 2 ? 7 : 13)));
      aim[i] = lerp(aim[i], at[i], 1 - Math.exp(-dt * 16));
    }
    if (world)
      cam[2] = Math.max(cam[2], world.ground.height(cam[0], cam[1]) + 0.7);
    const eye: V3 = [...cam];
    if (shake > 0.01 && !calm.matches) {
      eye[2] += Math.sin(clockT * 61) * 0.09 * shake;
      eye[0] += Math.sin(clockT * 47) * 0.05 * shake;
      shake *= Math.exp(-dt * 6);
    }
    return {
      eye,
      to: aim,
      see: seeAt(g.s, clockT),
      clear: 0,
      car: c,
      braking,
      trucks: g.trucks
        .filter((t) => t.state !== "waiting" && t.state !== "gone")
        .map((t) => ({
          ...truckPose(t),
          kind: t.kind,
          id: t.spot.at,
          rolled: -t.s / 0.5,
        })),
      rival: other(dt),
      time: clockT,
      dt,
    };
  }
  let braking = false;

  /* ------------------------------------------------------------ the end */

  const view = road.lookout;
  let arrived = 0;
  let hurry = 1;
  let leaving: Look | null = null;
  let panel = 0;
  let gotPhoto = false;
  /** Seconds: up to the lookout, a look at the road, and into the photo. */
  const FLY = 5.6;
  const HOLD = 1.3;
  const TURN = 1.6;
  /** Where the photo sits on screen: all of it, or above the result on a phone. */
  function frameAt() {
    const [W, H] = [root.clientWidth, root.clientHeight];
    const small = W < 760;
    const tall = small ? Math.max(200, H - panel + 26) : H;
    const w = Math.max(W, tall * view.ratio);
    const h = w / view.ratio;
    return {
      w,
      h,
      x: (W - w) * (small ? 0.47 : 0.5),
      y: small ? 0 : (tall - h) * 0.6,
    };
  }
  function overlook(k: number, from: Look, dt: number): Look {
    const [W, H] = [root.clientWidth, root.clientHeight];
    const e = ease(Math.min(1, k));
    const r = frameAt();
    const d0 = [0, 1, 2].map((i) => from.to[i] - from.eye[i]);
    const a0 = Math.atan2(d0[1], d0[0]);
    const turn = Math.atan2(Math.sin(view.yaw - a0), Math.cos(view.yaw - a0));
    const a = a0 + turn * e;
    const p = lerp(Math.asin(d0[2] / Math.hypot(...d0)), view.pitch, e);
    const at = [view.x, view.y, view.z].map((v, i) =>
      lerp(from.eye[i], v, e),
    ) as V3;
    at[2] += Math.sin(e * Math.PI) * 30;
    const mx = ((r.x + r.w / 2) / W) * 2 - 1;
    const my = 1 - ((r.y + r.h / 2) / H) * 2;
    return {
      ...from,
      eye: at,
      to: [
        at[0] + Math.cos(a) * Math.cos(p) * 50,
        at[1] + Math.sin(a) * Math.cos(p) * 50,
        at[2] + Math.sin(p) * 50,
      ],
      clear: ease(Math.max(0, Math.min(1, (k - 0.35) / 0.65))),
      time: clockT,
      dt,
      lens: {
        tan: lerp(
          Math.tan(((world?.fov ?? 55) * Math.PI) / 360),
          H / 2 / (view.f * r.w),
          e,
        ),
        x: mx * e,
        y: my * e,
        roll: view.roll * e,
      },
    };
  }
  function placeLast(): void {
    const r = frameAt();
    Object.assign(lastPhoto.style, {
      left: `${r.x}px`,
      top: `${r.y}px`,
      width: `${r.w}px`,
      height: `${r.h}px`,
    });
  }
  let fetching: Promise<void> | null = null;
  function fetchLast(): Promise<void> {
    fetching ??= (async () => {
      if (lastImg.dataset.srcset) lastImg.srcset = lastImg.dataset.srcset;
      lastImg.src = lastImg.dataset.src ?? "";
      await lastImg.decode();
      gotPhoto = true;
      // It may arrive after the result has, on a slow connection.
      if (mode === "top") showPhoto(true);
    })().catch(() => {
      fetching = null;
    });
    return fetching;
  }
  function showPhoto(on: boolean): void {
    flip.hidden = need("taken").hidden = !gotPhoto;
    flip.textContent = on ? "Hide the photo" : "Show the photo";
    if (!gotPhoto) return;
    lastPhoto.hidden = false;
    placeLast();
    requestAnimationFrame(() => lastPhoto.classList.toggle("is-in", on));
    if (!on) run();
  }

  /* ----------------------------------------------------------- the loop */

  let pace = makePace();
  let refit = false;
  let ruts = 0;
  let scraped = 0;
  function frame(now: number): void {
    raf = 0;
    if (!world || document.hidden) return;
    if (last && !pace.due(now - last)) {
      raf = requestAnimationFrame(frame);
      return;
    }
    // Before drawing, because a new size clears the picture.
    if (refit) {
      refit = false;
      size();
    }
    const gap = last ? now - last : 0;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    const paused = Boolean(document.querySelector(".pswp--open"));
    if (!paused) clockT += dt;
    if (mode === "driving" && !paused) drive(dt, now);
    if (!say.hidden && now > sayUntil) say.hidden = true;
    let l: Look;
    if (mode === "arriving" || mode === "top") {
      leaving ??= { ...chase(dt), rival: null };
      if (!paused) arrived += dt * (calm.matches ? 600 : hurry);
      l = overlook(calm.matches ? 1 : Math.min(1, arrived / FLY), leaving, dt);
      if (mode === "arriving" && arrived > FLY + HOLD) {
        if (gotPhoto && !lastPhoto.classList.contains("is-in")) showPhoto(true);
        if (arrived > FLY + HOLD + (gotPhoto ? TURN : 0.4)) finish();
      }
    } else l = chase(dt);
    world.draw(l);
    // The photo covers it, so there's nothing to draw.
    if (
      mode === "top" &&
      lastPhoto.classList.contains("is-in") &&
      arrived > FLY + HOLD + TURN + 1
    )
      return;
    // A slow machine gets fewer pixels, and an even beat.
    if (gap && !paused && (mode === "driving" || mode === "ready"))
      refit = pace.saw(gap) || refit;
    if (calm.matches && mode === "ready") return;
    raf = requestAnimationFrame(frame);
  }
  function drive(dt: number, now: number): void {
    const w = world!;
    const want = input();
    braking = want.brake > 0 && g.car.speed > -0.5;
    for (const h of tick(g, w.ground, want, dt, seeAt(g.s, clockT), w.near)) {
      if (h.type === "bend") {
        const b = road.bends[h.index] as { name?: string };
        put(
          place,
          b.name ? `Bend ${h.index + 1}, ${b.name}` : `Bend ${h.index + 1}`,
        );
        if (h.index >= road.bends.length - 2) void fetchLast();
      } else if (h.type === "truck") {
        void prepare(nextPhoto);
        tell(
          g.passed
            ? "Another truck. Keep right."
            : "Truck coming down. Keep right, there's just room for both of you.",
          5200,
        );
      } else if (h.type === "horn") {
        hornSound();
        tell("It can't get by. Back up, or squeeze over.", 4200);
      } else if (h.type === "passed") {
        hornSound(true);
        if (nextPhoto < photos.length - 1) void putUp(nextPhoto++);
      } else if (h.type === "over") {
        tell("Over the edge.", 2600);
      } else if (h.type === "landed") {
        tell(
          h.drop > 4
            ? `You fell ${feet(h.drop)}.${h.flipped ? "" : " It still drives."}`
            : "It's on its roof.",
          5200,
        );
        if (h.flipped) flipped = clockT + 2.6;
      } else if (h.type === "hit") {
        shake = Math.min(1.6, shake + h.hard * 0.09);
        if (now - scraped > 140) {
          scraped = now;
          if (h.hard > 3) crashSound(h.hard);
          else scrapeSound();
        }
        for (let i = 0; i < Math.min(6, h.hard); i++)
          w.puff(
            [
              g.car.p[0] + Math.random() - 0.5,
              g.car.p[1] + Math.random() - 0.5,
              g.car.p[2] - 0.3,
            ],
            0.9 + Math.random(),
            "dust",
          );
      } else if (h.type === "tree") rustleSound();
      else if (h.type === "done") arrive();
    }
    record(drove, g);
    if (flipped && clockT > flipped) returnCar();
    if (
      Math.hypot(...g.car.v) > 3 &&
      w.strike(
        [
          g.car.p[0] + g.car.f[0] * 1.4,
          g.car.p[1] + g.car.f[1] * 1.4,
          g.car.p[2],
        ],
        g.car.v,
      )
    ) {
      shake = Math.min(1.4, shake + 0.35);
      crashSound(3);
      for (let i = 0; i < 3; i++) g.car.v[i] *= 0.95;
    }
    // Dust off the road, smoke where a tyre slides on it.
    ruts += dt;
    if (ruts > 0.045) {
      ruts = 0;
      for (const k of [2, 3, 0, 1]) {
        const t = g.car.wheels[k];
        if (!t.on) continue;
        const paved = t.surface === "asphalt";
        if (
          !(paved
            ? t.slip > 1.5 && Math.abs(g.car.speed) > 5
            : Math.abs(g.car.speed) > 4 && Math.random() < 0.6)
        )
          continue;
        const c = g.car;
        const [x, y] = [k % 2 ? 0.73 : -0.73, k < 2 ? 1.26 : -1.27];
        w.puff(
          [
            c.p[0] + c.r[0] * x + c.f[0] * y,
            c.p[1] + c.r[1] * x + c.f[1] * y,
            c.p[2] + c.r[2] * x + c.f[2] * y - 0.4,
          ],
          paved ? 0.5 : 0.7,
          paved ? "smoke" : "dust",
        );
      }
    }
    // Steam from under a badly folded hood.
    const nose = g.car.folded.slice(0, 6).reduce((a, b) => a + b, 0) / 6;
    if (nose > 0.13 && clockT > steam) {
      steam = clockT + 0.16 - Math.min(0.09, nose * 0.2);
      const c = g.car;
      w.puff(
        [0, 1, 2].map((q) => c.p[q] + c.f[q] * 1.35 + c.u[q] * 0.4) as V3,
        0.35 + nose,
        "smoke",
      );
    }
    if (shown >= 0 && clockT > shownUntil) takeDown();
    back.hidden = !(
      g.fall &&
      (g.fall.from - g.fall.low > 4 ||
        g.fall.still > 0.4 ||
        Math.hypot(...g.car.v) < 3)
    );
    if (mode === "driving")
      engineSound(
        Math.min(1, Math.abs(g.car.speed) / 26 + (want.gas ? 0.08 : 0)),
      );
    put(timer, clock(g.time));
    sayGap();
    put(
      high,
      feet(
        Math.round((g.on ? heightAt(g.s) : g.car.p[2] - 0.5) / 3.048) * 3.048,
      ),
    );
  }
  let flipped = 0;
  let steam = 0;
  function returnCar(): void {
    if (mode !== "driving" || !world) return;
    flipped = 0;
    putBack(g, world.ground);
    camYaw = headingAt(g.s);
    cam = aim = null;
    back.hidden = true;
    tell("", 0);
    pad.focus({ preventScroll: true });
  }
  back.addEventListener("click", returnCar);
  function run(): void {
    if (raf || !world) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      letGo();
      engineSound(null);
    } else run();
  });

  /* ------------------------------------------------------ start and end */

  function begin(): void {
    if (!world) return;
    g = startDrive(world.ground, Math.random);
    world.mend();
    meet();
    drove = newRun();
    ahead = null;
    seen = gapAt = 0;
    gap.hidden = true;
    mode = "driving";
    leaving = null;
    hurry = 1;
    arrived = 0;
    cam = aim = null;
    camYaw = headingAt(g.s);
    nextPhoto = 0;
    flipped = 0;
    texts.clear();
    put(place, "Isterdalen");
    put(timer, "0:00");
    print.hidden = true;
    shown = -1;
    lastPhoto.classList.remove("is-in");
    lastPhoto.hidden = true;
    intro.hidden = end.hidden = back.hidden = true;
    hud.hidden = false;
    root.dataset.mode = "driving";
    void prepare(0);
    tell(
      matchMedia("(pointer: coarse)").matches
        ? "Slide your left thumb to steer."
        : "Arrow keys or WASD. Space is the handbrake.",
      5200,
    );
    pad.focus({ preventScroll: true });
    run();
  }
  go.addEventListener("click", () => {
    unlockSound();
    begin();
  });
  function arrive(): void {
    mode = "arriving";
    root.dataset.mode = "arriving";
    letGo();
    engineSound(null);
    tell("", 0);
    hud.hidden = back.hidden = true;
    takeDown();
    void fetchLast();
    settle();
    // The result's height decides where the photo goes on a phone.
    fill();
    end.hidden = false;
    end.style.visibility = "hidden";
    panel = end.offsetHeight;
    end.hidden = true;
    end.style.visibility = "";
  }
  /** Who was quicker, going by the clock as it's shown, and your best if it is one. */
  function settle(): void {
    const by = rival ? Math.floor(rival.run.time) - Math.floor(g.time) : 0;
    const line = need("verdict");
    line.hidden = !rival;
    line.textContent = rival ? verdict(rival.who, by) : "";
    const code = pack(drove);
    const best = unpack(
      String((readStore(BEST) as { code?: unknown } | null)?.code),
    );
    if (code && !(best && best.time <= g.time)) writeStore(BEST, { code });
  }
  function fill(): void {
    need("end-time").textContent = clock(g.time);
    need("end-trucks").textContent = String(g.passed);
    need("end-falls").textContent = String(g.falls);
    need("end-drop").textContent = g.falls ? feet(g.drop) : "None";
  }
  function finish(): void {
    mode = "top";
    root.dataset.mode = "top";
    fill();
    end.hidden = false;
    showPhoto(gotPhoto);
    live.textContent = `You're at the top. ${clock(g.time)}, ${g.passed} trucks. ${need("verdict").textContent}`;
    if (!calm.matches)
      end.animate(
        [
          { transform: "translateY(14px)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 300, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
      );
    doneSound();
    need("again").focus({ preventScroll: true });
  }
  flip.addEventListener("click", () =>
    showPhoto(!lastPhoto.classList.contains("is-in")),
  );
  lastPhoto.addEventListener("click", () => photos[photos.length - 1]?.click());
  need("again").addEventListener("click", begin);
  const share = need<HTMLButtonElement>("share");
  share.addEventListener("click", async () => {
    const page = `${location.origin}${location.pathname}`;
    const code = pack(drove);
    const text = shareText(
      g,
      clock(g.time),
      code ? `Race me: ${linkFor(page, code)}` : page,
    );
    if (sharesNatively())
      try {
        await navigator.share({ text });
        return;
      } catch {
        /* copied below instead */
      }
    const was = share.textContent;
    try {
      await navigator.clipboard.writeText(text);
      share.textContent = "Link copied";
    } catch {
      share.textContent = "Couldn't copy";
    }
    setTimeout(() => (share.textContent = was), 1600);
  });

  /* ------------------------------------------------------------- set up */

  /** Never starts the loop: called from inside it, that would start a second. */
  function size(): void {
    if (!world) return;
    const most = lite ? 1.5 : 1.75;
    world.resize(
      root.clientWidth,
      root.clientHeight,
      Math.min(most, devicePixelRatio || 1) * pace.step.ratio,
    );
    if (mode === "top") {
      panel = end.offsetHeight;
      placeLast();
    }
  }
  const fit = () => {
    size();
    if (!raf) run();
  };
  const lite =
    matchMedia("(pointer: coarse)").matches ||
    (navigator.hardwareConcurrency ?? 8) < 5;
  meet();
  // Under the card's opening scene the mountain waits its turn: building it
  // takes the graphics chip the scene is drawing with.
  const clear = new Promise<void>((r) => (covered() ? whenUncovered(r) : r()));
  // The arithmetic is done elsewhere, so it can start now.
  const digging = dig(lite);
  digging.catch(() => {});
  void Promise.all([import("./scene"), clear])
    .then(([m]) => m.makeWorld(canvas, lite, isDark(), digging))
    .then(async (w) => {
      pace = makePace(await restingRefresh());
      world = w;
      w.broke = (glass) => glass > 0.35 && glassSound(glass);
      g = startDrive(w.ground, Math.random);
      camYaw = headingAt(START) + 0.5;
      w.theme(isDark());
      fit();
      new ResizeObserver(fit).observe(root);
      new MutationObserver(() => {
        w.theme(isDark());
        run();
      }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
      root.dataset.ready = "true";
      go.disabled = false;
      go.textContent = rival && rival.who !== "you" ? "Race" : "Drive up";
      if (
        import.meta.env.DEV ||
        new URLSearchParams(location.search).has("test")
      )
        (window as unknown as { __tr: unknown }).__tr = {
          state: () => ({
            mode,
            ...g,
            shown,
            ratio: pace.step.ratio,
            every: pace.step.every,
          }),
          /** Someone else at the wheel, for screenshots and timing. */
          pilot: (line?: number, top?: number) =>
            (driver = (d) => pilot(d, w.ground, line, top)),
          hands: (i: Input | null) => (driver = i ? () => i : null),
          new: begin,
          jump: (s: number, d = 1) => {
            g.last = { s: s + 5, d };
            g.fall = null;
            putBack(g, w.ground);
            for (const t of g.trucks) if (t.spot.at < s + 40) t.state = "gone";
            camYaw = headingAt(s);
            cam = aim = null;
          },
          without: (what: string) => w.without?.(what),
          look: (yaw: number, up = 0) =>
            Object.assign(look, { yaw, up, until: 1e9 }),
        };
    })
    .catch((e) => {
      console.warn("trollstigen:", e);
      root.dataset.ready = "failed";
      go.hidden = true;
      need("sorry").hidden = false;
    });
}

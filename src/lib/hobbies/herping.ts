/**
 * "Night drive", the Herping hobby's toy: the game itself.
 *
 * You drive slowly down a wet forest road at night. The headlights show the
 * road, the ferns and the mossy limbs over it, and a spotlight you steer shows
 * whatever you point it at. Salamanders, newts and the odd frog cross the road
 * ahead, and snakes lie on the shoulder. Their eyeshine glints in the
 * headlights and is brightest when the spotlight is on them. Tap one that's
 * lit, or press Enter, and the car stops: the specimen card shows its photo and
 * a fact, and "Keep driving" sets off again. A field journal in localStorage
 * counts the species you've found, and a first find hops into its count from
 * the road as the card closes (journal-hop.ts).
 *
 * What draws it is a `Drive` (night/drive.ts): the 3D road (night/road-drive.ts),
 * or where WebGL2 is missing or fails, the stippled one (herping-dots.ts). A
 * still of the road (HerpingNight.astro) shows until the first is ready.
 * Pauses offscreen and when hidden. Under reduced motion the car stays parked,
 * nothing crawls, there's no rain and the beam goes straight where it's aimed.
 *
 * Mounted by src/components/hobbies/HerpingNight.astro via [data-hp-*] hooks.
 */
import { covered, whenUncovered } from "../covered";
import { afterToy, toyIsIn } from "./after-toy";
import {
  SPECIES,
  type HerpSpecies,
  type HerpCategory,
} from "./herping-species";
import photoData from "./herping-photos.json";
import {
  mountRevealSwitch,
  playReveal,
  revealStyle,
  stopReveal,
} from "./specimen-reveal";
import { stampFind, upgradePhoto } from "./specimen";
import { journalHop } from "./journal-hop";
import type { Animal, Drive, World } from "./night/drive";
import { critterArt, paleness, ROAD } from "./herping-drive";

/** Optional real photos per species id (CC-licensed). See herping-photos.json. */
const PHOTOS = (photoData.species ?? {}) as Record<
  string,
  { photo?: string; credit?: string }
>;

const STORE_KEY = "herping-discovered-v1";
const RARITY_WEIGHT: Record<Rarity, number> = {
  common: 6,
  uncommon: 3,
  rare: 1,
};
/**
 * Spawn bias by category. Herping this game is salamander night — you're out on
 * a wet road mainly for the caudates — so salamanders and newts dominate what
 * turns up in the beam, with the occasional frog/toad and lizard. Garter
 * snakes turn up about one animal in seven, on the shoulder.
 */
const CATEGORY_WEIGHT: Record<HerpCategory, number> = {
  salamander: 10,
  newt: 7,
  frog: 2,
  toad: 2,
  snake: 5,
  lizard: 1.2,
};
/** Crawling speed across the road, metres a second. */
const CRAWL: Record<HerpCategory, number> = {
  salamander: 0.1,
  newt: 0.1,
  frog: 0.16,
  toad: 0.12,
  snake: 0.25,
  lizard: 0.25,
};
type Rarity = HerpSpecies["rarity"];
/** Where the spotlight rests until it's steered, as shares of the frame. */
const REST = { x: 0.37, y: 0.54 };

function loadDiscovered(): Set<string> {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    /* ignore */
  }
  return new Set();
}
function saveDiscovered(set: Set<string>): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
}

export function initHerping(root: HTMLElement): void {
  const canvas = root.querySelector<HTMLCanvasElement>("[data-hp-canvas]");
  const card = root.querySelector<HTMLElement>("[data-hp-card]");
  const revealCanvas =
    root.querySelector<HTMLCanvasElement>("[data-hp-reveal]");
  const nameEl = root.querySelector<HTMLElement>("[data-hp-name]");
  const sciEl = root.querySelector<HTMLElement>("[data-hp-sci]");
  const factEl = root.querySelector<HTMLElement>("[data-hp-fact]");
  const badgeEl = root.querySelector<HTMLElement>("[data-hp-badge]");
  const markEl = root.querySelector<HTMLElement>("[data-hp-mark]");
  const closeBtn = root.querySelector<HTMLButtonElement>("[data-hp-close]");
  const countEl = root.querySelector<HTMLElement>("[data-hp-count]");
  const lastEl = root.querySelector<HTMLElement>("[data-hp-last]");
  const barEl = root.querySelector<HTMLElement>("[data-hp-bar]");
  const resetBtn = root.querySelector<HTMLButtonElement>("[data-hp-reset]");
  const photoEl = root.querySelector<HTMLImageElement>("[data-hp-photo]");
  const creditEl = root.querySelector<HTMLElement>("[data-hp-credit]");
  const frame = root.querySelector<HTMLElement>("[data-hp-frame]");
  const live = root.querySelector<HTMLElement>("[data-hp-live]");

  if (
    !canvas ||
    !frame ||
    !card ||
    !revealCanvas ||
    !nameEl ||
    !sciEl ||
    !factEl ||
    !badgeEl ||
    !closeBtn ||
    !countEl ||
    !barEl
  ) {
    return;
  }
  const rctx = revealCanvas.getContext("2d");
  if (!rctx) return;

  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const total = SPECIES.length;
  const discovered = loadDiscovered();
  // The find on the open card. The journal's count stays behind the real
  // one while a first find is hopping in.
  let cardFind: {
    animal: Animal;
    isNew: boolean;
    at: { x: number; y: number; len: number };
  } | null = null;
  const journal = journalHop({
    count: countEl,
    bar: barEl,
    total,
    found: () => discovered.size,
    grid: () => drive?.canvas ?? canvas,
    pix: 1,
    smooth: true,
  });

  const beam = { x: 0, y: 0 };
  const aim = { x: 0, y: 0 };
  const world: World = {
    W: 0,
    H: 0,
    carZ: 0,
    speed: reduceMotion ? 0 : ROAD.speed,
    salt: 1,
    animals: [],
    beam,
    aim,
    still: reduceMotion,
    stopped: false,
  };
  /** What draws the road. Nothing, until it's ready. */
  let drive: Drive | null = null;
  let onscreen = true;
  let running = false;
  let raf = 0;
  let last = 0;
  let spawnTimer = 0;
  let dirty = true;
  let aimed = false;

  /* --------------------------------------------------------- the road */
  /** Fetched at once, but nothing is drawn while a scene covers the page. */
  const road =
    typeof WebGL2RenderingContext === "undefined" ||
    /[?&]dots\b/.test(location.search)
      ? null
      : import("./night/road-drive").then((m) => ({
          m,
          pictures: m.loadPictures(),
        }));
  road?.catch(() => {});
  let losses = 0;
  let on = canvas;

  async function loadRoadside(): Promise<void> {
    const fresh = () => {
      // A canvas that has had a context can't be given another.
      const next = on.cloneNode(false) as HTMLCanvasElement;
      on.replaceWith(next);
      return (on = next);
    };
    let made: Drive | null = null;
    if (road && losses < 2) {
      if (losses) fresh();
      made = await road
        .then(({ m, pictures }) =>
          m.roadDrive(
            on,
            world,
            losses ? m.loadPictures() : pictures,
            kick,
            () => {
              // The browser took the graphics chip back. Start again, once.
              losses++;
              drive = null;
              frame!.classList.remove("is-in");
              void loadRoadside();
            },
          ),
        )
        .catch(() => null);
    }
    if (!made) {
      if (road) fresh();
      const { dotDrive } = await import("./herping-dots");
      made = dotDrive(on, frame!, root, world, kick);
    }
    drive = made;
    measure();
    drive.fit();
    if (!world.animals.length) populate();
    kick();
    // The animals too, before anything else on the page starts downloading.
    void drive.whole.then(toyIsIn, toyIsIn);
  }

  /* --------------------------------------------------------- the animals */
  function pickSpecies(): HerpSpecies {
    const weight = (s: HerpSpecies) =>
      RARITY_WEIGHT[s.rarity] * CATEGORY_WEIGHT[s.category];
    let totalW = 0;
    for (const s of SPECIES) totalW += weight(s);
    let r = Math.random() * totalW;
    for (const s of SPECIES) {
      r -= weight(s);
      if (r <= 0) return s;
    }
    return SPECIES[0];
  }

  function spawnAnimal(initial: boolean, index = 0): void {
    if (!world.W || !drive) return;
    const sp = pickSpecies();
    const shoulder = sp.category === "snake";
    // Newcomers turn up far ahead and the car closes on them; parked (reduced
    // motion), they turn up anywhere in reach, out of the spotlight.
    const near = reduceMotion || initial;
    for (let tries = 0; tries < 10; tries++) {
      const { x, z, dir } = drive.spawn(near, index, shoulder);
      const seed = 1 + Math.floor(Math.random() * 1e6);
      const a: Animal = {
        sp,
        x,
        z,
        dir,
        speed:
          CRAWL[sp.category] *
          (0.8 + 0.4 * Math.random()) *
          (shoulder ? 0.2 : 1),
        // On the shoulder, angled along the road's edge.
        ang:
          (dir > 0 ? 0 : Math.PI) +
          (shoulder
            ? (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.4)
            : (Math.random() - 0.5) * 0.9),
        seed,
        sx: 0,
        sy: 0,
        len: 0,
        wiggle: 0,
        sway: Math.random() * 6.28,
        found: false,
      };
      drive.place(a);
      const crowded = world.animals.some(
        (o) => Math.abs(o.z - z) < 3 && Math.abs(o.x - x) < 1.2,
      );
      const spotted = near && !initial && drive.off(a) < 0.95;
      if ((crowded || spotted) && tries < 9) continue;
      world.animals.push(a);
      return;
    }
  }

  const CROWD = 5;
  function populate(): void {
    world.animals = [];
    for (let i = 0; i < CROWD; i++) spawnAnimal(true, i);
    dirty = true;
  }

  /* ------------------------------------------------------------ sizing */
  /** The frame sets the size (HerpingNight.astro), whatever it is. */
  function measure(): boolean {
    const W = frame!.clientWidth || 640;
    const H = frame!.clientHeight || 420;
    if (W === world.W && H === world.H) return false;
    const kx = world.W ? W / world.W : 1;
    const ky = world.H ? H / world.H : 1;
    world.W = W;
    world.H = H;
    beam.x *= kx;
    beam.y *= ky;
    aim.x *= kx;
    aim.y *= ky;
    // Until the visitor steers, the spotlight rests on the left verge ahead.
    if (!aimed) {
      beam.x = aim.x = W * REST.x;
      beam.y = aim.y = H * REST.y;
    }
    return true;
  }

  /* ------------------------------------------------------------ the loop */
  function update(dt: number): void {
    const was = { x: beam.x, y: beam.y };
    if (reduceMotion) {
      beam.x = aim.x;
      beam.y = aim.y;
    } else {
      const k = Math.min(1, dt * 9);
      beam.x += (aim.x - beam.x) * k;
      beam.y += (aim.y - beam.y) * k;
      if (Math.hypot(aim.x - beam.x, aim.y - beam.y) < 0.3) {
        beam.x = aim.x;
        beam.y = aim.y;
      }
    }
    if (beam.x !== was.x || beam.y !== was.y) dirty = true;

    if (!drive) return;
    // The car stops while a find's card is open, and sets off again after.
    world.stopped = card!.classList.contains("is-open");
    if (!reduceMotion) drive.drive(dt);

    const behind = drive.behind();
    for (const a of world.animals) {
      if (a.wiggle > 0) {
        a.wiggle = Math.max(0, a.wiggle - dt);
        dirty = true;
      }
      if (reduceMotion || a.found) continue;
      drive.walk(a, dt);
    }
    const before = world.animals.length;
    world.animals = world.animals.filter(
      (a) =>
        Math.abs(a.x) < ROAD.half + 1.5 && a.z - world.carZ > behind,
    );
    if (world.animals.length !== before) dirty = true;

    if (world.animals.length < CROWD) {
      spawnTimer -= dt;
      if (reduceMotion || spawnTimer <= 0) {
        spawnAnimal(false, world.animals.length);
        spawnTimer = 0.8 + Math.random() * 1.6;
        dirty = true;
      }
    }

  }

  function step(now: number): void {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    // Moving, every frame changes; parked (reduced motion), it only draws
    // again when something did change.
    if (!reduceMotion || dirty) paint(now, dt);
    dirty = false;
    if (!reduceMotion || world.animals.some((a) => a.wiggle > 0))
      raf = requestAnimationFrame(step);
  }
  function paint(now: number, dt: number): void {
    if (!drive?.ready) return;
    drive.render(now, dt);
    // The still under the canvas has done its job.
    frame!.classList.add("is-in");
  }
  function kick(): void {
    dirty = true;
    if (running && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(step);
    } else if (!running && !covered()) paint(performance.now(), 0);
  }
  function start(): void {
    // Not under a scene that's still playing; it starts once that's gone.
    if (running || covered()) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(step);
  }
  function stop(): void {
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
  }

  /* --------------------------------------------------------- discovery */
  function reveal(a: Animal): void {
    a.found = true;
    a.wiggle = reduceMotion ? 0 : 0.9;
    const sp = a.sp;
    const isNew = !discovered.has(sp.id);
    if (isNew) {
      discovered.add(sp.id);
      saveDiscovered(discovered);
      // The count waits for the find to hop into it when the card closes.
      if (reduceMotion) updateJournal();
    }
    showLastFind(sp);
    // It moves on while the card is open, so the road is clear behind it.
    setTimeout(() => {
      world.animals = world.animals.filter((o) => o !== a);
      kick();
    }, 1400);
    showCard(sp, isNew, a);
    cardFind = { animal: a, isNew, at: { x: a.sx, y: a.sy, len: a.len } };
    kick();
  }

  /** A first find hops from where it was on the road into the journal's
   *  count, and the count rolls and the rule fills as it lands. */
  function hopHome(f: NonNullable<typeof cardFind>): void {
    if (!drive) return;
    const a = f.animal;
    // Where it is now that the car has stopped, or where it was found if
    // that's out of sight.
    const at = drive.place(a) ? { x: a.sx, y: a.sy, len: a.len } : f.at;
    const box = frame!.getBoundingClientRect();
    journal.hop({
      sprite: drive.sprite(a, at.len),
      from: { x: box.left + at.x, y: box.top + at.y },
      end: Math.min(0.8, 22 / (at.len * 1.5 + 12)),
    });
  }

  function paintRevealStipple(sp: HerpSpecies): void {
    if (photoEl) photoEl.classList.add("is-hidden");
    revealCanvas!.classList.remove("is-hidden");
    revealCanvas!.style.imageRendering = "auto";
    // The card's frame is 4:3, so the drawing sits in the middle of a 160 by
    // 120 plate.
    const w = 160;
    const size = 120;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    revealCanvas!.width = w * ratio;
    revealCanvas!.height = size * ratio;
    const c = rctx!;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const tone = getComputedStyle(frame!);
    c.fillStyle = tone.getPropertyValue("--paper").trim() || "#121211";
    c.fillRect(0, 0, w, size);
    const art = critterArt(sp.category, 92, paleness(sp.color), 7, 2.1);
    c.fillStyle = tone.getPropertyValue("--ink").trim() || "#ece9e1";
    c.beginPath();
    const cx = w / 2;
    const cy = size / 2;
    const d = art.dots;
    for (let i = 0; i < d.length; i += 3) {
      c.moveTo(cx + d[i] + d[i + 2], cy + d[i + 1]);
      c.arc(cx + d[i], cy + d[i + 1], d[i + 2], 0, Math.PI * 2);
    }
    for (let k = 0; k < 4; k += 2) {
      const x = cx + art.eyes[k];
      const y = cy + art.eyes[k + 1];
      c.moveTo(x + 2.2, y);
      c.arc(x, y, 2.2, 0, Math.PI * 2);
    }
    c.fill();
  }

  function photoUrlFor(sp: HerpSpecies): string | undefined {
    return sp.photo ?? PHOTOS[sp.id]?.photo;
  }

  // Warm every species' reveal photo in the background once the island is idle,
  // so the first time you find each animal the image is already cached and the
  // card shows it instantly (no per-reveal network round-trip). The browser caps
  // concurrent requests per host, so firing them together self-throttles; kept
  // refs are decoded early and prevent premature GC.
  const warmed: HTMLImageElement[] = [];
  let preloaded = false;
  function preloadPhotos(): void {
    if (preloaded) return;
    preloaded = true;
    const urls = Array.from(
      new Set(
        SPECIES.map(photoUrlFor).filter(
          (u): u is string => typeof u === "string",
        ),
      ),
    );
    const run = () => {
      for (const url of urls) {
        const img = new Image();
        img.decoding = "async";
        img.src = url;
        if (img.decode) img.decode().catch(() => {});
        warmed.push(img);
      }
    };
    const ric = (
      window as unknown as {
        requestIdleCallback?: (
          cb: () => void,
          opts?: { timeout: number },
        ) => void;
      }
    ).requestIdleCallback;
    if (ric) ric(run, { timeout: 2000 });
    else setTimeout(run, 400);
  }

  function showCard(sp: HerpSpecies, isNew: boolean, a: Animal): void {
    const override = PHOTOS[sp.id];
    const photo = sp.photo ?? override?.photo;
    const credit = sp.photoCredit ?? override?.credit ?? "";
    stopReveal();
    revealCanvas!.classList.add("is-hidden");
    if (photoEl) photoEl.classList.add("is-hidden");
    const loaded = new Promise<void>((res, rej) => {
      if (!photo || !photoEl) return rej(new Error("no photo"));
      photoEl.onload = () => res();
      photoEl.onerror = () => rej(new Error(photo));
      photoEl.alt = sp.common;
      if (
        photoEl.getAttribute("src") === photo &&
        photoEl.complete &&
        photoEl.naturalWidth
      )
        res();
      else photoEl.src = photo;
    });
    if (photoEl) upgradePhoto(photoEl, photo ?? "");
    if (creditEl) {
      creditEl.textContent = credit;
      creditEl.classList.toggle("is-hidden", !credit || !photo);
    }
    // The photo comes out of the animal as it lay on the road (specimen-reveal.ts).
    const box = frame!.getBoundingClientRect();
    const long = Math.max(a.len, drive!.sharp);
    const sprite = drive!.sprite(a, long);
    const size = sprite.size;
    const pic = photoEl?.parentElement;
    nameEl!.textContent = sp.common;
    sciEl!.textContent = sp.scientific;
    factEl!.textContent = sp.facts[Math.floor(Math.random() * sp.facts.length)];
    badgeEl!.textContent = sp.nonNative
      ? "Non-native"
      : isNew
        ? "New to your journal"
        : "Found again";
    badgeEl!.classList.toggle("is-warn", !!sp.nonNative);
    if (markEl) stampFind(markEl, badgeEl!, isNew && !sp.nonNative);
    openCard();
    if (!photoEl || !pic) return;
    playReveal({
      card: card!.querySelector<HTMLElement>(".specimen") ?? card!,
      pic,
      img: photoEl,
      photo: loaded,
      from: {
        rect: {
          x: box.left + a.sx - a.len / 2,
          y: box.top + a.sy - a.len / 2,
          w: a.len,
          h: a.len,
        },
        // The drive draws in WebGL, which can't be copied outside a frame, so
        // the lens magnifies the animal itself.
        sprite: sprite.color,
        fill: long / size,
        tall: drive!.tall(a),
      },
      style: revealStyle(),
      reduced: reduceMotion,
      onFail: () => {
        upgradePhoto(photoEl, "");
        paintRevealStipple(sp);
        if (creditEl) creditEl.classList.add("is-hidden");
      },
    });
  }

  // The card is a modal: focus moves to its button, Escape or the scrim
  // closes it, and focus goes back where it was.
  let returnFocus: HTMLElement | null = null;
  function openCard(): void {
    if (!card!.classList.contains("is-open")) {
      returnFocus =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    }
    card!.classList.add("is-open");
    closeBtn!.focus({ preventScroll: true });
  }
  function closeCard(): void {
    if (!card!.classList.contains("is-open")) return;
    stopReveal();
    card!.classList.remove("is-open");
    returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
    const f = cardFind;
    cardFind = null;
    if (f?.isNew && !reduceMotion) hopHome(f);
  }

  function showLastFind(sp: HerpSpecies): void {
    if (lastEl) lastEl.textContent = `Last find: ${sp.common}`;
  }

  function updateJournal(): void {
    journal.show(discovered.size);
  }

  /**
   * The animal under a point, if the light is on it or its eyes are shining.
   * A tap aims the beam where it lands and the beam glides there, so light
   * at the aim counts too.
   */
  function hitTest(px: number, py: number, reach = 24): Animal | null {
    if (!world.W || !drive) return null;
    let best: Animal | null = null;
    let bestD = Infinity;
    for (const a of world.animals) {
      if (a.found || !drive.place(a)) continue;
      const dd = Math.hypot(px - a.sx, py - a.sy);
      if (dd > Math.max(reach, a.len * 0.75) || dd >= bestD) continue;
      const now = drive.seen(a, beam);
      const then = drive.seen(a, aim);
      if (
        Math.max(now.body, then.body) < 0.15 &&
        Math.max(now.eyes, then.eyes) < 0.6
      )
        continue;
      best = a;
      bestD = dd;
    }
    return best;
  }

  /**
   * What Enter stops for: the animal nearest the middle of the spotlight,
   * or failing that the one whose eyes shine brightest.
   */
  function inBeam(): Animal | null {
    if (!world.W || !drive) return null;
    let best: Animal | null = null;
    let bestD = 1;
    let bright: Animal | null = null;
    let most = 0.5;
    for (const a of world.animals) {
      if (a.found || !drive.place(a)) continue;
      const d = drive.off(a);
      if (d < bestD) {
        best = a;
        bestD = d;
      }
      const { eyes } = drive.seen(a, beam);
      if (eyes > most) {
        bright = a;
        most = eyes;
      }
    }
    return best ?? bright;
  }

  /* ------------------------------------------------------------ wiring */
  function pointToFrame(e: MouseEvent): { x: number; y: number } {
    const rect = frame!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function aimAt(x: number, y: number): void {
    aimed = true;
    aim.x = Math.max(0, Math.min(world.W, x));
    aim.y = Math.max(world.H * 0.05, Math.min(world.H, y));
    kick();
  }

  frame.addEventListener("pointerdown", (e: PointerEvent) => {
    const p = pointToFrame(e);
    aimAt(p.x, p.y);
  });
  // Stop and ID on click, not pointerdown. The card opens over the road, so a
  // tap's click would land on its scrim and close it again, and the mousedown
  // that follows a pointerdown would pull focus off the card's button.
  frame.addEventListener("click", (e: MouseEvent) => {
    const p = pointToFrame(e);
    // A finger is wider than a mouse, and hides what it's on.
    const touch = (e as PointerEvent).pointerType === "touch";
    const a = hitTest(p.x, p.y, touch ? 34 : 24);
    if (a) reveal(a);
  });
  frame.addEventListener("pointermove", (e: PointerEvent) => {
    if (e.pointerType === "touch" && e.buttons === 0) return; // only steer while dragging on touch
    const p = pointToFrame(e);
    aimAt(p.x, p.y);
    if (e.pointerType !== "touch") {
      frame.style.cursor = hitTest(p.x, p.y) ? "pointer" : "crosshair";
    }
  });

  // Keyboard play: the arrow keys steer the beam, and Enter or Space stops
  // for the animal nearest the middle of it.
  frame.addEventListener("keydown", (e: KeyboardEvent) => {
    const dx = Math.max(24, world.W * 0.06);
    const dy = Math.max(20, world.H * 0.08);
    const move: Record<string, [number, number]> = {
      ArrowLeft: [-dx, 0],
      ArrowRight: [dx, 0],
      ArrowUp: [0, -dy],
      ArrowDown: [0, dy],
    };
    if (move[e.key]) {
      aimAt(aim.x + move[e.key][0], aim.y + move[e.key][1]);
    } else if (e.key === "Enter" || e.key === " ") {
      const a = inBeam();
      if (a) reveal(a);
      else if (live) live.textContent = "Nothing in the beam yet.";
    } else return;
    e.preventDefault();
  });

  mountRevealSwitch(root.querySelector<HTMLElement>("[data-hp-reveal-switch]"));
  closeBtn.addEventListener("click", closeCard);
  card.addEventListener("click", (e) => {
    if (e.target === card) closeCard();
  });
  card.addEventListener("keydown", (e) => {
    // One control in the card, so Tab stays on it.
    if (e.key === "Tab") {
      e.preventDefault();
      closeBtn.focus();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeCard();
  });
  // A new road: another stretch of forest, new animals on it.
  resetBtn?.addEventListener("click", () => {
    world.salt++;
    drive?.newRoad();
    populate();
    kick();
  });

  const ro = new ResizeObserver(() => {
    if (!measure() || !drive) return;
    drive.fit();
    // At once: a new size clears the picture.
    paint(performance.now(), 0);
  });
  ro.observe(frame);

  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) onscreen = en.isIntersecting;
      if (onscreen && !document.hidden) start();
      else stop();
    },
    { threshold: 0.05 },
  );
  io.observe(frame);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else if (onscreen) start();
  });
  whenUncovered(() => {
    if (onscreen && !document.hidden) start();
  });

  /* -------------------------------------------------------------- init */
  measure();
  if (covered()) whenUncovered(() => void loadRoadside());
  else void loadRoadside();
  updateJournal();
  // The journal saves in the order things were found, so its last entry is
  // the most recent new find.
  const lastId = [...discovered].pop();
  const lastSpecies = SPECIES.find((s) => s.id === lastId);
  if (lastSpecies) showLastFind(lastSpecies);
  start();
  afterToy(preloadPhotos);

  // For the screenshot, tap and timing checks.
  (window as unknown as { __hp?: unknown }).__hp = {
    // The empty road, for the still under the canvas (scripts/night-drive/still.mjs).
    still: () => {
      world.animals = [];
      drive?.render(performance.now(), 0);
      return drive?.canvas.toDataURL("image/png") ?? "";
    },
    state: () => ({
      ready: !!drive?.ready,
      car: world.carZ,
      speed: world.speed,
      animals: world.animals.map((a) => ({
        id: a.sp.id,
        d: a.x,
        ahead: a.z - world.carZ,
        seen: !!drive?.place(a),
        x: a.sx,
        y: a.sy,
        len: a.len,
        found: a.found,
      })),
    }),
  };
}

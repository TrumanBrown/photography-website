/**
 * The daily puzzles' sounds: short chiptune cues played on Web Audio, in the
 * pixel world's spirit. Every one is synthesized on the spot, so there's no
 * file to fetch and nothing for the CSP to allow.
 *
 * Use: call `unlockSound()` from the puzzle's first pointerdown or keydown
 * (browsers only start audio inside a gesture), then the cues where they
 * happen. `soundKey()` makes the mute key for the title panel; the choice
 * is kept per browser in localStorage (`puzzle-sound`), shared by every
 * puzzle. Sound is on by default. On an iPhone, Web Audio follows the silent
 * switch, so a phone set to silent stays silent.
 *
 * Cues never throw and do nothing while muted, without Web Audio, or while
 * the tab is hidden.
 */

import { covered } from "../covered";

export const SOUND_KEY = "puzzle-sound";
/** Overall level before the limiter. Cues are mixed to sit well under it. */
const VOLUME = 0.75;
/** Ticks closer together than this are dropped, so a fast tape doesn't buzz. */
const TICK_GAP = 0.034;

/** Reveal tiers, as pixel-game.ts numbers them: 0 the farthest, 4 spot on. */
export type SoundTier = 0 | 1 | 2 | 3 | 4;

type Wave = OscillatorType;

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = readMuted();
/** Set by the first gesture: cues sound only after it. */
let unlocked = false;
let lastTick = -1;
const watchers = new Set<(muted: boolean) => void>();

function readMuted(): boolean {
  try {
    return globalThis.localStorage?.getItem(SOUND_KEY) === "off";
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean): void {
  muted = next;
  try {
    if (next) globalThis.localStorage?.setItem(SOUND_KEY, "off");
    else globalThis.localStorage?.removeItem(SOUND_KEY);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
  if (next) stopHold();
  for (const w of watchers) w(next);
}

/** Calls `fn` whenever sound is muted or unmuted; returns the unsubscribe. */
export function onMuted(fn: (muted: boolean) => void): () => void {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

/**
 * Makes (or wakes) the audio context. Call it inside a user gesture; cues
 * played later in the same visit then sound without one.
 */
export function unlockSound(): void {
  if (muted) return;
  unlocked = true;
  const c = audio(true);
  if (c && c.state === "suspended") c.resume().catch(() => {});
}

/**
 * Opening the audio device holds the main thread: `new AudioContext()` took
 * 81 to 84 ms in Brave on Windows (2026-12-17), and made on a puzzle's first
 * tap it held the frame that starts the pin drop for 80 to 127 ms. So the
 * context is made ahead, once the page is idle and nothing on it moves. Made
 * without a gesture it waits suspended (Chromium logs a console note saying
 * so), and nothing sounds until `unlockSound()` runs in the first tap, as
 * before.
 */
function prepareSound(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const later = (fn: () => void) =>
    typeof window.requestIdleCallback === "function"
      ? window.requestIdleCallback(fn, { timeout: 3000 })
      : window.setTimeout(fn, 1500);
  const attempt = () =>
    later(() => {
      if (ctx || muted) return;
      const moving =
        covered() ||
        document.hidden ||
        (typeof document.getAnimations === "function" &&
          document.getAnimations().some((a) => a.playState === "running"));
      if (moving) window.setTimeout(attempt, 500);
      else make();
    });
  attempt();
}

/** The context and its limiter, made once. */
function make(): AudioContext | null {
  if (ctx) return ctx;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC({ latencyHint: "interactive" });
  } catch {
    return null;
  }
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -16;
  limit.knee.value = 8;
  limit.ratio.value = 6;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  out = ctx.createGain();
  out.gain.value = VOLUME;
  out.connect(limit);
  limit.connect(ctx.destination);
  return ctx;
}

function audio(create = false): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  // A context made ahead (prepareSound) stays silent until the first gesture.
  if (!unlocked) return null;
  if (!ctx && !(create && make())) return null;
  const c = ctx!;
  if (c.state === "suspended") c.resume().catch(() => {});
  if (typeof document !== "undefined" && document.hidden) return null;
  return c;
}

interface Tone {
  /** Start, seconds from now. */
  at?: number;
  f: number;
  /** Glide to this pitch over the note. */
  to?: number;
  d: number;
  wave?: Wave;
  vol?: number;
  attack?: number;
  /** Lowpass on the note, so square waves stay soft. */
  cut?: number;
  vibrato?: number;
}

function tone(c: AudioContext, t: Tone): void {
  if (!out) return;
  const at = c.currentTime + (t.at ?? 0);
  const o = c.createOscillator();
  o.type = t.wave ?? "square";
  o.frequency.setValueAtTime(t.f, at);
  if (t.to) o.frequency.exponentialRampToValueAtTime(t.to, at + t.d);
  const g = c.createGain();
  const vol = t.vol ?? 0.2;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + (t.attack ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, at + t.d);
  let node: AudioNode = o;
  if (t.vibrato) {
    const lfo = c.createOscillator();
    const depth = c.createGain();
    lfo.frequency.value = 6.5;
    depth.gain.value = t.f * t.vibrato;
    lfo.connect(depth).connect(o.frequency);
    lfo.start(at);
    lfo.stop(at + t.d + 0.02);
  }
  if (t.cut) {
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = t.cut;
    node.connect(lp);
    node = lp;
  }
  node.connect(g).connect(out);
  o.start(at);
  o.stop(at + t.d + 0.02);
}

interface Hiss {
  at?: number;
  d: number;
  vol?: number;
  type?: BiquadFilterType;
  f?: number;
  /** Sweep the filter to this frequency over the hiss. */
  to?: number;
  q?: number;
}

function hiss(c: AudioContext, h: Hiss): void {
  if (!out) return;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const at = c.currentTime + (h.at ?? 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const bq = c.createBiquadFilter();
  bq.type = h.type ?? "lowpass";
  bq.frequency.setValueAtTime(h.f ?? 1200, at);
  if (h.to) bq.frequency.exponentialRampToValueAtTime(h.to, at + h.d);
  bq.Q.value = h.q ?? 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(h.vol ?? 0.2, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + h.d);
  src.connect(bq).connect(g).connect(out);
  src.start(at);
  src.stop(at + h.d + 0.02);
}

/** Note frequencies, so the cues share one key (C major). */
const N = {
  G3: 196,
  C4: 261.63,
  E4: 329.63,
  G4: 392,
  A4: 440,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880,
  C6: 1046.5,
  E6: 1318.5,
  G6: 1568,
};

const play = (fn: (c: AudioContext) => void) => () => {
  const c = audio();
  if (c) fn(c);
};

/** A card or clue picked: a bright blip, a step higher for later cards. */
export function pickSound(index = 0): void {
  const c = audio();
  if (!c) return;
  const steps = [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6];
  tone(c, { f: steps[index % steps.length], d: 0.06, vol: 0.26, cut: 3200 });
}

/** A pick taken back. */
export const unpickSound = play((c) =>
  tone(c, { f: N.G4, d: 0.05, vol: 0.2, cut: 2400 }),
);

/** Points spent on a clue: a little coin going out, two notes down. */
export const buySound = play((c) => {
  tone(c, { f: N.E6, d: 0.06, vol: 0.12, wave: "triangle" });
  tone(c, { at: 0.06, f: N.B4 * 2, d: 0.1, vol: 0.12, wave: "triangle" });
  tone(c, { at: 0.06, f: N.E5, d: 0.08, vol: 0.05, cut: 2000 });
});

/** Lock it in: a solid ka-chunk. */
export const lockSound = play((c) => {
  hiss(c, { d: 0.06, vol: 0.32, f: 1800, type: "bandpass", q: 0.7 });
  tone(c, { f: N.C4, to: N.C4 / 2, d: 0.16, vol: 0.24, cut: 1400 });
  tone(c, { at: 0.055, f: N.G3, to: N.G3 / 2, d: 0.14, vol: 0.18, cut: 900 });
  hiss(c, { at: 0.05, d: 0.09, vol: 0.22, f: 500 });
});

/**
 * One tick of a running tape or a counting score; `p` is how far along it is
 * (0 to 1), and the tick rises with it. Ticks closer than ~34 ms are dropped.
 */
export function tickSound(p = 0, soft = false): void {
  const c = audio();
  if (!c) return;
  if (c.currentTime - lastTick < TICK_GAP) return;
  lastTick = c.currentTime;
  const f = 900 + 1100 * Math.min(1, Math.max(0, p));
  tone(c, { f, d: 0.022, vol: soft ? 0.08 : 0.15, wave: "triangle" });
}

let holdStop: (() => void) | null = null;

/**
 * The held beat before a close answer lands: a low hum that rises and swells
 * for `ms`, with a flutter that quickens. Ends itself, or sooner with
 * `stopHold()` (the hit calls it).
 */
export function holdSound(ms: number): void {
  stopHold();
  const c = audio();
  if (!c || !out || ms < 120) return;
  const at = c.currentTime;
  const s = ms / 1000;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.11, at + s * 0.85);
  const trem = c.createGain();
  trem.gain.value = 0.6;
  const lfo = c.createOscillator();
  const lfoDepth = c.createGain();
  lfo.frequency.setValueAtTime(5, at);
  lfo.frequency.linearRampToValueAtTime(14, at + s);
  lfoDepth.gain.value = 0.4;
  lfo.connect(lfoDepth).connect(trem.gain);
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(500, at);
  lp.frequency.exponentialRampToValueAtTime(2200, at + s);
  const oscs = [0, 7].map((cents) => {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.detune.value = cents;
    o.frequency.setValueAtTime(N.G3 / 2, at);
    o.frequency.exponentialRampToValueAtTime(N.G3, at + s);
    o.connect(lp);
    return o;
  });
  lp.connect(trem).connect(g).connect(out);
  for (const o of [...oscs, lfo]) {
    o.start(at);
    o.stop(at + s + 0.1);
  }
  const done = () => {
    if (holdStop === stop) holdStop = null;
  };
  const stop = () => {
    const now = c.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    for (const o of [...oscs, lfo]) {
      try {
        o.stop(now + 0.06);
      } catch {
        /* already stopped */
      }
    }
    done();
  };
  holdStop = stop;
  oscs[0].onended = done;
}

export function stopHold(): void {
  holdStop?.();
}

/**
 * The answer lands, by tier: a flat two-note drop when it's way off, one
 * note, two rising, an arpeggio, and for spot on a fanfare with sparkles.
 * Each comes with the finder's thud.
 */
export function hitSound(tier: SoundTier): void {
  stopHold();
  const c = audio();
  if (!c) return;
  hiss(c, { d: 0.09, vol: 0.12 + tier * 0.04, f: 380 });
  tone(c, { f: 110, to: 55, d: 0.14, vol: 0.12 + tier * 0.03, wave: "sine" });
  const step = 0.075;
  if (tier === 0) {
    tone(c, {
      at: 0.02,
      f: N.E4,
      to: N.E4 * 0.97,
      d: 0.2,
      vol: 0.12,
      cut: 1600,
    });
    tone(c, {
      at: 0.24,
      f: N.C4,
      to: N.C4 * 0.94,
      d: 0.34,
      vol: 0.12,
      cut: 1300,
    });
    return;
  }
  if (tier === 1) {
    tone(c, { at: 0.02, f: N.G4, d: 0.3, vol: 0.12, wave: "triangle" });
    tone(c, { at: 0.02, f: N.G3, d: 0.25, vol: 0.06, cut: 1200 });
    return;
  }
  if (tier === 2) {
    tone(c, { at: 0.02, f: N.C5, d: 0.16, vol: 0.12, wave: "triangle" });
    tone(c, {
      at: 0.02 + step * 1.4,
      f: N.E5,
      d: 0.3,
      vol: 0.13,
      wave: "triangle",
    });
    tone(c, { at: 0.02, f: N.C4, d: 0.3, vol: 0.05, cut: 1200 });
    return;
  }
  const notes =
    tier === 3 ? [N.C5, N.E5, N.G5, N.C6] : [N.G4, N.C5, N.E5, N.G5, N.C6];
  notes.forEach((f, i) =>
    tone(c, { at: 0.02 + i * step, f, d: 0.16, vol: 0.1, cut: 4200 }),
  );
  const end = 0.02 + notes.length * step;
  if (tier === 3) {
    tone(c, {
      at: end,
      f: N.C6,
      d: 0.45,
      vol: 0.09,
      wave: "triangle",
      vibrato: 0.006,
    });
    return;
  }
  for (const f of [N.C5, N.E5, N.G5, N.C6])
    tone(c, {
      at: end,
      f,
      d: 0.75,
      vol: 0.06,
      wave: "triangle",
      vibrato: 0.008,
    });
  for (let i = 0; i < 7; i++)
    tone(c, {
      at: end + 0.05 + i * 0.07,
      f: [N.E6, N.G6, N.C6 * 2, N.G6, N.E6 * 2, N.C6 * 2, N.G6 * 2][i],
      d: 0.08,
      vol: 0.035,
      wave: "triangle",
    });
  hiss(c, { at: end, d: 0.5, vol: 0.04, type: "highpass", f: 5000 });
}

/** A truck's horn, two notes at once: long when it can't get by, a short toot for thanks. */
export function hornSound(thanks = false): void {
  const c = audio();
  if (!c) return;
  for (const at of thanks ? [0, 0.17] : [0])
    for (const f of [233, 294])
      tone(c, {
        at,
        f,
        d: thanks ? 0.11 : 0.62,
        vol: thanks ? 0.07 : 0.11,
        wave: "sawtooth",
        cut: 900,
        attack: 0.02,
      });
}

/** The car hitting something: a thud, with tin in it when it's hard. `hard` is metres a second. */
export function crashSound(hard: number): void {
  const c = audio();
  if (!c) return;
  const k = Math.min(1, hard / 14);
  hiss(c, {
    d: 0.12 + k * 0.3,
    vol: 0.12 + k * 0.4,
    f: 700 + k * 900,
    to: 160,
  });
  tone(c, {
    f: 90,
    to: 38,
    d: 0.2 + k * 0.16,
    vol: 0.12 + k * 0.24,
    wave: "sine",
  });
  if (k > 0.3)
    hiss(c, {
      at: 0.03,
      d: 0.22,
      vol: k * 0.16,
      type: "bandpass",
      f: 2600,
      q: 3,
    });
}

/** A window going: a crack, then the pieces landing. */
export function glassSound(much: number): void {
  const c = audio();
  if (!c) return;
  hiss(c, { d: 0.09, vol: 0.12 + much * 0.12, type: "highpass", f: 3800 });
  for (let i = 0; i < 4 + much * 7; i++)
    tone(c, {
      at: 0.03 + Math.random() * 0.4,
      f: 2300 + Math.random() * 3600,
      d: 0.05 + Math.random() * 0.09,
      vol: 0.012 + Math.random() * 0.03,
      wave: "triangle",
    });
}

/** Through the leaves of a tree. */
export const rustleSound = play((c) =>
  hiss(c, { d: 0.35, vol: 0.2, type: "highpass", f: 2200, q: 0.5 }),
);

/** Rubbing the wall. */
export const scrapeSound = play((c) =>
  hiss(c, { d: 0.12, vol: 0.16, type: "bandpass", f: 700, q: 0.7 }),
);

/**
 * A small engine that follows the car: call it with how fast it's going, 0
 * to 1, every frame or so, and null to switch it off. Quiet on purpose.
 */
let engine: {
  o: OscillatorNode;
  p: OscillatorNode;
  g: GainNode;
  lp: BiquadFilterNode;
} | null = null;
export function engineSound(speed: number | null): void {
  if (speed === null || muted || !unlocked) {
    if (engine && ctx) {
      const { o, p, g } = engine;
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      o.stop(ctx.currentTime + 0.5);
      p.stop(ctx.currentTime + 0.5);
      engine = null;
    }
    return;
  }
  const c = audio();
  if (!c || !out) return;
  if (!engine) {
    const o = c.createOscillator();
    const p = c.createOscillator();
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    o.type = "sawtooth";
    p.type = "square";
    lp.type = "lowpass";
    g.gain.value = 0;
    o.connect(lp);
    p.connect(lp);
    lp.connect(g).connect(out);
    o.start();
    p.start();
    engine = { o, p, g, lp };
  }
  // Up through four gears, so the note climbs and drops back.
  const gear = Math.min(3.999, speed * 4);
  const rev = 0.35 + 0.65 * (gear - Math.floor(gear)) + Math.floor(gear) * 0.06;
  const f = 38 + rev * 42;
  const t = c.currentTime;
  engine.o.frequency.setTargetAtTime(f, t, 0.07);
  engine.p.frequency.setTargetAtTime(f / 2, t, 0.07);
  engine.lp.frequency.setTargetAtTime(190 + rev * 260, t, 0.08);
  engine.g.gain.setTargetAtTime(0.045 + speed * 0.05, t, 0.1);
}

/** A banner or a stamp landing. */
export const stampSound = play((c) => {
  hiss(c, { d: 0.08, vol: 0.55, f: 900 });
  tone(c, { f: 150, to: 70, d: 0.14, vol: 0.24, wave: "sine" });
});

/** A wrong pick: a short low buzz. */
export const wrongSound = play((c) => {
  tone(c, { f: 150, d: 0.2, vol: 0.17, cut: 1100 });
  tone(c, { f: 142, d: 0.2, vol: 0.17, cut: 1100 });
});

/** On to the next round: a quick rising whoosh. */
export const nextSound = play((c) =>
  hiss(c, { d: 0.2, vol: 0.8, type: "bandpass", f: 500, to: 3200, q: 1.2 }),
);

/** A whole set or the day's last round finished: a little jingle. */
export const doneSound = play((c) => {
  [N.G4, N.B4, N.D5, N.G5].forEach((f, i) =>
    tone(c, { at: i * 0.09, f, d: 0.14, vol: 0.09, cut: 3800 }),
  );
  tone(c, {
    at: 0.36,
    f: N.G5,
    d: 0.5,
    vol: 0.07,
    wave: "triangle",
    vibrato: 0.006,
  });
});

/** A small pixel speaker, with waves when sound is on and a cross when off. */
const ICON_ON =
  '<svg viewBox="0 0 11 9" width="11" height="9" aria-hidden="true" shape-rendering="crispEdges" fill="currentColor"><path d="M0 3h2v3H0zM2 2h1v5H2zM3 1h1v7H3zM4 0h1v9H4zM6 3h1v3H6zM7 2h1v1H7zM7 6h1v1H7zM8 1h1v1H8zM9 2h1v5H9zM8 7h1v1H8z"/></svg>';
const ICON_OFF =
  '<svg viewBox="0 0 11 9" width="11" height="9" aria-hidden="true" shape-rendering="crispEdges" fill="currentColor"><path d="M0 3h2v3H0zM2 2h1v5H2zM3 1h1v7H3zM4 0h1v9H4zM6 2h1v1H6zM7 3h1v1H7zM8 4h1v1H8zM9 5h1v1H9zM10 6h1v1h-1zM10 2h1v1h-1zM9 3h1v1H9zM7 5h1v1H7zM6 6h1v1H6z"/></svg>';

/**
 * The mute key: a `button` with a pixel speaker, `aria-pressed` while sound
 * is on. Give it the puzzle's own key classes. Every puzzle's key stays in
 * step with the others through `onMuted`.
 */
export function soundKey(className = "dl-key dl-key-small"): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `${className} pz-sound`;
  const show = (m: boolean) => {
    b.innerHTML = m ? ICON_OFF : ICON_ON;
    b.setAttribute("aria-pressed", String(!m));
    b.setAttribute("aria-label", "Sound");
    b.title = m ? "Sound off" : "Sound on";
  };
  show(muted);
  b.addEventListener("click", () => {
    setMuted(!muted);
    if (!muted) {
      unlockSound();
      pickSound(2);
    }
  });
  onMuted(show);
  return b;
}

prepareSound();

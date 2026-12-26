/**
 * The fishing page's sounds: a cast, the lure going in, a splash and a reel.
 * They're recordings, all CC0 from Freesound, cut together into one small
 * file: "Casting Fishing Rod for Game Fishing SFX" by el_boss, "Tiny Splash"
 * by dslrguide, and "Fish Splashing Release 2" and "Angel Fly Fish Reel Slow
 * Wind_1" by paulprit.
 *
 * Sound is off until it's turned on, and nothing is fetched before then. The
 * choice is kept on this device, apart from the puzzles' own.
 */
import { openAudio } from "../audio-device";

export const SOUND_KEY = "fishing-sound";
const FILE = "/fishing/sound-1.mp3";

export type Cue = "cast" | "plop" | "splash" | "reel";
/** Where each one is in the file: start and length, s. */
const AT: Record<Cue, [number, number]> = {
  cast: [0, 1.35],
  plop: [1.6, 0.5],
  splash: [2.35, 1.5],
  reel: [4.1, 2.55],
};

let on = read();
let ctx: AudioContext | null = null;
let sound: Promise<AudioBuffer | null> | null = null;
let ready: AudioBuffer | null = null;
let reel: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

function read(): boolean {
  try {
    return globalThis.localStorage?.getItem(SOUND_KEY) === "on";
  } catch {
    return false;
  }
}

export const soundOn = (): boolean => on;

/** Call inside a press: browsers only start audio from one. */
export function wakeSound(): void {
  if (!on) return;
  ctx ??= openAudio();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  const c = ctx;
  sound ??= fetch(FILE)
    .then((r) => r.arrayBuffer())
    .then((b) => c.decodeAudioData(b))
    .then((b) => (ready = b))
    .catch(() => (sound = null));
}

export function setSound(next: boolean): void {
  on = next;
  try {
    if (next) globalThis.localStorage?.setItem(SOUND_KEY, "on");
    else globalThis.localStorage?.removeItem(SOUND_KEY);
  } catch {
    /* private mode: it lasts as long as the page does */
  }
  if (next) wakeSound();
  else stopReel();
}

export function playCue(cue: Cue): void {
  if (!on || !ctx || !ready || document.hidden) return;
  const [from, long] = AT[cue];
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = ready;
  src.connect(gain).connect(ctx.destination);
  if (cue !== "reel") {
    src.start(0, from, long);
    return;
  }
  stopReel();
  src.loop = true;
  src.loopStart = from + 0.05;
  src.loopEnd = from + long;
  src.start(0, from + 0.05);
  reel = { src, gain };
}

export function stopReel(): void {
  if (!reel || !ctx) return;
  const { src, gain } = reel;
  reel = null;
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  src.stop(ctx.currentTime + 0.2);
}

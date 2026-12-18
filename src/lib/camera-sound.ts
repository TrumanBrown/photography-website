/**
 * The About me camera's shutter click (camera3d.ts), made with Web Audio, so
 * there's no sound file to load. A mechanical shutter is two quick clicks,
 * the first curtain and then the second, each a burst of filtered noise with
 * a short low knock under it. Only a press plays it.
 */

export interface Click {
  /** Seconds after the press. */
  at: number;
  /** Centre of the noise burst, Hz. */
  f: number;
  /** Length, seconds. */
  d: number;
  vol: number;
  /** The knock under it, Hz, gliding down an octave. */
  knock: number;
}

export const SHUTTER: Click[] = [
  { at: 0, f: 3400, d: 0.032, vol: 0.55, knock: 190 },
  { at: 0.075, f: 2600, d: 0.04, vol: 0.42, knock: 150 },
];

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

/**
 * Opens the audio device ahead of the first press, since `new AudioContext()`
 * holds the main thread for about 80 ms (puzzle-sound.ts). Made without a
 * gesture it waits suspended, and the first press wakes it.
 */
export function prepareShutter(): void {
  if (ctx || typeof window === "undefined") return;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return;
  try {
    ctx = new AC({ latencyHint: "interactive" });
  } catch {
    return;
  }
  noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.08), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

/** Plays the click. Call it from the press itself, so the browser lets it sound. */
export function shutterSound(): void {
  prepareShutter();
  const c = ctx;
  if (!c || !noise || document.hidden) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  const t0 = c.currentTime + 0.005;
  for (const k of SHUTTER) {
    const at = t0 + k.at;
    const src = c.createBufferSource();
    src.buffer = noise;
    const band = c.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = k.f;
    band.Q.value = 0.9;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(k.vol, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + k.d);
    src.connect(band).connect(g).connect(c.destination);
    src.start(at);
    src.stop(at + k.d + 0.01);

    const o = c.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(k.knock, at);
    o.frequency.exponentialRampToValueAtTime(k.knock / 2, at + k.d);
    const kg = c.createGain();
    kg.gain.setValueAtTime(0.0001, at);
    kg.gain.exponentialRampToValueAtTime(k.vol * 0.6, at + 0.003);
    kg.gain.exponentialRampToValueAtTime(0.0001, at + k.d);
    o.connect(kg).connect(c.destination);
    o.start(at);
    o.stop(at + k.d + 0.01);
  }
}

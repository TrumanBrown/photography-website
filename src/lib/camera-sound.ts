/**
 * The About me camera's shutter (camera3d.ts): one shot of a real Sony
 * mirrorless shutter, the A7 III recorded by olehenriksen on Freesound
 * (freesound.org/s/771255, CC0), trimmed to 0.33 s in
 * src/assets/about/shutter.wav. It's fetched and decoded once the camera is
 * up and the page is idle, and only a press plays it.
 */
import clip from "@/assets/about/shutter.wav?url";

const VOLUME = 0.7;

let ctx: AudioContext | null = null;
let buffer: AudioBuffer | null = null;
let loading: Promise<void> | null = null;

/**
 * Opens the audio device and decodes the clip ahead of the first press, since
 * `new AudioContext()` holds the main thread for about 80 ms (puzzle-sound.ts).
 * Made without a gesture it waits suspended, and the first press wakes it.
 */
export function prepareShutter(): Promise<void> {
  if (loading) return loading;
  if (typeof window === "undefined") return Promise.resolve();
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return Promise.resolve();
  try {
    ctx = new AC({ latencyHint: "interactive" });
  } catch {
    return Promise.resolve();
  }
  const c = ctx;
  loading = fetch(clip)
    .then((r) => r.arrayBuffer())
    .then((data) => c.decodeAudioData(data))
    .then((decoded) => {
      buffer = decoded;
    })
    .catch(() => undefined);
  return loading;
}

/** Plays the shutter. Call it from the press itself, so the browser lets it sound. */
export function shutterSound(): void {
  const pressed = performance.now();
  void prepareShutter();
  const c = ctx;
  if (!c || document.hidden) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  const play = () => {
    if (!buffer) return;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const g = c.createGain();
    g.gain.value = VOLUME;
    src.connect(g).connect(c.destination);
    src.start();
  };
  if (buffer) return play();
  // Pressed before it had loaded: still sound if it's here in time to match.
  void loading?.then(() => {
    if (performance.now() - pressed < 250) play();
  });
}

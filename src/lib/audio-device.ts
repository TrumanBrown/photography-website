type Sink = {
  sinkId?: { type: "none" };
  latencyHint?: AudioContextLatencyCategory;
};
type Switchable = AudioContext & { setSinkId?(id: string): Promise<void> };

/**
 * A Web Audio context that doesn't hold the page up. `new AudioContext()`
 * opens the speakers on the main thread: 60 to 190 ms in Edge on Windows, a
 * frame or ten gone in the middle of whatever is moving. Made with no output
 * and pointed at the speakers straight after, it takes 1 ms and the browser
 * opens them in the background (2026-12-26). Safari and Firefox don't know
 * `sinkId` and make a plain one, which costs them a few milliseconds.
 *
 * Null where there's no Web Audio. Made before a tap it waits suspended, and
 * `resume()` inside one starts it.
 */
export function openAudio(): AudioContext | null {
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  try {
    const later = "setSinkId" in AC.prototype;
    const options: Sink = { latencyHint: "interactive" };
    if (later) options.sinkId = { type: "none" };
    const ctx = new AC(options as AudioContextOptions) as Switchable;
    // No speakers to point it at: it stays silent, as a plain one would.
    if (later) ctx.setSinkId?.("").catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

type Sink = {
  sinkId?: { type: "none" };
  latencyHint?: AudioContextLatencyCategory;
};
type Switchable = AudioContext & { setSinkId?(id: string): Promise<void> };

/**
 * A Web Audio context that holds the page up as little as it can.
 * `new AudioContext()` opens the speakers on the main thread: about 75 ms in
 * Edge on Windows, and up to 190. Made with no output and pointed at the
 * speakers straight after, it takes 1 ms, then 25 a moment later when they
 * open. Brave takes 65 to 105 ms whichever way it's asked (2026-12-26), so
 * make one ahead of time only when nothing on the page is moving. Safari and
 * Firefox don't know `sinkId` and make a plain one.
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

/**
 * What a hobby page downloads after its toy. The night drive's road shared the
 * line with twenty reveal photos and the herp map's two lists, so on a slow
 * phone it was a black box for 12 seconds (2026-12-25). With those waiting it
 * was there in under 4.
 *
 * The toy calls `toyIsIn` once it has what it needs to draw. Anything else on
 * the page that downloads goes through `afterToy`.
 */

/** A toy that never says so mustn't hold the rest of the page up. */
const PATIENCE = 10_000;

let settle: () => void = () => {};
const inAlready = new Promise<void>((resolve) => {
  settle = resolve;
});

export const toyIsIn = (): void => settle();

export function afterToy(run: () => void, patience = PATIENCE): void {
  let ran = false;
  const go = () => {
    if (ran) return;
    ran = true;
    window.clearTimeout(timer);
    run();
  };
  const timer = window.setTimeout(go, patience);
  void inAlready.then(go);
}

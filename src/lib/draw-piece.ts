interface Picture {
  readonly width: number;
  readonly height: number;
}

/** What drawImage takes after the picture: a piece of it, and where it goes. */
export type Piece = [
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
];

/** One way across: the piece kept between 0 and `size`, and its place moved to match. */
function kept(
  from: number,
  long: number,
  size: number,
  to: number,
  wide: number,
): [number, number, number, number] {
  const a = Math.max(0, from);
  // Safari adds the two up in short numbers, so a piece ending at the far edge
  // stops a hundredth of a pixel before it.
  const b = Math.min(from + long, a > 0 ? size - 0.01 : size);
  const k = wide / long;
  return [a, b - a, to + (a - from) * k, (b - a) * k];
}

/** `piece` with nothing outside the picture, or null when none of it is inside. */
export function inside(pic: Picture, piece: Piece): Piece | null {
  const [sx, sy, sw, sh, dx, dy, dw, dh] = piece;
  const [x, w, px, pw] = kept(sx, sw, pic.width, dx, dw);
  const [y, h, py, ph] = kept(sy, sh, pic.height, dy, dh);
  return w > 0 && h > 0 ? [x, y, w, h, px, py, pw, ph] : null;
}

/**
 * drawImage for a piece of an ImageBitmap. Other browsers trim a piece that
 * pokes out of its picture, as the standard says. Safari draws nothing at all,
 * even for a ten-thousandth of a pixel, so the tide pools' sand was black on a
 * Mac at most window sizes (2026-12-26).
 */
export function drawPiece(
  c: CanvasRenderingContext2D,
  pic: CanvasImageSource & Picture,
  ...piece: Piece
): void {
  const part = inside(pic, piece);
  if (part) c.drawImage(pic, ...part);
}

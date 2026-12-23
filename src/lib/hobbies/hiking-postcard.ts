/**
 * The postcard at the end of a walk: the place he's standing in big pixels,
 * the photo you picked as a print on top of it, whole and uncropped, and the
 * hike's name on a strip of paper with room for the postmark. Drawn at
 * 2,400 by 1,600.
 */
import { canvasFont } from "../canvas-font";
import { postmarkCentre } from "../postmark";

export const CARD = { width: 2400, height: 1600, strip: 270, scale: 10 };
const ART = CARD.height - CARD.strip;

/** The postmark sits on the paper, bottom right, off the photo. */
export const POSTMARK = { x: 2222, y: 1448, tilt: -0.14 };

export interface Card {
  /** Draws the scene onto a small canvas, CARD.scale card px to a pixel. */
  scene(ctx: CanvasRenderingContext2D, W: number, H: number): void;
  photo: CanvasImageSource | null;
  /** The photo's own size. */
  size: [number, number];
  name: string;
  line: string;
}

/** Where the print goes, border included: right of him, whole, never cropped. */
export function printBox([w, h]: [number, number]): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const k = Math.min(1420 / w, 1090 / h);
  const [pw, ph] = [Math.round(w * k), Math.round(h * k)];
  return {
    x: Math.round(1530 - pw / 2),
    y: Math.round(ART / 2 - ph / 2 - 20),
    w: pw,
    h: ph,
  };
}

export function drawPostcard(canvas: HTMLCanvasElement, card: Card): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = CARD.width / CARD.scale;
  const H = ART / CARD.scale;
  const small = document.createElement("canvas");
  small.width = W;
  small.height = H;
  const s = small.getContext("2d");
  if (s) card.scene(s, W, H);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, CARD.width, ART);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (card.photo) {
    const b = printBox(card.size);
    const edge = 26;
    ctx.save();
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
    ctx.rotate(-0.022);
    ctx.fillStyle = "rgba(20, 18, 12, 0.34)";
    ctx.fillRect(
      -b.w / 2 - edge + 14,
      -b.h / 2 - edge + 16,
      b.w + edge * 2,
      b.h + edge * 2,
    );
    ctx.fillStyle = "#fbfaf6";
    ctx.fillRect(
      -b.w / 2 - edge,
      -b.h / 2 - edge,
      b.w + edge * 2,
      b.h + edge * 2,
    );
    ctx.drawImage(card.photo, -b.w / 2, -b.h / 2, b.w, b.h);
    ctx.restore();
  }

  ctx.fillStyle = "#fbfaf6";
  ctx.fillRect(0, ART, CARD.width, CARD.strip);
  ctx.fillStyle = "#1e1b18";
  ctx.fillRect(0, ART, CARD.width, 2);
  ctx.textBaseline = "alphabetic";
  ctx.font = canvasFont(92, 300);
  ctx.fillText(card.name, 84, ART + 126);
  ctx.fillStyle = "#5f5a52";
  ctx.font = canvasFont(30);
  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  spaced.letterSpacing = "4.5px";
  ctx.fillText(card.line.toUpperCase(), 88, ART + 186);
  spaced.letterSpacing = "0px";
  ctx.fillText("trumanbrown.com/hobbies/hiking", 88, ART + 234);
}

/** Paint a postmark into the card, at its place and angle. */
export function stampPostcard(
  canvas: HTMLCanvasElement,
  mark: HTMLCanvasElement,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const centre = postmarkCentre(mark);
  ctx.save();
  ctx.translate(POSTMARK.x, POSTMARK.y);
  ctx.rotate(POSTMARK.tilt);
  ctx.drawImage(mark, -centre.x, -centre.y);
  ctx.restore();
}

import { describe, expect, it } from "vitest";
import data from "./photos.json";
import { CAPTION, hang, type Frame, type Photo } from "./hang";
import { TOP } from "./world";

const photos: Photo[] = data.photos.map((p, i) => ({
  id: p.id,
  ft: p.ft,
  ratio: i % 4 === 3 ? 2 / 3 : 3 / 2,
  top: p.strip === "top",
}));
const notes = data.facts as [number, string][];
const frame = (VW: number, VH: number, U: number, phone = false): Frame => ({
  VW,
  VH,
  shape: { W: Math.ceil(VW / U), H: Math.ceil(VH / U), U, phone },
});

describe.each([
  ["a laptop", frame(1440, 900, 2)],
  ["a big screen", frame(2560, 1300, 4)],
  ["a small laptop", frame(1100, 700, 2)],
  ["a phone", frame(390, 664, 2, true)],
  ["a small phone", frame(320, 568, 2, true)],
])("the photos on %s", (_, f) => {
  const rows = hang(photos, notes, f);
  const cards = rows.flatMap((r) =>
    r.cards.map((c) => ({ ...c, line: r.line, side: r.side })),
  );

  it("hangs every photo and every note once", () => {
    const ids = cards.flatMap((c) => c.photos.map((p) => p.id));
    expect(ids.sort()).toEqual(photos.map((p) => p.id).sort());
    expect(cards.filter((c) => c.note !== undefined)).toHaveLength(
      notes.length,
    );
  });

  it("covers each photo's own height", () => {
    // A phone's prints are small, so where they crowd one can sit a little off.
    const slack = f.VW < 360 ? 100 : f.VW < 500 ? 30 : 0;
    for (const c of cards)
      for (const p of c.photos) {
        // On a phone it's in the sky over the summit.
        if (p.top && f.shape.phone) continue;
        expect(p.ft, p.id).toBeLessThanOrEqual(c.line + slack);
        expect(p.ft, p.id).toBeGreaterThanOrEqual(c.line - c.h - slack);
      }
  });

  it("keeps rows apart and on the screen", () => {
    for (let i = 1; i < rows.length; i++) {
      if (rows[i].cards.some((c) => c.photos[0]?.top)) continue;
      const bottom = Math.min(
        ...rows[i].cards.map(
          (c) => rows[i].line - c.h - (c.note === undefined ? CAPTION : 0),
        ),
      );
      expect(bottom, `row ${i}`).toBeGreaterThan(rows[i - 1].line);
    }
    for (const c of cards) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(f.VW);
      expect(c.w).toBeGreaterThan(80);
    }
  });

  it("ends with Everest at the summit's height", () => {
    const last = cards[cards.length - 1];
    expect(last.photos[0].top).toBe(true);
    expect(last.line).toBeGreaterThan(TOP);
  });
});

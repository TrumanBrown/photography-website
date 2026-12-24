import { describe, expect, it, vi } from "vitest";
import { lookUp, pickTaxon, scientificName } from "./species-tree";

describe("species-tree", () => {
  it("reads the scientific name out of a caption", () => {
    expect(scientificName("Snowcap (Microchera albocoronata), Bijagua")).toBe(
      "Microchera albocoronata",
    );
    expect(scientificName("A lizard, Death Valley")).toBe("");
    expect(scientificName(undefined)).toBe("");
  });

  it("takes the current taxon of exactly that name", () => {
    const results = [
      { name: "Hylidae sp", is_active: true, ancestor_ids: [48460, 1, 9] },
      { name: "Hylidae", is_active: false, ancestor_ids: [48460, 1, 7] },
      { name: "Hylidae", is_active: true, ancestor_ids: [48460, 1, 8] },
    ];
    expect(pickTaxon(results, "Hylidae")).toBe("1/8");
    expect(pickTaxon(results, "Hyla")).toBe("");
  });

  it("keeps a species iNaturalist doesn't have, so it's asked for once", async () => {
    const fetchFn = vi.fn(async () => Response.json({ results: [] }));
    expect(await lookUp(["Nothing here"], { fetchFn, gapMs: 0 })).toEqual({
      "Nothing here": "",
    });
    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it("keeps what it has when iNaturalist stops answering", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          results: [{ name: "Anura", is_active: true, ancestor_ids: [1, 2] }],
        }),
      )
      .mockResolvedValue(new Response("", { status: 429 }));
    expect(
      await lookUp(["Anura", "Caudata", "Aves"], { fetchFn, gapMs: 0 }),
    ).toEqual({ Anura: "1/2" });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});

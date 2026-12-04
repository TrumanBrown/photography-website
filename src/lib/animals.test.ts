import { describe, expect, it } from "vitest";
import { ANIMALS, captionAnimal, inGroup } from "./animals";

const group = (slug: string) => ANIMALS.find((g) => g.slug === slug)!;

describe("favorite animals", () => {
  it("reads only the animal a caption names", () => {
    expect(
      captionAnimal("Helmet crab (Telmessus cheiragonus), Western Washington"),
    ).toBe("Helmet crab");
    expect(captionAnimal("A crab under a rock, Puget Sound")).toBe(
      "A crab under a rock",
    );
  });

  it("puts each photo in the right group", () => {
    const crabs = group("crabs");
    expect(
      inGroup(
        crabs,
        "Ecuadorian hermit crab (Coenobita compressus), Playa Flamingo",
      ),
    ).toBe(true);
    expect(inGroup(crabs, "Three crabs, Deception Pass")).toBe(true);
    expect(
      inGroup(
        crabs,
        "Goldenrod crab spider (Misumena vatia), Eastern Washington",
      ),
    ).toBe(false);
    expect(
      inGroup(
        crabs,
        "Great blue heron (Ardea herodias) eating a crab, Puget Sound",
      ),
    ).toBe(false);
    expect(
      inGroup(
        group("salamanders"),
        "Ensatina (Ensatina eschscholtzii), Cascades",
      ),
    ).toBe(true);
    expect(
      inGroup(
        group("salamanders"),
        "Rough-skinned newt (Taricha granulosa), Portland",
      ),
    ).toBe(true);
    expect(
      inGroup(group("mimic-insects"), "Slender necked mantis, Tortuguero"),
    ).toBe(true);
    expect(
      inGroup(
        group("mimic-insects"),
        "Katydid (Haemodiasma tessellata), Tapir Valley",
      ),
    ).toBe(true);
    expect(
      inGroup(
        group("mimic-insects"),
        "Blue morpho (Morpho peleides), Tapir Valley",
      ),
    ).toBe(false);
    expect(inGroup(crabs, undefined)).toBe(false);
  });

  it("gives each group its own address", () => {
    expect(new Set(ANIMALS.map((g) => g.slug)).size).toBe(ANIMALS.length);
    for (const g of ANIMALS) expect(g.slug).toMatch(/^[a-z-]+$/);
  });
});

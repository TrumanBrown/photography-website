import { describe, expect, it } from "vitest";
import {
  ABOUT_LINE,
  LENSES,
  LINKS,
  monthLabel,
  PROJECTS,
  SALAMANDER_NOTE,
} from "./about";

const everything = () =>
  [
    ABOUT_LINE,
    SALAMANDER_NOTE,
    ...LENSES.map((l) => l.short),
    ...PROJECTS.flatMap((p) => [p.name, p.blurb]),
  ].join("\n");

describe("about me", () => {
  it("never carries my phone number or personal email", () => {
    const text = everything() + JSON.stringify(LINKS);
    expect(text).not.toMatch(/\d{3}[-. ]\d{3}[-. ]\d{4}/);
    expect(text).not.toMatch(/@gmail|mailto:/i);
  });

  it("has no em dashes or semicolons in anything a visitor reads", () => {
    expect(everything()).not.toMatch(/[—;]/);
  });

  it("shows exactly the three pinned projects", () => {
    expect(PROJECTS.map((p) => p.repo)).toEqual([
      "photography-website",
      "cozy-vibe-vids-public",
      "balcFlights-LED",
    ]);
    expect(new Set(PROJECTS.map((p) => p.media)).size).toBe(3);
  });

  it("writes dates the way the page shows them", () => {
    expect(monthLabel("2025-09")).toBe("Sep 2025");
    expect(() => monthLabel("2025-13")).toThrow();
  });
});

import { describe, expect, it } from "vitest";
import { sidewaysAt, sidewaysTo } from "./sideways";

describe("the sideways strip", () => {
  it("waits for the page to reach it, then stops at its last photo", () => {
    expect(sidewaysAt(300, 5000)).toBe(0);
    expect(sidewaysAt(-1200, 5000)).toBe(1200);
    expect(sidewaysAt(-9000, 5000)).toBe(5000);
  });

  it("doesn't move a strip that fits", () => {
    expect(sidewaysAt(-400, -20)).toBe(0);
    expect(sidewaysTo(100, 300, 900, -20)).toBe(0);
  });

  it("centers a photo the keyboard reaches, without passing either end", () => {
    expect(sidewaysTo(2000, 2400, 1000, 5000)).toBe(1700);
    expect(sidewaysTo(0, 300, 1000, 5000)).toBe(0);
    expect(sidewaysTo(5800, 6000, 1000, 5000)).toBe(5000);
  });
});

import { describe, expect, it } from "vitest";
import { fahrenheit, feet, feetOf, miles, milesOf, squareMiles } from "./units";

describe("units", () => {
  it("shows heights in feet with a real minus below sea level", () => {
    expect(feet(4392)).toBe("14,409 ft");
    expect(feet(-54, 10)).toBe("\u2212180 ft");
    expect(feetOf(-0.1)).toBe(0);
  });

  it("shows distances in miles, one decimal only under 10", () => {
    expect(milesOf(5.5)).toBe(3.4);
    expect(miles(5.5)).toBe("3.4 mi");
    expect(miles(1.609344)).toBe("1 mi");
    expect(miles(9361)).toBe("5,817 mi");
    expect(miles(0)).toBe("0 mi");
  });

  it("shows areas and temperatures in US units", () => {
    expect(squareMiles(10_900_000)).toBe("4.2 million sq mi");
    expect(squareMiles(1000)).toBe("386 sq mi");
    expect(fahrenheit(-40)).toBe("\u221240°F");
  });
});

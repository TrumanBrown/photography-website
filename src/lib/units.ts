/**
 * Numbers a visitor reads on the daily puzzles are in US units: feet, miles,
 * square miles, °F. Data and scoring stay metric inside (the sources are
 * metric: iNaturalist, NASA, USGS's 3DEP heights), and convert only here, at
 * the moment a number is shown.
 */

export const FT_PER_M = 3.28084;
export const MI_PER_KM = 0.621371;
export const SQMI_PER_KM2 = 0.386102;

/** A typographic minus, as the puzzles print below-sea-level heights. */
const MINUS = "\u2212";
const num = new Intl.NumberFormat("en-US");

/** `n` with thousands commas and a real minus sign. */
export function count(n: number): string {
  return n < 0 ? MINUS + num.format(-n) : num.format(n);
}

export const metresToFeet = (m: number): number => m * FT_PER_M;
export const feetToMetres = (ft: number): number => ft / FT_PER_M;
export const kmToMiles = (km: number): number => km * MI_PER_KM;
export const milesToKm = (mi: number): number => mi / MI_PER_KM;

/**
 * Whole feet from metres, rounded to `step` (1, 10, 50...). A height converted
 * from a metre figure is only good to about 3 ft, so heights of a place read
 * best to the nearest 10 ft; a published feet figure should be shown as given.
 */
export function feetOf(m: number, step = 1): number {
  const ft = Math.round(metresToFeet(m) / step) * step;
  return Object.is(ft, -0) ? 0 : ft;
}

/** "14,410 ft", "−180 ft". */
export function feet(m: number, step = 1): string {
  return `${count(feetOf(m, step))} ft`;
}

/**
 * Miles from km for reading: one decimal under 10 miles ("3.4 mi"), whole
 * miles from there ("5,817 mi"), and "0 mi" for nothing at all.
 */
export function milesOf(km: number): number {
  const mi = kmToMiles(km);
  if (Math.abs(mi) < 10) return Math.round(mi * 10) / 10;
  return Math.round(mi);
}

/** "37 mi", "3.4 mi", "1 mi". */
export function miles(km: number): string {
  const mi = milesOf(km);
  return `${Number.isInteger(mi) ? count(mi) : mi.toFixed(1)} mi`;
}

/** "4.2 million sq mi" for big areas, "1,250 sq mi" otherwise. */
export function squareMiles(km2: number): string {
  const sq = km2 * SQMI_PER_KM2;
  if (sq >= 1e6)
    return `${(Math.round(sq / 1e5) / 10).toFixed(1)} million sq mi`;
  return `${count(Math.round(sq))} sq mi`;
}

/** "75°F" from °C. */
export function fahrenheit(c: number): string {
  return `${count(Math.round((c * 9) / 5 + 32))}°F`;
}

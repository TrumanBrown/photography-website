/**
 * Numbers and dates as the site writes them, in US English, without `Intl`.
 * The first `Intl` formatter (or `toLocaleString`) a page makes loads the
 * browser's language data on the main thread: 25 to 30 ms on a laptop and
 * 120 ms on a slow phone (2026-12-26), in the middle of a page starting.
 */

/** 14410 as "14,410", with up to three decimals kept, as toLocaleString does. */
export function commas(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  const size = Math.abs(n);
  const [whole, part] = String(
    Number.isInteger(size) ? size : Math.round(size * 1000) / 1000,
  ).split(".");
  const text = whole.replace(/\B(?=(\d{3})+$)/g, ",");
  return `${n < 0 && Number(size.toFixed(3)) ? "-" : ""}${text}${part ? `.${part}` : ""}`;
}

const MONTHS =
  "January February March April May June July August September October November December".split(
    " ",
  );
const DAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(
  " ",
);

/** "December 26", in the visitor's own time zone. */
export const monthDay = (at: Date): string =>
  `${MONTHS[at.getMonth()]} ${at.getDate()}`;

/** "Saturday, December 26", in the visitor's own time zone. */
export const weekdayDate = (at: Date): string =>
  `${DAYS[at.getDay()]}, ${monthDay(at)}`;

/** "Saturday, October 12, 2019" for a day kept in UTC. */
export const fullDateUtc = (at: Date): string =>
  `${DAYS[at.getUTCDay()]}, ${MONTHS[at.getUTCMonth()]} ${at.getUTCDate()}, ${at.getUTCFullYear()}`;

/** 11 is "11th", 22 is "22nd", 4120 is "4,120th". */
export function ordinal(n: number): string {
  const last = n % 10;
  const teen = Math.floor((n % 100) / 10) === 1;
  return `${commas(n)}${teen ? "th" : (["th", "st", "nd", "rd"][last] ?? "th")}`;
}

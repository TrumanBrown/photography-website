#!/usr/bin/env node
/**
 * Builds Top ten's lists from scripts/top-ten-lists.json, which is written and
 * edited by hand (docs/hobbies.md says where each number came from).
 *
 *   npm run build:top-ten             writes src/lib/hobbies/top-ten.json
 *   npm run build:top-ten -- --sheet  prints every list as it'll be shown
 *   npm run build:top-ten -- --deal   works the days' order out from scratch
 *
 * The days keep the order they have, and new lists go on the end, so no day
 * that's been played changes. --deal is only for before anyone has played.
 *
 * A list in that file:
 *   id, topic, title   what it is, and the kind of thing it's about
 *   ask                the whole question, for screen readers and the card
 *   measure, unit      what the number is, and how to write it (`say` below)
 *   date, source, url  when the numbers are from, and where to check them
 *   pool               "country" or "state": items are codes, and any country
 *                      or state can be guessed. Without it the items are names,
 *                      and only the names here can be
 *   items              { n, v, a }: name, value, what else people type. Ranked,
 *                      past the tenth, so a near miss can say where it came
 *   notes              answers it would be fair to try and that don't count,
 *                      with why. Naming one costs nothing
 *   foot               one line on what's counted
 *   tie                two in the ten have the same number, and the foot says so
 *   by                 the last day it should be played by, for a list that dates
 *
 * It stops on anything that would make a round unfair: fewer than ten, a tie
 * for tenth place, a name two answers share, a list with no source or date.
 *
 * Output (committed; Prettier skips it): the lists, the names for the pools,
 * and which list each day plays.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seeded } from "./borders-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const OUT = join(root, "src/lib/hobbies/top-ten.json");
/** List 1's day (TOP_TEN.since in top-ten-core.ts). */
const SINCE = "2026-12-29";
/** The first week, picked by hand. */
const FIRST = [
  "fast-food",
  "us-birds",
  "movies",
  "coffee",
  "dogs",
  "mountains",
  "broadway",
];

const lists = read("scripts/top-ten-lists.json");
const POOLS = {
  country: read("src/lib/hobbies/good-neighbors.json").names,
  state: read("src/lib/hobbies/state-lines.json").names,
};
const problems = [];
const bad = (list, text) => problems.push(`${list.id}: ${text}`);

/* ----------------------------------------------------------- the numbers */

const commas = (v) => Math.round(v).toLocaleString("en-US");
/** 1463865525 at 3 figures is "1.46 billion". */
function big(v, figures) {
  const [size, word] =
    v >= 1e12
      ? [1e12, " trillion"]
      : v >= 1e9
        ? [1e9, " billion"]
        : v >= 1e6
          ? [1e6, " million"]
          : [1, ""];
  if (size === 1) return commas(v);
  return `${Number((v / size).toPrecision(figures))}${word}`;
}
const share = (v, figures) =>
  v >= 10 && figures <= 3
    ? `${Math.round(v)}%`
    : `${Number(v.toPrecision(Math.max(1, figures - 1)))}%`;

/** A value as it's written on the board, to `figures` figures. */
function say(v, unit, figures = 3) {
  switch (unit) {
    case "usd":
    case "usd-each":
      return `$${big(v, figures)}`;
    case "million":
      return `${Number(v.toPrecision(Math.max(3, figures)))} million`;
    case "sqmi":
    case "sqmi-small":
      return `${v < 10 ? Number(v.toPrecision(2)) : v < 1e6 ? commas(Number(v.toPrecision(figures))) : big(v, figures)} sq mi`;
    case "sqmi-each":
      return `${Number(v.toPrecision(figures))} acres each`;
    case "acres":
      return `${big(v, figures)} acres`;
    case "miles":
      return `${commas(v)} miles`;
    case "miles-wide":
      return `${commas(Number(v.toPrecision(figures + 1)))} miles`;
    case "feet":
      return `${commas(v)} ft`;
    case "share":
    case "percent":
      return share(v, figures);
    case "grown":
      return `${v.toFixed(1)}%`;
    case "per-sqmi":
      return commas(v);
    case "rank":
      return "";
    default:
      return big(v, figures);
  }
}
/** Enough figures that no two next to each other read the same. */
function written(values, unit) {
  const most = unit === "share" ? 4 : 5;
  for (let figures = 3; ; figures++) {
    const out = values.map((v) => say(v, unit, figures));
    if (new Set(out).size === out.length || figures === most) return out;
  }
}

/* ------------------------------------------------------------- the lists */

/** As top-ten-core.ts reads what's typed: letters and numbers, nothing else. */
const plain = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "");

const ids = new Set();
const out = lists.map((list) => {
  if (ids.has(list.id)) bad(list, "that id is used twice");
  ids.add(list.id);
  for (const key of ["topic", "title", "ask", "unit", "date", "source", "url"])
    if (!list[key]) bad(list, `no ${key}`);
  if (list.unit !== "rank" && !list.measure) bad(list, "no measure");
  if (!/^https:\/\//.test(list.url ?? "")) bad(list, "its source has no link");
  if (!/\?$/.test(list.ask ?? "")) bad(list, "ask isn't a question");
  if (/[\u2013\u2014\u2018\u2019;]/.test(JSON.stringify(list)))
    bad(list, "a curly quote, a long dash or a semicolon");
  if ((list.title ?? "").length > 52)
    bad(list, `a title of ${list.title.length} letters won't fit a phone`);

  const items = list.items;
  if (items.length < 10) bad(list, `only ${items.length} items`);
  const small = list.unit.endsWith("-small");
  const ranked = list.unit === "rank";
  for (let i = 1; !ranked && i < items.length; i++) {
    const gap = (items[i - 1].v - items[i].v) * (small ? -1 : 1);
    if (gap < 0) bad(list, `${items[i].n} is out of order`);
    if (gap === 0 && i === 10) bad(list, `a tie for tenth, ${items[i].n}`);
    if (gap === 0 && i < 10 && !list.tie) bad(list, `a tie, ${items[i].n}`);
  }

  const pool = list.pool && POOLS[list.pool];
  if (list.pool && !pool) bad(list, `no pool called ${list.pool}`);
  if (pool)
    for (const { n } of items)
      if (!pool.some((x) => x.c === n)) bad(list, `${n} isn't a ${list.pool}`);
  // Every name leads to one answer.
  const typed = new Map();
  const claim = (name, who) => {
    const key = plain(name);
    if (!key) return bad(list, `${name} has nothing to type`);
    const had = typed.get(key);
    if (had && had !== who) bad(list, `"${name}" is both ${had} and ${who}`);
    typed.set(key, who);
  };
  if (!pool) {
    for (const it of items)
      for (const name of [it.n, ...(it.a ?? [])]) claim(name, it.n);
    for (const name of Object.keys(list.notes ?? {})) claim(name, name);
  } else
    for (const c of Object.keys(list.notes ?? {}))
      if (!pool.some((x) => x.c === c)) bad(list, `a note on ${c}`);

  const top = items.slice(0, 10);
  const text = ranked
    ? []
    : written(
        top.map((x) => x.v),
        list.unit,
      );
  const most = Math.max(...top.map((x) => x.v ?? 0));
  const row = (it, i) => ({
    n: it.n,
    ...(it.a?.length ? { a: it.a } : {}),
    // The bar's length, in thousandths of the longest one's.
    ...(ranked
      ? {}
      : { s: text[i], w: Math.max(4, Math.round((it.v / most) * 1000)) }),
  });
  return {
    id: list.id,
    title: list.title,
    ask: list.ask,
    ...(list.measure ? { measure: list.measure } : {}),
    date: list.date,
    source: list.source,
    url: list.url,
    ...(list.pool ? { pool: list.pool } : {}),
    ...(list.foot ? { foot: list.foot } : {}),
    ...(list.notes ? { notes: list.notes } : {}),
    top: top.map(row),
    // Past the tenth only the order matters.
    rest: items
      .slice(10)
      .map((it) => (it.a?.length ? { n: it.n, a: it.a } : { n: it.n })),
  };
});

/* -------------------------------------------------------------- the days */

/** Lists alike enough that a week apart is too close. */
const KIN = [
  /^(fast-food|burgers|stores|companies)/,
  /^(movies|animated)/,
  /(birds|mammals|reptiles|amphibians)$/,
  /^(people|economies|states-people|states-fewest|states-growth|states-dense)/,
  /^(land|smallest|emptiest|states-land|forest)/,
  /(cities|airports)$/,
  /^(mountains|wa-peaks|states-high|buildings)$/,
  /^(coastlines|states-coast|islands|rivers|lakes)$/,
  /^(boys|girls|surnames)$/,
  /^(oil|nuclear|hydro|wind)$/,
  /^(letters|words|languages)$/,
  /^(home-runs|nba-points|nfl-passing|stadiums|olympics)$/,
];
const kinOf = (id) => KIN.findIndex((re) => re.test(id));
const day = (iso) => Date.parse(`${iso}T00:00:00Z`) / 864e5;

/** The days as they are, unless --deal says to start again. */
const kept = (() => {
  if (process.argv.includes("--deal") || !existsSync(OUT)) return FIRST;
  const { lists: old, daily } = JSON.parse(readFileSync(OUT, "utf8"));
  return daily.map((i) => old[i].id).filter((id) => ids.has(id));
})();

/** The order the days play them in, with alike lists kept apart. */
function daysFor(seed) {
  const rand = seeded(seed);
  const left = new Set(lists);
  const order = kept.map((id) => lists.find((l) => l.id === id));
  for (const l of order) left.delete(l);
  let cost = 0;
  while (left.size) {
    const at = order.length;
    const topics = {};
    for (const l of left) topics[l.topic] = (topics[l.topic] ?? 0) + 1;
    let best = null;
    for (const l of left) {
      const back = (test) => {
        for (let i = 1; i <= at; i++) if (test(order[at - i])) return i;
        return 99;
      };
      const kin = kinOf(l.id);
      let price = rand() * 3 - (6 * topics[l.topic]) / left.size;
      if (back((x) => x.topic === l.topic) < 2) price += 12;
      if (l.pool && back((x) => x.pool === l.pool) < 2) price += 14;
      if (kin >= 0) {
        const gap = back((x) => kinOf(x.id) === kin);
        if (gap < 7) price += 5 * (7 - gap);
      }
      if (l.by) {
        const room = day(l.by) - day(SINCE) - at;
        if (room < 0) price += 40;
        else if (room < 14) price -= 14 - room;
      }
      if (!best || price < best.price) best = { l, price };
    }
    cost += Math.max(0, best.price);
    order.push(best.l);
    left.delete(best.l);
  }
  return { order, cost };
}
let plan = null;
for (let seed = 1; seed <= 200; seed++) {
  const next = daysFor(seed);
  if (!plan || next.cost < plan.cost) plan = next;
}
for (const [i, l] of plan.order.entries())
  if (l.by && day(SINCE) + i > day(l.by)) bad(l, "it comes up after its date");

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const slim = ({ c, n, s, a }) => ({
  c,
  n,
  ...(s ? { s } : {}),
  ...(a ? { a } : {}),
});
const built = {
  pools: { country: POOLS.country.map(slim), state: POOLS.state.map(slim) },
  lists: out,
  daily: plan.order.map((l) => lists.indexOf(l)),
};
writeFileSync(
  OUT,
  `${JSON.stringify(built)
    .replace(/(\{"id":)/g, "\n$1")
    .replace(/("lists":|"daily":)/g, "\n$1")}\n`,
);
console.log(
  `${out.length} lists, ${(JSON.stringify(built).length / 1024).toFixed(0)} KB`,
);
if (process.argv.includes("--sheet"))
  for (const [i, l] of plan.order.entries()) {
    const o = out[lists.indexOf(l)];
    const name = (n) => (l.pool ? POOLS[l.pool].find((x) => x.c === n).n : n);
    console.log(
      `\n${i + 1}. ${o.title}  [${o.measure ?? "no number"}, ${o.date}, ${o.source}]${o.foot ? `\n   ${o.foot}` : ""}\n   ${o.top.map((x, k) => `${k + 1} ${name(x.n)}${x.s ? ` ${x.s}` : ""}`).join(", ")}`,
    );
  }

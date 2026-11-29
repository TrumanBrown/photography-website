/**
 * Downstream's cached, polite fetching (scripts/build-downstream.mjs).
 *
 * Every response is kept on disk under ~/.cache/puzzles/downstream/ (or
 * $DOWNSTREAM_CACHE), outside the repo, so a rebuild is offline and survives
 * a fresh checkout. Requests go one at a time with a pause, a descriptive
 * User-Agent and a widening retry.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";

export const CACHE =
  process.env.DOWNSTREAM_CACHE ??
  join(homedir(), ".cache", "puzzles", "downstream");
mkdirSync(CACHE, { recursive: true });

export const UA =
  "trumanbrown.com Downstream puzzle builder (https://trumanbrown.com/hobbies/downstream/)";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const keyOf = (s) => createHash("sha1").update(s).digest("hex").slice(0, 20);

/** Counts what came from the network this run, for the build log. */
export const fetched = { n: 0 };

// api.water.usgs.gov (the NLDI and the geoserver, behind api.data.gov) allows
// 3,600 requests an hour from an address without a key, and answers 429 with
// a Retry-After once they're spent. Its count runs ahead of ours (a second a
// request still met a ten-minute 429), so requests there share one slot 1.3
// seconds apart. Other hosts get a short pause.
const GAP = {
  "api.water.usgs.gov": 1300,
  "hydro.nationalmap.gov": 120,
  "elevation.nationalmap.gov": 150,
  "en.wikipedia.org": 100,
};
// Each request books the next slot on its host, so requests made side by
// side still keep the gap.
const nextAt = new Map();
async function pace(url) {
  const host = new URL(url).host;
  const gap = GAP[host] ?? 350;
  const now = Date.now();
  const at = Math.max(now, nextAt.get(host) ?? 0);
  nextAt.set(host, at + gap);
  if (at > now) await sleep(at - now);
}

async function attempt(url, init, file, json, tries = 7) {
  let pause = 1500;
  for (let i = 0; i < tries; i++) {
    await pace(url);
    try {
      const res = await fetch(url, {
        ...init,
        headers: { "User-Agent": UA, ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(180_000),
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (json) JSON.parse(buf.toString());
        writeFileSync(file, buf);
        fetched.n++;
        if (process.env.DOWNSTREAM_DEBUG)
          console.log(
            `  fetched ${(buf.length / 1024).toFixed(0)} KB ${url.slice(0, 110)}`,
          );
        return json ? JSON.parse(buf.toString()) : buf;
      }
      // Over the hour's allowance: wait it out rather than give up.
      // api.data.gov's count differs from one of its servers to the next: a
      // 429 asking for a 37-minute wait came while a fresh connection had
      // 2,600 requests left. So try again in half a minute (the idle
      // connection closes and the next one may land elsewhere), however long
      // the Retry-After.
      if (res.status === 429) {
        const after = Number(res.headers.get("retry-after")) || 60;
        const wait = Math.min(after, 30 + Math.random() * 15);
        console.warn(
          `  429 ${url.slice(0, 100)} (Retry-After ${after} s), trying again in ${wait.toFixed(0)} s`,
        );
        await sleep(wait * 1000);
        i = Math.min(i, tries - 2);
        continue;
      }
      // A 4xx other than a rate limit won't change on a retry, unless it's
      // the NLDI's process reporting its own time-out.
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        const body = (await res.text()).slice(0, 200);
        if (/timed out/i.test(body) && i < tries - 1) {
          console.warn(
            `  ${res.status} timed out at ${url.slice(0, 100)}, retrying`,
          );
          await sleep(pause);
          pause *= 2;
          continue;
        }
        writeFileSync(join(CACHE, "last-4xx.txt"), url);
        const err = new Error(
          `${res.status} (${url.length} chars) ${url.slice(0, 160)}: ${body}`,
        );
        err.status = res.status;
        throw err;
      }
      console.warn(`  ${res.status} ${url.slice(0, 140)}, retrying`);
    } catch (err) {
      if (err.status) throw err;
      console.warn(`  ${err.message} ${url.slice(0, 140)}, retrying`);
    }
    await sleep(pause);
    pause *= 2;
  }
  throw new Error("failed " + url);
}

/** A cached GET. */
export async function get(url, { json = true, tries = 7 } = {}) {
  const file = join(CACHE, keyOf(url) + (json ? ".json" : ".bin"));
  if (existsSync(file)) {
    const buf = readFileSync(file);
    return json ? JSON.parse(buf.toString()) : buf;
  }
  return attempt(url, {}, file, json, tries);
}

/** A cached form POST, for queries too long for a URL. */
export async function getPost(url, body) {
  const file = join(CACHE, keyOf(url + "?" + body.toString()) + ".json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  return attempt(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    },
    file,
    true,
  );
}

/** A cached JSON POST (the NLDI's processes). */
export async function postJson(url, payload) {
  const text = JSON.stringify(payload);
  const file = join(CACHE, keyOf(url + "#" + text) + ".json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  return attempt(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: text,
    },
    file,
    true,
  );
}

/** Whether a GET is already on disk. */
export const cached = (url, json = true) =>
  existsSync(join(CACHE, keyOf(url) + (json ? ".json" : ".bin")));

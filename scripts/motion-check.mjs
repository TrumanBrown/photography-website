#!/usr/bin/env node
/**
 * Does it move smoothly? Loads a page, and optionally presses something on
 * it, in Brave, Edge or Chrome with the machine's own GPU, records a trace,
 * and reports the longest gap between frames the browser put on screen while
 * something was moving, what held those frames up, and whether that's within
 * the budget in the site-motion skill.
 *
 * WSL has no GPU, so from WSL this runs itself with Windows' node.exe and a
 * Windows browser. playwright-core is installed once under
 * %LOCALAPPDATA%\motion-check, never in this repo. Serve the build first
 * (npm run build, then npx astro preview --port 4418 --host 127.0.0.1) or
 * point it at the live site.
 *
 *   node scripts/motion-check.mjs http://127.0.0.1:4418/
 *   node scripts/motion-check.mjs http://127.0.0.1:4418/ --click '[data-key="about"]'
 *   node scripts/motion-check.mjs http://127.0.0.1:4418/hobbies/ \
 *     --click 'a[href="/hobbies/hiking/"]' --hover --all-moving
 *
 * Options
 *   --browser brave|edge|chrome  default: the first one installed
 *   --exe <path>                 any other Chromium browser
 *   --size desk|phone|desk,phone default: both (1536x864 @1.25, 390x664 @3)
 *   --cpu 4                      slow the CPU down four times
 *   --warm                       load the page once first, as a visitor coming back
 *   --runs 3                     repeat each size
 *   --click <css> [--hover]      press this after the page settles, and watch what it starts
 *   --settle <ms>                wait before the press (default 3500)
 *   --watch <ms>                 how long to watch (default 3000)
 *   --moving <css>               also count it as motion while this shows (a canvas
 *                                moved by script, like the title screen's eagle:
 *                                --moving .t-bird)
 *   --save <file.json>           keep the trace, to open in DevTools' Performance panel
 *   --headed                     open a real window instead of running headless, to
 *                                rule out a headless-only result (it shows on screen)
 *   --all-moving                 count the whole watch as motion. Canvas and worker
 *                                animations (the hobby scenes, the globe) aren't
 *                                visible to document.getAnimations()
 *
 * Budget: while something moves, no gap over 34 ms between frames on screen
 * (two frames at 60 Hz), at desktop and phone sizes; with --cpu 4, none over
 * 50 ms. The one gap in which a page gives way to the next is reported as the
 * page change, with its own budget: 150 ms, 250 ms with --cpu 4. It exits 1
 * when a run is over budget.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PLAYWRIGHT = "1.57.0";

function options(argv) {
  const o = {
    url: "",
    browser: "",
    exe: "",
    size: "desk,phone",
    cpu: 1,
    warm: false,
    runs: 1,
    click: "",
    hover: false,
    settle: 3500,
    watch: 3000,
    allMoving: false,
    moving: "",
    save: "",
    headed: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--browser") o.browser = next();
    else if (a === "--exe") o.exe = next();
    else if (a === "--size") o.size = next();
    else if (a === "--cpu") o.cpu = Number(next());
    else if (a === "--warm") o.warm = true;
    else if (a === "--runs") o.runs = Number(next());
    else if (a === "--click") o.click = next();
    else if (a === "--hover") o.hover = true;
    else if (a === "--settle") o.settle = Number(next());
    else if (a === "--watch") o.watch = Number(next());
    else if (a === "--all-moving") o.allMoving = true;
    else if (a === "--moving") o.moving = next();
    else if (a === "--save") o.save = next();
    else if (a === "--headed") o.headed = true;
    else if (!a.startsWith("--")) o.url = a;
    else throw new Error(`Unknown option ${a}`);
  }
  if (!o.url) throw new Error("Give the page's address.");
  return o;
}

const inWsl =
  process.platform === "linux" &&
  existsSync("/proc/version") &&
  /microsoft/i.test(readFileSync("/proc/version", "utf8"));

/** From WSL: copy this file to Windows and run it there. */
function relay() {
  const local = execFileSync("cmd.exe", ["/c", "echo %LOCALAPPDATA%"], {
    cwd: "/mnt/c",
    encoding: "utf8",
  }).trim();
  const winDir = `${local}\\motion-check`;
  const dir = execFileSync("wslpath", ["-u", winDir], {
    encoding: "utf8",
  }).trim();
  mkdirSync(dir, { recursive: true });
  const installed = join(
    dir,
    "node_modules",
    "playwright-core",
    "package.json",
  );
  if (
    !existsSync(installed) ||
    JSON.parse(readFileSync(installed, "utf8")).version !== PLAYWRIGHT
  ) {
    console.log(
      `Installing playwright-core ${PLAYWRIGHT} in ${winDir} (once).`,
    );
    writeFileSync(join(dir, "package.json"), '{ "private": true }\n');
    const r = spawnSync(
      "cmd.exe",
      ["/c", `npm install playwright-core@${PLAYWRIGHT} --no-audit --no-fund`],
      { cwd: dir, stdio: "inherit" },
    );
    if (r.status) return r.status;
  }
  copyFileSync(fileURLToPath(import.meta.url), join(dir, "motion-check.mjs"));
  // A trace to keep is written by Windows, so its path becomes a Windows one.
  const args = process.argv.slice(2).map((a, i, all) => {
    if (all[i - 1] !== "--save") return a;
    const at = resolve(a);
    mkdirSync(dirname(at), { recursive: true });
    const where = execFileSync("wslpath", ["-w", dirname(at)], {
      encoding: "utf8",
    }).trim();
    return `${where}\\${basename(at)}`;
  });
  const node = ["/mnt/c/Program Files/nodejs/node.exe"].find(existsSync);
  if (!node) {
    console.error("Node.js for Windows isn't installed (nodejs.org).");
    return 1;
  }
  const r = spawnSync(node, [`${winDir}\\motion-check.mjs`, ...args], {
    cwd: dir,
    stdio: "inherit",
  });
  return r.status ?? 1;
}

function browserExe(o) {
  if (o.exe) return o.exe;
  if (process.platform !== "win32") return "";
  const P = process.env.ProgramFiles;
  const X = process.env["ProgramFiles(x86)"];
  const L = process.env.LOCALAPPDATA;
  const known = {
    brave: [
      `${P}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
      `${L}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
    ],
    edge: [
      `${X}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${P}\\Microsoft\\Edge\\Application\\msedge.exe`,
    ],
    chrome: [
      `${P}\\Google\\Chrome\\Application\\chrome.exe`,
      `${L}\\Google\\Chrome\\Application\\chrome.exe`,
    ],
  };
  const names = o.browser ? [o.browser] : Object.keys(known);
  for (const n of names) {
    const hit = (known[n] ?? []).find(existsSync);
    if (hit) return hit;
  }
  throw new Error(`No ${o.browser || "Brave, Edge or Chrome"} found.`);
}

/* Runs in the page from its first script on: marks, in the trace, when
   CSS or Web Animations start and stop moving something a visitor can see.
   Hidden elements, and anything marked data-rehearsal (drawn nearly
   transparent only to warm the GPU), don't count. */
const probe = (watch, all) => `(() => {
  const watched = ${JSON.stringify(watch)};
  const all = ${all ? "true" : "false"};
  let moving = false;
  const set = (m, what) => {
    if (m === moving) return;
    moving = m;
    performance.mark(m ? "mc:move:1 " + what : "mc:move:0");
  };
  const name = (el) =>
    el.tagName.toLowerCase() +
    (el.id ? "#" + el.id : "") +
    [...el.classList].slice(0, 2).map((c) => "." + c).join("");
  performance.mark("mc:nav");
  // Showing, and at least partly on screen: a browser presents no new frames
  // while nothing on screen changes, so an offscreen mover would read as a stall.
  // A --moving element must also not be fully transparent (a canvas waiting
  // for its first frame); an animation may be fading its own target in.
  const shows = (el, opacity = false) => {
    if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true, opacityProperty: opacity })) return false;
    const r = el.getBoundingClientRect();
    return r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  };
  const live = (a) => {
    if (a.playState !== "running" || !a.effect) return false;
    const t = a.effect.getComputedTiming();
    if (!(t.activeDuration > 0) || t.progress === null) return false;
    const el = a.effect.target;
    return Boolean(el && el.isConnected && !el.closest("[data-rehearsal]") && shows(el, !fades(a)));
  };
  // An animation that fades its own element in counts from its first frame;
  // anything else (a spinner in a box still at opacity 0) only once it shows.
  const fades = (a) => {
    if (a.transitionProperty) return a.transitionProperty === "opacity";
    try {
      return a.effect.getKeyframes().some((k) => "opacity" in k);
    } catch (e) {
      return false;
    }
  };

  const tick = () => {
    if (all) return;
    try {
      const a = document.getAnimations().find(live);
      const w = a || watched === "" ? null : [...document.querySelectorAll(watched)].find((el) => shows(el, true));
      set(Boolean(a || w), a ? name(a.effect.target) + " " + (a.animationName || a.transitionProperty || "animate()") : w ? name(w) : "");
    } catch (e) {}
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  addEventListener("pagehide", () => set(false, ""));
  addEventListener("pointerdown", () => performance.mark("mc:press"), { capture: true, once: true });
})();`;

const CATEGORIES = [
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "disabled-by-default-devtools.timeline.frame",
  "toplevel",
  "blink",
  "blink.user_timing",
  "cc",
  "gpu",
  "viz",
  "benchmark",
  "v8.execute",
  "loading",
];

const SIZES = {
  desk: { viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25 },
  phone: {
    viewport: { width: 390, height: 664 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
};

const GENERIC =
  /RunTask|ThreadController|Scheduler::|MessageLoop|Receive mojo|SequenceManager|TaskQueue|BeginMainFrame$|UpdateLifecycle|AsyncTask|ExecuteFrameCallbacks|serviceScripted|Blink.Animate|FireAnimationFrame|RunMicrotasks|MicrotaskCheckpoint|v8.callFunction|GPUTask|ExecuteDeferredRequest|CommandBuffer|PutChanged|OnAsyncFlush|RendererRasterWorker|SimpleWatcher|IOHandler/;

/** Where the time went inside a long task, by the biggest named pieces. */
function inside(task, onThread) {
  const by = new Map();
  for (const e of onThread) {
    if (e === task || e.ts < task.ts || e.ts + e.dur > task.ts + task.dur)
      continue;
    let n = e.name;
    const d = e.args?.data;
    if (d?.functionName) n += ` ${d.functionName}`;
    if (d?.url) n += ` ${String(d.url).split("/").pop().slice(0, 40)}`;
    if (GENERIC.test(n)) continue;
    by.set(n, (by.get(n) ?? 0) + e.dur);
  }
  return [...by]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([n, d]) => `${n} ${Math.round(d / 1000)}`)
    .join("; ");
}

function analyse(events, o, startName) {
  const thread = new Map();
  for (const e of events)
    if (e.ph === "M" && e.name === "thread_name")
      thread.set(`${e.pid}:${e.tid}`, e.args.name);
  const marks = [];
  const seen = new Set();
  for (const e of events) {
    if (typeof e.name !== "string" || !e.name.startsWith("mc:") || e.ph === "M")
      continue;
    const key = `${e.name}@${Math.round(e.ts / 100)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    marks.push(e);
  }
  marks.sort((a, b) => a.ts - b.ts);
  let start = marks.find((m) => m.name === startName);
  // A press is watched from the moment the pointer went down, not from when
  // the script asked for it (the mouse first travels to the target).
  if (start && startName === "mc:act") {
    const press = marks.find((m) => m.name === "mc:press" && m.ts >= start.ts);
    if (press) start = press;
  }
  if (!start && startName === "mc:nav") {
    // A new renderer can start before the trace reaches it (seen with --cpu 4),
    // losing the page's first mark: start at its main thread's first event.
    const pids = new Set(marks.map((m) => m.pid));
    let first = Infinity;
    for (const e of events)
      if (
        pids.has(e.pid) &&
        e.ph === "X" &&
        thread.get(`${e.pid}:${e.tid}`) === "CrRendererMain" &&
        e.ts < first
      )
        first = e.ts;
    if (first < Infinity) start = { ts: first };
  }
  if (!start) return { error: `no ${startName} mark in the trace` };
  const t0 = start.ts;
  const t1 = t0 + o.watch * 1000;
  const ms = (us) => Math.round(us / 1000);
  const at = (ts) => ((ts - t0) / 1e6).toFixed(2);

  // Motion: from the page's own marks, or the whole watch.
  const spans = [];
  if (o.allMoving) spans.push([t0, t1]);
  else {
    let open = null;
    let what = "";
    for (const m of marks) {
      if (m.ts < t0 || m.ts > t1) continue;
      if (m.name.startsWith("mc:move:1") && open === null) {
        open = m.ts;
        what = m.name.slice(10);
      }
      if (m.name === "mc:move:0" && open !== null) {
        spans.push([open, m.ts, what]);
        open = null;
      }
    }
    const before = marks.filter(
      (m) => m.ts < t0 && m.name.startsWith("mc:move"),
    );
    if (
      before.at(-1)?.name.startsWith("mc:move:1") &&
      !spans.length &&
      open === null
    ) {
      open = t0;
      what = before.at(-1).name.slice(10);
    }
    if (open !== null) spans.push([open, t1, what]);
  }

  // Frames on screen: each draw the display compositor swaps out.
  const shown = events
    .filter((e) => e.ph === "X" && e.name === "Display::DrawAndSwap")
    .map((e) => e.ts + e.dur)
    .sort((a, b) => a - b);
  const budget = o.cpu > 1 ? 50 : 34;
  // The gap in which one document gives way to the next can't be closed: the
  // new page has to exist before it can show. It gets its own budget, and a
  // page change should hold still across it (the hobby scenes do).
  const changeBudget = o.cpu > 1 ? 250 : 150;
  // From the old page's last frame to the first frame after the new page's
  // first commit: frames in between still show the old page.
  const commits = events
    .filter(
      (e) =>
        e.ph === "X" &&
        e.name === "Commit" &&
        thread.get(`${e.pid}:${e.tid}`) === "CrRendererMain",
    )
    .map((e) => e.ts + e.dur)
    .sort((a, b) => a - b);
  const changeSpans = marks
    .filter((m) => m.name === "mc:nav")
    .map((m) => {
      const commit = commits.find((t) => t > m.ts) ?? m.ts;
      const before = shown.filter((t) => t <= m.ts).at(-1) ?? m.ts;
      const after = shown.find((t) => t > commit) ?? commit;
      return [before, after];
    });
  let worst = 0;
  let worstChange = 0;
  const lines = [];
  for (const [a, b, what] of spans) {
    const pts = [a, ...shown.filter((t) => t > a && t <= b)];
    let w = 0;
    let wAt = a;
    const over = [];
    const changes = [];
    for (let i = 1; i < pts.length; i++) {
      const g = pts[i] - pts[i - 1];
      const change = changeSpans.find(
        ([x, y]) => pts[i - 1] >= x && pts[i] <= y,
      );
      if (change) {
        if (pts[i] === change[1]) {
          worstChange = Math.max(worstChange, change[1] - change[0]);
          changes.push(`${at(change[0])} s +${ms(change[1] - change[0])}`);
        }
        continue;
      }
      if (g > w) {
        w = g;
        wAt = pts[i - 1];
      }
      if (g > budget * 1000) over.push(`${at(pts[i - 1])} s +${ms(g)}`);
    }
    worst = Math.max(worst, w);
    lines.push(
      `  moving ${at(a)}-${at(b)} s${what ? ` (${what})` : ""}: ${pts.length - 1} frames, longest gap ${ms(w)} ms at ${at(wAt)} s` +
        (changes.length ? `; page change ${changes.join(", ")}` : "") +
        (over.length
          ? `; over ${budget} ms: ${over.slice(0, 6).join(", ")}`
          : ""),
    );
  }
  if (!spans.length)
    lines.push(
      "  nothing moved (try --all-moving for canvas or worker animation)",
    );

  // What held frames up: long tasks on the page and on the GPU.
  const pagePids = new Set(marks.map((m) => m.pid));
  const byThread = new Map();
  for (const e of events) {
    if (e.ph !== "X" || e.dur == null) continue;
    const k = `${e.pid}:${e.tid}`;
    if (!byThread.has(k)) byThread.set(k, []);
    byThread.get(k).push(e);
  }
  const longs = [];
  for (const [k, list] of byThread) {
    const name = thread.get(k);
    const page =
      name === "CrRendererMain" && pagePids.has(Number(k.split(":")[0]));
    const gpu = name === "CrGpuMain";
    if (!page && !gpu) continue;
    for (const e of list) {
      if (e.name !== "ThreadControllerImpl::RunTask" || e.dur < 40000) continue;
      if (e.ts + e.dur < t0 || e.ts > t1) continue;
      longs.push(
        `  ${gpu ? "GPU " : "page"} ${at(e.ts)} s ${ms(e.dur)} ms: ${inside(e, list)}`,
      );
    }
  }
  const compile = events
    .filter(
      (e) =>
        e.ph === "X" &&
        e.name === "ANGLEPlatformImpl::RunWorkerTask" &&
        e.ts >= t0 &&
        e.ts <= t1,
    )
    .reduce((s, e) => s + e.dur, 0);
  return {
    worst: ms(worst),
    budget,
    change: ms(worstChange),
    changeBudget,
    moved: spans.length > 0,
    lines,
    longs: longs.sort(),
    compile: ms(compile),
    frames: shown.length,
  };
}

/**
 * Playwright starts Chromium with the back/forward cache, RenderDocument and
 * paint holding switched off, which changes how one page hands over to the
 * next: the old and new pages then share a compositor, and after a
 * cross-document view transition Chromium holds the new page's frames until a
 * 300 ms timer runs out (crbug.com/537790296). Visitors' browsers have all
 * three on, so turn them back on, or every page change reads 300 ms slow.
 */
function launchArgs(require) {
  let defaults = [];
  try {
    const dir = dirname(require.resolve("playwright-core/package.json"));
    ({ chromiumSwitches: defaults } = require(
      join(dir, "lib/server/chromium/chromiumSwitches.js"),
    ));
    defaults = defaults(false, undefined, false);
  } catch {
    defaults = [];
  }
  const off = defaults.find((a) => a.startsWith("--disable-features="));
  const keepOn = new Set(["RenderDocument", "PaintHolding"]);
  const features = off
    ? off
        .slice("--disable-features=".length)
        .split(",")
        .filter((f) => !keepOn.has(f))
    : [];
  return {
    ignore: ["--disable-back-forward-cache", off].filter(Boolean),
    args: features.length ? [`--disable-features=${features.join(",")}`] : [],
  };
}

async function measure(o, size, chromium, exe, launch) {
  const browser = await chromium.launch({
    executablePath: exe || undefined,
    headless: !o.headed,
    ignoreDefaultArgs: launch.ignore,
    args: [...(o.headed ? [] : ["--headless=new"]), ...launch.args],
  });
  try {
    const ctx = await browser.newContext(SIZES[size]);
    await ctx.addInitScript({ content: probe(o.moving, o.allMoving) });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const cdp = await ctx.newCDPSession(page);
    if (o.warm) {
      await page.goto(o.url, { waitUntil: "load" });
      await page.waitForTimeout(3000);
      await page.goto("about:blank");
    } else {
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    }
    if (o.cpu > 1)
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: o.cpu });
    const events = [];
    cdp.on("Tracing.dataCollected", (d) => events.push(...d.value));
    const done = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
    const trace = () =>
      cdp.send("Tracing.start", {
        transferMode: "ReportEvents",
        traceConfig: { includedCategories: CATEGORIES },
      });
    let startName = "mc:nav";
    if (!o.click) {
      await trace();
      await page.goto(o.url, { waitUntil: "commit" });
      await page.waitForTimeout(o.watch + 500);
    } else {
      await page.goto(o.url, { waitUntil: "load" });
      await page.waitForTimeout(o.settle);
      const target = page.locator(o.click).first();
      if (o.hover) {
        await target.hover();
        await page.waitForTimeout(700);
      }
      await trace();
      await page.waitForTimeout(200);
      startName = "mc:act";
      await page.evaluate(() => performance.mark("mc:act"));
      await target.click({ noWaitAfter: true });
      await page.waitForTimeout(o.watch + 500);
    }
    await cdp.send("Tracing.end");
    await done;
    if (o.save) writeFileSync(o.save, JSON.stringify({ traceEvents: events }));
    return { ...analyse(events, o, startName), errors };
  } finally {
    await browser.close();
  }
}

async function main() {
  const o = options(process.argv.slice(2));
  const require = createRequire(import.meta.url);
  let chromium;
  try {
    ({ chromium } = require("playwright-core"));
  } catch {
    console.error(
      "playwright-core isn't installed here. From WSL this script installs it on the Windows side by itself; elsewhere run npm i --no-save playwright-core and pass --exe <browser>.",
    );
    return 1;
  }
  const exe = browserExe(o);
  const launch = launchArgs(require);
  const label = exe ? exe.split("\\").pop().replace(".exe", "") : "chromium";
  let failed = false;
  for (const size of o.size.split(",")) {
    for (let run = 1; run <= o.runs; run++) {
      const r = await measure(o, size, chromium, exe, launch);
      const s = SIZES[size];
      console.log(
        `${label} ${size} ${s.viewport.width}x${s.viewport.height} @${s.deviceScaleFactor}, ${o.warm ? "warm" : "cold"}, CPU ${o.cpu}x${o.click ? `, press ${o.click}` : ""}${o.runs > 1 ? `, run ${run}` : ""}`,
      );
      if (r.error) {
        console.log(`  couldn't measure: ${r.error}`);
        failed = true;
        continue;
      }
      if (!r.frames)
        console.log(
          "  no frames in the trace (is the browser drawing with a GPU?)",
        );
      for (const l of r.lines) console.log(l);
      const ok =
        !r.moved || (r.worst <= r.budget && r.change <= r.changeBudget);
      if (!ok) failed = true;
      console.log(
        `  ${ok ? "within budget" : "OVER BUDGET"}: longest gap while moving ${r.worst} ms (budget ${r.budget} ms)` +
          (r.change
            ? `, page change ${r.change} ms (budget ${r.changeBudget} ms)`
            : ""),
      );
      for (const l of r.longs.slice(0, 8)) console.log(l);
      if (r.compile)
        console.log(`  GPU shader compiling: ${r.compile} ms in all`);
      if (r.errors.length)
        console.log(`  page errors: ${r.errors.join(" | ")}`);
    }
  }
  return failed ? 1 : 0;
}

if (inWsl) process.exitCode = relay();
else
  main().then(
    (code) => (process.exitCode = code),
    (e) => {
      console.error(e.message ?? e);
      process.exitCode = 1;
    },
  );

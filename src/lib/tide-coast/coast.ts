/**
 * The coast on the tide pooling page: a pixel map of Washington's shore you
 * can tap anywhere, the tide there, and what's been logged there.
 *
 * The first tap on the whole coast can only be roughly right, a mile a pixel,
 * so it also moves in, and the next one lands where you meant. One finger
 * scrolls the page until the map is moved in, then it moves the map.
 *
 * Mounted by src/components/hobbies/TideCoast.astro.
 */
import { commas } from "../plain-format";
import { SPECIES } from "../hobbies/tidepool-species";
import { hex, type RGB } from "../hobbies/real-view";
import { prefersReducedMotion } from "../motion";
import { nameFor, readCells, seenAt, type Cell, type Coast } from "./spot";
import { curve, sunTimes, turnovers, type Turnover } from "./tides";

const BASE = "/tide-coast/v1/";
const DAY = 86400000;
const ZONE = "America/Los_Angeles";
const PX = 3;
const CLOSE = 7;
const MAX = 14;
/** Salt Creek's Tongue Point: open to everyone, and a lot has been logged there. */
const START = { lat: 48.1663, lng: -123.7015 };

/** Made the first time it's used: the coast sits below the fold. */
const fmt = (o: Intl.DateTimeFormatOptions) => {
  let made: Intl.DateTimeFormat | undefined;
  return () =>
    (made ??= new Intl.DateTimeFormat("en-US", { timeZone: ZONE, ...o }));
};
const TIME = fmt({ hour: "numeric", minute: "2-digit" });
const DATE = fmt({ weekday: "long", month: "long", day: "numeric" });
const SHORT = fmt({ weekday: "short", month: "short", day: "numeric" });
const CLOCK = fmt({
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});
const time = (ms: number) =>
  TIME()
    .format(ms)
    .replace(/\s?([AP])M/, (_, a: string) => ` ${a.toLowerCase()}m`);
const feet = (v: number) =>
  `${v < -0.05 ? "−" : ""}${Math.abs(v).toFixed(1)} ft`;
/** The Pacific midnight that a moment's day began at. */
function midnight(ms: number): number {
  const p = Object.fromEntries(
    CLOCK()
      .formatToParts(ms)
      .map((x) => [x.type, Number(x.value)]),
  );
  const back =
    ms - (p.hour * 3600 + p.minute * 60 + p.second) * 1000 - (ms % 1000);
  // The clocks change at 2 am, so that day's midnight is an hour off by the sum above.
  const h = Number(
    CLOCK()
      .formatToParts(back)
      .find((x) => x.type === "hour")!.value,
  );
  return h === 23 ? back + 3600000 : h === 1 ? back - 3600000 : back;
}

export function initTideCoast(root: HTMLElement): void {
  const io = new IntersectionObserver(
    (es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      void start(root).catch((e) => {
        console.warn("tide coast:", e);
        root.querySelector("[data-tc-count]")!.textContent =
          "The coast didn't load. Please try again.";
      });
    },
    { rootMargin: "1600px" },
  );
  io.observe(root);
}

async function start(root: HTMLElement): Promise<void> {
  const $ = <T extends HTMLElement>(n: string) =>
    root.querySelector<T>(`[data-tc-${n}]`)!;
  const get = async (f: string) => {
    const r = await fetch(BASE + f);
    if (!r.ok) throw new Error(`${f} ${r.status}`);
    return r;
  };
  const [coast, bytes] = await Promise.all([
    get("coast.json").then((r) => r.json() as Promise<Coast>),
    get("counts.bin").then((r) => r.arrayBuffer()),
  ]);
  const cells = readCells(new Uint8Array(bytes));

  /* ------------------------------------------------------------ the map */

  const map = $("map");
  const canvas = $<HTMLCanvasElement>("canvas");
  const pin = $("pin");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const KX = Math.cos((47.7 * Math.PI) / 180);
  const mid = {
    x: ((coast.box.w + coast.box.e) / 2) * KX,
    y: (coast.box.s + coast.box.n) / 2 + 0.02,
  };
  const rings = (list: number[][]) =>
    list.map((r) => {
      const out = new Float64Array(r.length);
      let [x, y] = [0, 0];
      for (let i = 0; i < r.length; i += 2) {
        x += r[i];
        y += r[i + 1];
        out[i] = (coast.box.w + x / 1e4) * KX;
        out[i + 1] = coast.box.s + y / 1e4;
      }
      return out;
    });
  const shore = rings(coast.shore);
  const beyond = rings(coast.beyond);
  /** How many kinds have been logged in each square, any month. */
  const kinds = new Map(
    [...cells].map(([k, c]) => [
      k,
      new Set(c.seen.filter((_, i) => i % 3 === 0)).size,
    ]),
  );

  let W = 1;
  let H = 1;
  /** Pixels a degree north covers with the whole coast showing. */
  let fit = 1;
  const view = { x: mid.x, y: mid.y, z: 1 };
  const sx = (x: number) => (x - view.x) * fit * view.z + W / 2;
  const sy = (y: number) => H / 2 - (y - view.y) * fit * view.z;
  const spot = { ...START };

  const LIGHT = {
    deep: "#3f83b0",
    water: "#4a8db8",
    land: "#879a69",
    land2: "#92a473",
    far: "#a9b596",
    edge: "#6d8052",
    few: "#cdbb8a",
    some: "#eecb6b",
    many: "#fff0b0",
  };
  const DARK = {
    deep: "#17324f",
    water: "#1d3c5c",
    land: "#33482f",
    land2: "#3a5035",
    far: "#28382f",
    edge: "#27391f",
    few: "#7d7351",
    some: "#c39a3c",
    many: "#f3d98a",
  };
  const inks = (o: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(o).map(([k, v]) => [k, hex(v)]),
    ) as Record<keyof typeof LIGHT, RGB>;
  let pal = inks(LIGHT);

  function draw(): void {
    ctx.clearRect(0, 0, W, H);
    // Red marks Washington and green everything else, then each pixel picks its color.
    for (const [list, c] of [
      [beyond, "#0f0"],
      [shore, "#f00"],
    ] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      for (const r of list) {
        for (let i = 0; i < r.length; i += 2) {
          if (i) ctx.lineTo(sx(r[i]), sy(r[i + 1]));
          else ctx.moveTo(sx(r[i]), sy(r[i + 1]));
        }
        ctx.closePath();
      }
      ctx.fill("evenodd");
    }
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    const kind = new Uint8Array(W * H);
    for (let i = 0; i < kind.length; i++)
      kind[i] = d[i * 4 + 3] < 128 ? 0 : d[i * 4] >= 128 ? 1 : 2;
    const scale = fit * view.z;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        let c = pal.water;
        if (kind[i] === 2) c = pal.far;
        else if (kind[i] === 1) {
          c = (x + y) % 9 < 2 ? pal.land2 : pal.land;
          if (
            (x && !kind[i - 1]) ||
            (x < W - 1 && !kind[i + 1]) ||
            (y && !kind[i - W]) ||
            (y < H - 1 && !kind[i + W])
          ) {
            const lng = ((x + 0.5 - W / 2) / scale + view.x) / KX;
            const lat = (H / 2 - y - 0.5) / scale + view.y;
            const cx = Math.floor((lng - coast.box.w) / coast.cell.x);
            const cy = Math.floor((lat - coast.box.s) / coast.cell.y);
            let n = 0;
            for (let a = -1; a <= 1; a++)
              for (let b = -1; b <= 1; b++)
                n = Math.max(n, kinds.get((cy + b) * coast.nx + cx + a) ?? 0);
            c =
              n > 45
                ? pal.many
                : n > 15
                  ? pal.some
                  : n > 2
                    ? pal.few
                    : pal.edge;
          }
        } else if ((x * 7 + y * 13) % 41 === 0) c = pal.deep;
        d[i * 4] = c[0];
        d[i * 4 + 1] = c[1];
        d[i * 4 + 2] = c[2];
        d[i * 4 + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    const [x, y] = [sx(spot.lng * KX) * PX, sy(spot.lat) * PX];
    pin.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
    pin.hidden = x < 0 || y < 0 || x > W * PX || y > H * PX;
  }
  let due = 0;
  const redraw = () => {
    due ||= requestAnimationFrame(() => {
      due = 0;
      draw();
    });
  };
  function hold(): void {
    // Never so far over that the coast leaves the frame.
    const s = 1 / (fit * view.z);
    const roomX = Math.max(
      0,
      ((coast.box.e - coast.box.w) * KX) / 2 + 0.05 - (W / 2) * s,
    );
    const roomY = Math.max(
      0,
      (coast.box.n - coast.box.s) / 2 + 0.1 - (H / 2) * s,
    );
    view.x = Math.max(mid.x - roomX, Math.min(mid.x + roomX, view.x));
    view.y = Math.max(mid.y - roomY, Math.min(mid.y + roomY, view.y));
    map.classList.toggle("is-close", view.z > 1.05);
    $<HTMLButtonElement>("out").disabled = view.z <= 1.01;
    $<HTMLButtonElement>("in").disabled = view.z >= MAX - 0.01;
  }
  let gliding = 0;
  function glide(x: number, y: number, z: number): void {
    cancelAnimationFrame(gliding);
    const from = { ...view };
    // Timed from its first drawn frame, so a slow one can't skip the start.
    let t0 = 0;
    const ms = prefersReducedMotion() ? 1 : 300;
    const go = (now: number) => {
      t0 ||= now;
      const t = Math.min(1, (now - t0) / ms);
      const e = 1 - (1 - t) ** 3;
      view.z = from.z * (z / from.z) ** e;
      // Straight on the screen, not on the map, or it swings wide while it moves in.
      const k =
        Math.abs(z - from.z) < 1e-3
          ? e
          : (1 / view.z - 1 / from.z) / (1 / z - 1 / from.z);
      view.x = from.x + (x - from.x) * k;
      view.y = from.y + (y - from.y) * k;
      hold();
      draw();
      if (t < 1) gliding = requestAnimationFrame(go);
    };
    gliding = requestAnimationFrame(go);
  }
  /** The nearest point of shore to a place on the map. */
  function nearest(x: number, y: number): { lat: number; lng: number } {
    let best = [Infinity, x, y];
    const lim = {
      w: coast.box.w * KX,
      e: (coast.box.e - 0.02) * KX,
      s: coast.box.s + 0.01,
      n: 49.0,
    };
    for (const r of shore)
      for (let i = 0; i < r.length - 2; i += 2) {
        const [ax, ay, bx, by] = [r[i], r[i + 1], r[i + 2], r[i + 3]];
        // The land borders aren't shore.
        if (
          Math.max(ax, bx) > lim.e ||
          Math.min(ay, by) < lim.s ||
          (Math.min(ay, by) > 48.99 && Math.abs(ax - bx) > 0.015)
        )
          continue;
        const l = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-12;
        const t = Math.max(
          0,
          Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l),
        );
        const [px, py] = [ax + t * (bx - ax), ay + t * (by - ay)];
        const d = (px - x) ** 2 + (py - y) ** 2;
        if (d < best[0]) best = [d, px, py];
      }
    return { lat: best[2], lng: best[1] / KX };
  }
  function pick(lat: number, lng: number, moveIn = true): void {
    Object.assign(spot, nearest(lng * KX, lat));
    if (moveIn && view.z < CLOSE - 1) glide(spot.lng * KX, spot.lat, CLOSE);
    else if (moveIn) glide(spot.lng * KX, spot.lat, view.z);
    else draw();
    if (!prefersReducedMotion())
      pin.animate(
        [
          {
            transform: "translateY(-26px)",
            opacity: 0,
            easing: "cubic-bezier(0.5, 0, 0.9, 0.6)",
          },
          { transform: "none", opacity: 1, offset: 0.62 },
          { transform: "translateY(-6px)", offset: 0.8 },
          { transform: "none" },
        ],
        { duration: 320 },
      );
    showSpot();
  }

  const fingers = new Map<number, [number, number]>();
  let moved = 0;
  let pinch: { d: number; z: number } | null = null;
  const local = (e: PointerEvent | WheelEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * W,
      ((e.clientY - r.top) / r.height) * H,
    ];
  };
  const mapAt = (x: number, y: number) => [
    (x - W / 2) / (fit * view.z) + view.x,
    (H / 2 - y) / (fit * view.z) + view.y,
  ];
  function zoomAt(x: number, y: number, z: number): void {
    const [a, b] = mapAt(x, y);
    view.z = Math.max(1, Math.min(MAX, z));
    const [c, d] = mapAt(x, y);
    view.x += a - c;
    view.y += b - d;
    hold();
    redraw();
  }
  canvas.addEventListener("pointerdown", (e) => {
    cancelAnimationFrame(gliding);
    fingers.set(e.pointerId, local(e));
    if (fingers.size === 1) moved = 0;
    if (e.pointerType === "mouse" || view.z > 1.05)
      canvas.setPointerCapture(e.pointerId);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: view.z };
      moved = 99;
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const at = local(e);
    fingers.set(e.pointerId, at);
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      zoomAt(
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2,
        (pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.d,
      );
      return;
    }
    moved += Math.hypot(at[0] - was[0], at[1] - was[1]);
    if (moved * PX < 7 || view.z <= 1.05) return;
    view.x -= (at[0] - was[0]) / (fit * view.z);
    view.y += (at[1] - was[1]) / (fit * view.z);
    hold();
    redraw();
  });
  canvas.addEventListener("pointerup", (e) => {
    const tap = fingers.size === 1 && moved * PX < 7;
    const [x, y] = local(e);
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinch = null;
    if (!tap) return;
    const [mx, my] = mapAt(x, y);
    pick(my, mx / KX);
  });
  canvas.addEventListener("pointercancel", (e) => {
    fingers.delete(e.pointerId);
    pinch = null;
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      // The page scrolls past. Ctrl or a trackpad pinch zooms.
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const [x, y] = local(e);
      zoomAt(x, y, view.z * Math.exp(-e.deltaY * 0.01));
    },
    { passive: false },
  );
  $("in").addEventListener("click", () =>
    glide(view.x, view.y, Math.min(MAX, view.z * 2)),
  );
  $("out").addEventListener("click", () =>
    glide(view.x, view.y, Math.max(1, view.z / 2)),
  );

  /* ----------------------------------------------------------- the names */

  const seenNames = new Map<string, number>();
  for (const p of coast.places)
    seenNames.set(p[0], (seenNames.get(p[0]) ?? 0) + 1);
  const label = (p: Coast["places"][number]) =>
    seenNames.get(p[0])! > 1 ? `${p[0]}, ${coast.counties[p[4]]} County` : p[0];
  const named = coast.places.map((p) => ({ p, l: label(p) }));
  const find = $<HTMLFormElement>("find");
  const input = find.querySelector("input")!;
  const list = find.querySelector("datalist")!;
  input.addEventListener(
    "focus",
    () =>
      list.append(
        ...named.map(({ l }) =>
          Object.assign(document.createElement("option"), { value: l }),
        ),
      ),
    { once: true },
  );
  const look = (loose: boolean) => {
    const q = input.value.trim().toLowerCase();
    if (!q) return;
    const hit =
      named.find((n) => n.l.toLowerCase() === q) ??
      (loose
        ? (named.find((n) => n.l.toLowerCase().startsWith(q)) ??
          named.find((n) => n.l.toLowerCase().includes(q)))
        : undefined);
    if (hit) pick(coast.box.s + hit.p[2] / 1e4, coast.box.w + hit.p[1] / 1e4);
    else if (loose)
      $("count").textContent =
        `No place called ${input.value.trim()} on this coast.`;
  };
  input.addEventListener("input", () => look(false));
  find.addEventListener("submit", (e) => {
    e.preventDefault();
    look(true);
  });

  /* ------------------------------------------------------------ the tide */

  let day = midnight(Date.now());
  let station = coast.stations[0];
  let lows: Turnover[] = [];
  function chart(): void {
    const box = $("chart");
    const w = box.clientWidth;
    const h = box.clientHeight;
    const to = midnight(day + DAY * 1.5);
    const n = 145;
    const v = curve(coast.refs, station, day, to, n);
    const turns = turnovers(coast.refs, station, day, to);
    const min = Math.min(-1, ...v) - 2.2;
    const max = Math.max(...v) + 1.6;
    const [top, foot] = [6, h - 18];
    const X = (ms: number) => ((ms - day) / (to - day)) * w;
    const Y = (ft: number) => foot - ((ft - min) / (max - min)) * (foot - top);
    const line = Array.from(
      v,
      (ft, i) =>
        `${i ? "L" : "M"}${((i / (n - 1)) * w).toFixed(1)} ${Y(ft).toFixed(1)}`,
    ).join("");
    const sun = sunTimes(day + DAY / 2, spot.lat, spot.lng);
    const now = Date.now();
    const hours = [6, 12, 18].map(
      (k) =>
        `<text x="${X(day + (k * (to - day)) / 24)}" y="${h - 3}" text-anchor="middle">${["6 am", "Noon", "6 pm"][k / 6 - 1]}</text>`,
    );
    const marks = turns.map((t) => {
      const x = X(t.at);
      const end = x < 46 ? "start" : x > w - 46 ? "end" : "middle";
      const at = end === "start" ? 0 : end === "end" ? w : x;
      const y = Y(t.ft);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5" fill="var(--ink)"/><text class="tc-pt" x="${at.toFixed(1)}" y="${(t.high ? y - 8 : y + 16).toFixed(1)}" text-anchor="${end}">${feet(t.ft)}, ${time(t.at)}</text>`;
    });
    box.innerHTML =
      `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Tide on ${DATE().format(day + DAY / 2)}: ${turns.map((t) => `${t.high ? "high" : "low"} ${feet(t.ft)} at ${time(t.at)}`).join(", ")}">` +
      `<rect x="0" y="${top}" width="${X(sun.rise).toFixed(1)}" height="${foot - top}" fill="var(--band)"/><rect x="${X(sun.set).toFixed(1)}" y="${top}" width="${(w - X(sun.set)).toFixed(1)}" height="${foot - top}" fill="var(--band)"/>` +
      `<path d="M0 ${Y(0).toFixed(1)}H${w}" stroke="var(--rule)" fill="none"/>${Math.abs(v[n - 1]) > 3 ? `<text x="${w}" y="${(Y(0) - 4).toFixed(1)}" text-anchor="end">0 ft</text>` : `<text x="0" y="${(Y(0) - 4).toFixed(1)}">0 ft</text>`}` +
      `<path d="${line}" stroke="#3f83b0" stroke-width="2" fill="none"/>` +
      (now > day && now < to
        ? `<path d="M${X(now).toFixed(1)} ${top}V${foot}" stroke="var(--ink)" stroke-dasharray="2 3" fill="none"/><text x="${(X(now) + 5).toFixed(1)}" y="${foot - 5}">Now</text>`
        : "") +
      marks.join("") +
      hours.join("") +
      "</svg>";
    $("day").textContent =
      `${now > day && now < to ? "Today, " : ""}${DATE().format(day + DAY / 2)}`;
  }
  /** The next five lows under 0 ft between sunrise and sunset. */
  function goodLows(): Turnover[] {
    const out: Turnover[] = [];
    const t0 = Date.now();
    for (let d = 0; d < 210 && out.length < 5; d += 30)
      for (const t of turnovers(
        coast.refs,
        station,
        t0 + d * DAY,
        t0 + (d + 30) * DAY - 1,
      )) {
        if (t.high || t.ft > -0.05) continue;
        const sun = sunTimes(midnight(t.at) + DAY / 2, spot.lat, spot.lng);
        if (t.at > sun.rise && t.at < sun.set) out.push(t);
      }
    return out.slice(0, 5);
  }
  function showLows(): void {
    $("lows").replaceChildren(
      ...(lows.length
        ? lows.map((t) => {
            const li = document.createElement("li");
            const b = document.createElement("button");
            b.type = "button";
            b.setAttribute("aria-pressed", String(midnight(t.at) === day));
            b.append(
              ...[SHORT().format(t.at), time(t.at), feet(t.ft)].map((s) =>
                Object.assign(document.createElement("span"), {
                  textContent: s,
                }),
              ),
            );
            b.addEventListener("click", () => {
              day = midnight(t.at);
              chart();
              showLows();
              $("lows")
                .querySelector<HTMLElement>("[aria-pressed=true]")
                ?.focus();
            });
            li.append(b);
            return li;
          })
        : [
            Object.assign(document.createElement("li"), {
              textContent: "None under 0 ft in the next seven months.",
            }),
          ]),
    );
  }

  /* --------------------------------------------------------- the animals */

  const first = $<HTMLSelectElement>("first");
  const last = $<HTMLSelectElement>("last");
  const thisMonth = Number(fmt({ month: "numeric" })().format(Date.now()));
  first.value = String(((thisMonth + 10) % 12) + 1);
  last.value = String((thisMonth % 12) + 1);
  const MONTH = (m: string) => first.options[Number(m) - 1].text;
  const TOY = new Map(SPECIES.map((s) => [s.scientific, s.id]));
  const rocks = $<HTMLButtonElement>("rocks");
  const more = $<HTMLButtonElement>("more");
  let everything = false;
  let here: Record<string, number> = {};
  let title = "";
  function showSeen(): void {
    const got = seenAt(
      coast,
      cells,
      spot.lat,
      spot.lng,
      Number(first.value),
      Number(last.value),
    );
    const span =
      first.value === last.value
        ? MONTH(first.value)
        : `${MONTH(first.value)} to ${MONTH(last.value)}`;
    const far = got.within === 1 ? "a mile" : `${got.within} miles`;
    $("count").textContent = got.list.length
      ? `${got.list.length} ${got.list.length === 1 ? "kind" : "kinds"} of animals within ${far} of here, ${span}, any year`
      : `Nobody has logged an animal within ${far} of here, ${span}. You could be the first.`;
    const shown = everything ? got.list : got.list.slice(0, 12);
    $("animals").replaceChildren(
      ...shown.map(({ a, n }) => {
        const an = coast.animals[a];
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.href = `https://www.inaturalist.org/observations?${new URLSearchParams({ taxon_id: String(an.id), lat: spot.lat.toFixed(3), lng: spot.lng.toFixed(3), radius: String(Math.round(got.within * 1.7)) })}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const img = Object.assign(new Image(64, 64), {
          alt: "",
          loading: "lazy",
          decoding: "async",
          src: `${BASE}animals/${an.id}.webp`,
        });
        if (an.by) img.title = `Photo: ${an.by}, CC BY`;
        const text = document.createElement("span");
        text.append(
          Object.assign(document.createElement("b"), { textContent: an.n }),
          Object.assign(document.createElement("small"), {
            textContent: `Logged ${n === 1 ? "once" : `${commas(n)} times`}`,
          }),
          ...(an.by
            ? [
                Object.assign(document.createElement("small"), {
                  textContent: `Photo: ${an.by}`,
                }),
              ]
            : []),
        );
        link.append(img, text);
        li.append(link);
        return li;
      }),
    );
    more.hidden = got.list.length <= 12;
    more.textContent = everything
      ? "Show fewer"
      : `Show all ${got.list.length}`;
    here = {};
    for (const { a, n } of got.list) {
      const id = TOY.get(coast.animals[a].s);
      if (id) here[id] = n;
    }
    rocks.disabled = Object.keys(here).length < 4;
  }
  for (const s of [first, last]) s.addEventListener("change", showSeen);
  more.addEventListener("click", () => {
    everything = !everything;
    showSeen();
  });
  rocks.addEventListener("click", () => {
    document.dispatchEvent(
      new CustomEvent("tide-spot", { detail: { name: title, here } }),
    );
    document.querySelector("[data-tp-frame]")?.scrollIntoView({
      block: "center",
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  });

  /* ------------------------------------------------------------ the spot */

  let later = 0;
  function showSpot(): void {
    const at = nameFor(coast, spot.lat, spot.lng);
    title = at.name;
    $("name").textContent = at.near ? `Near ${at.name}` : at.name;
    const cx = Math.floor((spot.lng - coast.box.w) / coast.cell.x);
    const cy = Math.floor((spot.lat - coast.box.s) / coast.cell.y);
    let cell: Cell | undefined;
    for (let r = 0; r < 4 && !cell; r++)
      for (let a = -r; a <= r && !cell; a++)
        for (let b = -r; b <= r && !cell; b++)
          cell = cells.get((cy + b) * coast.nx + cx + a);
    station = coast.stations[cell?.station ?? 0];
    $("from").textContent = `${at.county} County · tide at ${station.name}`;
    day = midnight(Date.now());
    everything = false;
    chart();
    // The rest waits until the map has stopped moving, so the move stays smooth.
    clearTimeout(later);
    later = window.setTimeout(
      () => {
        lows = goodLows();
        showLows();
        showSeen();
      },
      root.dataset.ready && !prefersReducedMotion() ? 330 : 0,
    );
  }

  const size = () => {
    W = Math.max(40, Math.round(map.clientWidth / PX));
    H = Math.max(40, Math.round(map.clientHeight / PX));
    canvas.width = W;
    canvas.height = H;
    fit = Math.min(
      H / (coast.box.n - coast.box.s + 0.1),
      W / ((coast.box.e - coast.box.w) * KX + 0.05),
    );
    hold();
    draw();
    chart();
  };
  const ink = () => {
    pal = inks(
      document.documentElement.classList.contains("dark") ? DARK : LIGHT,
    );
    draw();
  };
  Object.assign(spot, nearest(START.lng * KX, START.lat));
  ink();
  new ResizeObserver(size).observe(map);
  new MutationObserver(ink).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  size();
  showSpot();
  root.dataset.ready = "true";
}

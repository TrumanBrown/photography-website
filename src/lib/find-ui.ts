/**
 * The archive's search on the page: the session list in the rail on every
 * photography page, and on /photographs/ the photographs themselves in place
 * of the lead photo and the cards. What matches is worked out in find.ts.
 *
 * ArchiveRail.astro loads this the first time someone goes to type, and it
 * fetches the photo index then, so a visit that never searches pays for
 * neither.
 */
import {
  createFinder,
  didYouMean,
  find,
  headingFor,
  moreOf,
  rowsOf,
  shown,
  speciesOf,
  type Finder,
  type FindIndex,
  type FindPhoto,
  type Found,
  type More,
} from "./find";

const INDEX_URL = "/photographs/photos.json";
/** Rows drawn at once; the rest follow when the browser has a moment. */
const FIRST_ROWS = 6;
/** Species listed before "more". */
const SPECIES = { wide: 8, narrow: 3 };
/** How wide a row is to its height, as on a session page; two across on a phone. */
const ROWS = {
  wide: { ratio: 3.1, most: Infinity },
  narrow: { ratio: 2, most: 2 },
};

const number = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string) =>
  `${number(n)} ${one}${n === 1 ? "" : "s"}`;

let loading: Promise<Finder> | null = null;

/** The photo index, fetched once. A failed fetch is tried again next time. */
export function warm(): Promise<Finder> {
  loading ??= fetch(INDEX_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<FindIndex>;
    })
    .then(createFinder)
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** A word that acts like a button, with the drawn underline the site uses. */
function wordButton(text: string, onClick: () => void): HTMLButtonElement {
  const button = el("button", "linkbtn draw");
  button.type = "button";
  button.append(el("span", "", text));
  button.addEventListener("click", onClick);
  return button;
}

export function initFind(search: (query: string) => void) {
  const wide = window.matchMedia("(min-width: 900px)");
  const rail = railView();
  const page = pageView(search, wide);
  let latest = "";
  let last: { finder: Finder; found: Found } | null = null;

  async function run(query: string): Promise<void> {
    const text = query.trim();
    latest = text;
    if (!text) {
      last = null;
      rail.clear();
      page?.clear();
      return;
    }
    // Only said when it takes long enough to wonder about.
    const slow = window.setTimeout(() => {
      if (latest === text && !last) page?.wait(text);
    }, 250);
    try {
      const finder = await warm();
      if (latest !== text) return;
      const found = find(finder, text);
      last = { finder, found };
      rail.show(finder, found, text);
      page?.show(finder, found, text);
    } catch {
      if (latest === text) page?.fail(text);
    } finally {
      window.clearTimeout(slow);
    }
  }

  wide.addEventListener("change", () => {
    if (last) page?.show(last.finder, last.found, latest);
  });
  return { run };
}

/* ---------------------------------------------------------------- the rail */

function railView() {
  const items = new Map<string, HTMLElement>();
  for (const item of document.querySelectorAll<HTMLElement>("[data-rail-item]"))
    items.set(item.getAttribute("href") ?? "", item);
  const all = document.getElementById("rail-found") as HTMLAnchorElement | null;
  const none = document.getElementById("rail-none");
  const nothing = none?.textContent ?? "";

  const lineOf = (item: HTMLElement) =>
    item.querySelector<HTMLElement>("[data-rail-count]");

  function clear(): void {
    for (const item of items.values()) {
      const line = lineOf(item);
      if (line) line.textContent = line.dataset.railCount ?? "";
    }
    if (all) all.hidden = true;
    if (none) none.textContent = nothing;
    document.dispatchEvent(new CustomEvent("rail:filtered"));
  }

  function show(finder: Finder, found: Found, text: string): void {
    finder.index.sessions.forEach((session, s) => {
      const item = items.get(`/sessions/${session.slug}/`);
      if (!item) return;
      const count = found.counts.get(s) ?? 0;
      // What the plain filter already matched stays: a date, part of a word.
      item.hidden =
        !count &&
        !found.sessions.has(s) &&
        !(item.dataset.search ?? "").includes(text.toLowerCase());
      const line = lineOf(item);
      const whole = line?.dataset.railCount ?? "";
      if (line)
        line.textContent = count ? `${number(count)} of ${whole}` : whole;
    });
    if (all) {
      const n = found.photos.length;
      all.hidden = !n;
      all.href = `/photographs/?${new URLSearchParams({ q: text })}`;
      all.firstChild!.textContent =
        n === 1 ? "See the photograph " : `See all ${number(n)} photographs `;
    }
    if (none) {
      const close = didYouMean(finder, text);
      none.textContent = close ? `Nothing found. Try "${close}".` : nothing;
    }
    document.dispatchEvent(new CustomEvent("rail:filtered"));
  }

  return { show, clear };
}

/* ------------------------------------------------- the archive's own column */

function pageView(search: (query: string) => void, wide: MediaQueryList) {
  const overview = document.querySelector<HTMLElement>(".overview");
  const heading = overview?.querySelector<HTMLElement>("h1");
  const summary = overview?.querySelector<HTMLElement>("[data-find-summary]");
  const bar = document.getElementById("found-bar");
  const list = document.getElementById("found");
  const grid = document.getElementById("sessions");
  const status = document.getElementById("found-status");
  if (!overview || !heading || !summary || !bar || !list || !status)
    return null;

  const root = document.documentElement;
  const start = {
    heading: heading.textContent ?? "",
    summary: summary.textContent ?? "",
    title: document.title,
    top: 0,
  };
  const cards = new Map<string, HTMLElement>();
  for (const card of grid?.querySelectorAll<HTMLElement>(
    "[data-session-card]",
  ) ?? [])
    cards.set(card.getAttribute("href") ?? "", card);

  let drawing = 0;
  /** What the search on the page found. */
  let showing = new Set<FindPhoto>();
  const animals = new Map<string, More | undefined>();
  const moreOfIt = (finder: Finder, caption: string): More | undefined => {
    const animal = speciesOf(caption);
    if (!animals.has(animal)) animals.set(animal, moreOf(finder, caption));
    return animals.get(animal);
  };
  let open = false;

  /** Swap the lead photo and the cards for the results, once per search. */
  function enter(): void {
    if (open) return;
    open = true;
    start.top = window.scrollY;
    root.classList.add("finding");
    // The cards may still be waiting on a lead photo that isn't there now.
    for (const held of document.querySelectorAll("[data-after-first]"))
      held.classList.add("go");
    list!.hidden = false;
    bar!.hidden = false;
  }

  /** Turn the globe to the one session everything's from, or to none of them. */
  function pin(finder: Finder | null, sessions: Set<number>): void {
    const [only] = sessions.size === 1 ? sessions : [];
    const session = only === undefined ? null : finder?.index.sessions[only];
    document.dispatchEvent(
      new CustomEvent("archive:highlight", {
        detail: { location: session?.place ?? null, note: session?.label },
      }),
    );
  }

  function address(text: string): void {
    const url = new URL(window.location.href);
    if (text) url.searchParams.set("q", text);
    else url.searchParams.delete("q");
    url.hash = "";
    history.replaceState(history.state, "", url);
  }

  function head(title: string, line: string, text: string): void {
    heading!.textContent = title;
    summary!.textContent = line;
    status!.textContent = `${title}: ${line}`;
    document.title = start.title.replace(start.heading, title);
    address(text);
    if (window.scrollY > 0) window.scrollTo(0, 0);
  }

  const asTitle = (text: string) =>
    text.charAt(0).toUpperCase() + text.slice(1);

  function backButton(): HTMLButtonElement {
    return wordButton("← All sessions", () => {
      search("");
      heading!.focus({ preventScroll: true });
    });
  }

  function speciesRow(found: Found): HTMLElement | null {
    if (!found.species.length) return null;
    const row = el("p", "found-kinds");
    const limit = wide.matches ? SPECIES.wide : SPECIES.narrow;
    const add = (from: number, to: number) => {
      for (const { name, count } of found.species.slice(from, to)) {
        const button = wordButton(name, () => search(name));
        button.append(el("i", "tabular-nums", number(count)));
        row.append(button);
      }
    };
    add(0, limit);
    const more = found.species.length - limit;
    if (more > 0) {
      const rest = wordButton(`${number(more)} more`, () => {
        rest.remove();
        add(limit, found.species.length);
        row.querySelectorAll("button")[limit]?.focus();
      });
      rest.classList.add("found-more");
      row.append(rest);
    }
    return row;
  }

  function figure(finder: Finder, photo: FindPhoto): HTMLLIElement {
    const session = finder.index.sessions[photo.s];
    const href = `/sessions/${session.slug}/#photo-${photo.n}`;
    const cell = el("li");
    cell.style.setProperty("--ar", (photo.w / photo.h).toFixed(4));
    cell.dataset.place = session.place;
    cell.dataset.note = session.label;

    const [small, mid, view] = photo.src;
    const frame = el("a", "found-frame");
    frame.href = view ?? mid ?? small;
    frame.dataset.pswpFull = photo.full;
    frame.dataset.pswpWidth = String(photo.w);
    frame.dataset.pswpHeight = String(photo.h);
    frame.dataset.pswpCaption = photo.caption;
    if (photo.exif) frame.dataset.pswpExif = photo.exif;
    frame.dataset.pswpFilename = photo.file;
    const more = moreOfIt(finder, photo.caption);
    // No way on to what's already here.
    if (
      more &&
      !(
        more.photos.length === showing.size &&
        more.photos.every((p) => showing.has(p))
      )
    ) {
      frame.dataset.pswpAnimal = more.animal;
      frame.dataset.pswpMore = more.text;
    }
    // Its address on its session's page, which stays the same.
    frame.dataset.pswpLink = href;
    frame.dataset.pswpSession = session.slug;
    const alt = photo.alt ?? photo.caption;
    frame.setAttribute("aria-label", alt);

    const img = el("img");
    img.alt = alt;
    img.loading = "lazy";
    img.decoding = "async";
    img.width = photo.w;
    img.height = photo.h;
    img.sizes = "(min-width: 900px) 26vw, 46vw";
    img.srcset = [
      small && `${small} 480w`,
      mid && `${mid} 800w`,
      view && `${view} 1600w`,
    ]
      .filter(Boolean)
      .join(", ");
    img.src = mid ?? small ?? view;
    frame.append(img);

    const caption = el("figcaption");
    // A phone's half-width captions get the place alone.
    const from = el(
      "a",
      "found-from",
      wide.matches
        ? [session.label, session.when].filter(Boolean).join(", ")
        : session.label.split(",")[0],
    );
    from.href = href;
    caption.append(el("span", "", shown(photo.caption)), from);

    const fig = el("figure");
    fig.append(frame, caption);
    cell.append(fig);
    return cell;
  }

  function draw(finder: Finder, photos: FindPhoto[]): void {
    const mine = ++drawing;
    showing = new Set(photos);
    const { ratio, most } = wide.matches ? ROWS.wide : ROWS.narrow;
    const rows = rowsOf(photos, ratio, most);
    const rowNode = (row: (typeof rows)[number]) => {
      const band = el("li", "found-row");
      const inner = el("ul");
      inner.append(...row.photos.map((photo) => figure(finder, photo)));
      if (row.pad > 0) {
        const pad = el("li", "found-pad");
        pad.style.setProperty("--ar", row.pad.toFixed(4));
        pad.setAttribute("aria-hidden", "true");
        inner.append(pad);
      }
      band.append(inner);
      return band;
    };
    list!.replaceChildren(...rows.slice(0, FIRST_ROWS).map(rowNode));
    const later = rows.slice(FIRST_ROWS);
    if (!later.length) return;
    const idle =
      window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 60));
    const next = () => {
      if (mine !== drawing) return;
      list!.append(...later.splice(0, FIRST_ROWS * 2).map(rowNode));
      if (later.length) idle(next);
    };
    idle(next);
  }

  function nothing(finder: Finder, text: string): void {
    const line = el("p", "found-none");
    const close = didYouMean(finder, text);
    if (close) {
      line.append(
        "Did you mean ",
        wordButton(close, () => search(close)),
        "?",
      );
    } else {
      line.textContent =
        "Try an animal, like salamander or toucan, or a place I've been.";
    }
    list!.replaceChildren();
    bar!.append(line);
  }

  function show(finder: Finder, found: Found, text: string): void {
    enter();
    for (const [href, card] of cards) {
      const s = finder.index.sessions.findIndex(
        (session) => `/sessions/${session.slug}/` === href,
      );
      card.hidden = !found.sessions.has(s);
    }
    if (grid) grid.hidden = !found.sessions.size;

    const from = new Set([...found.sessions, ...found.counts.keys()]);
    const sessions = from.size;
    pin(finder, from);
    const photos = found.photos.length;
    head(
      found.kind ?? headingFor(finder, text),
      [
        photos ? plural(photos, "photograph") : "",
        sessions ? plural(sessions, "session") : "",
      ]
        .filter(Boolean)
        .join(" · ") || "Nothing found",
      text,
    );
    bar!.replaceChildren(backButton());
    const species = speciesRow(found);
    if (species) bar!.append(species);
    if (!photos && !sessions) nothing(finder, text);
    else draw(finder, found.photos);
  }

  function wait(text: string): void {
    enter();
    if (grid) grid.hidden = true;
    head(asTitle(text), "Looking...", text);
    bar!.replaceChildren(backButton());
    list!.replaceChildren();
  }

  function fail(text: string): void {
    enter();
    if (grid) grid.hidden = true;
    head(asTitle(text), "The photographs didn't load", text);
    bar!.replaceChildren(
      backButton(),
      wordButton("Try again", () => search(text)),
    );
    list!.replaceChildren();
  }

  function clear(): void {
    if (!open) {
      address("");
      return;
    }
    open = false;
    drawing++;
    root.classList.remove("finding");
    list!.hidden = true;
    list!.replaceChildren();
    bar!.hidden = true;
    bar!.replaceChildren();
    if (grid) grid.hidden = false;
    for (const card of cards.values()) card.hidden = false;
    heading!.textContent = start.heading;
    summary!.textContent = start.summary;
    status!.textContent = "";
    document.title = start.title;
    address("");
    document.dispatchEvent(new CustomEvent("find:clear"));
    pin(null, new Set());
    window.scrollTo(0, start.top);
  }

  /* Pointing at a photograph turns the globe to where it was taken, as the
     cards do. */
  let marked = "";
  const mark = (cell: HTMLElement | null) => {
    const place = cell?.dataset.place ?? "";
    if (place === marked) return;
    marked = place;
    document.dispatchEvent(
      new CustomEvent("archive:highlight", {
        detail: { location: place || null, note: cell?.dataset.note },
      }),
    );
  };
  list.addEventListener("pointerover", (event) => {
    if ((event as PointerEvent).pointerType === "mouse")
      mark((event.target as Element).closest<HTMLElement>("[data-place]"));
  });
  list.addEventListener("pointerleave", () => mark(null));

  return { show, wait, fail, clear };
}

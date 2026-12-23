import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildLeadFrames,
  buildPlaces,
  coverFileOf,
  sitePhotoOf,
} from "./archive";

type AnySession = Parameters<typeof buildPlaces>[0][number];

/** Minimal stand-in for a content-collection entry. */
function session(
  id: string,
  data: {
    title?: string;
    location?: string;
    date?: string;
    cover?: string;
    showcase?: string[];
    images: { file: string; width: number; height: number }[];
  },
): AnySession {
  return {
    id,
    collection: "sessions",
    data: {
      title: data.title ?? id,
      date: data.date ?? "2026-01-01",
      location: data.location ?? "",
      description: "",
      showcase: data.showcase ?? [],
      cover: data.cover,
      images: data.images,
    },
  } as unknown as AnySession;
}

const wide = (file: string) => ({ file, width: 6000, height: 4000 }); // 3:2
const tall = (file: string) => ({ file, width: 4000, height: 6000 });
const pano = (file: string) => ({ file, width: 6000, height: 2000 }); // 3:1

describe("buildPlaces", () => {
  it("gives one pin per location, collecting the sessions there", () => {
    const places = buildPlaces([
      session("a", { location: "Eastern Washington", images: [wide("1.jpg")] }),
      session("b", { location: "Eastern Washington", images: [wide("2.jpg")] }),
      session("c", { location: "Shanghai, China", images: [wide("3.jpg")] }),
    ]);
    expect(places).toHaveLength(2);
    const wa = places.find((p) => p.name === "Eastern Washington")!;
    expect(wa.slugs).toEqual(["a", "b"]);
    expect(wa.region).toBe("Washington");
  });

  it("skips sessions with no location and places it cannot find", () => {
    const places = buildPlaces([
      session("a", { location: "", images: [wide("1.jpg")] }),
      session("b", { location: "Atlantis", images: [wide("2.jpg")] }),
    ]);
    expect(places).toHaveLength(0);
  });
});

describe("buildLeadFrames", () => {
  it("leaves a session out when nothing is picked for it", () => {
    const frames = buildLeadFrames([
      session("a", {
        location: "Eastern Washington",
        images: [tall("portrait.jpg"), wide("landscape.jpg")],
      }),
    ]);
    expect(frames).toHaveLength(0);
  });

  it("only takes picked frames, even when other sessions have 3:2 ones", () => {
    const frames = buildLeadFrames([
      session("picked", {
        location: "Eastern Washington",
        showcase: ["b.jpg"],
        images: [wide("a.jpg"), wide("b.jpg")],
      }),
      session("unpicked", {
        location: "Møre og Romsdal, Norway",
        images: [wide("c.jpg"), wide("d.jpg")],
      }),
    ]);
    expect(frames.map((f) => f.file)).toEqual(["b.jpg"]);
  });

  it("uses the curated showcase list when there is one", () => {
    const frames = buildLeadFrames([
      session("a", {
        location: "Eastern Washington",
        showcase: ["two.jpg", "three.jpg"],
        images: [wide("one.jpg"), wide("two.jpg"), wide("three.jpg")],
      }),
    ]);
    expect(frames.map((f) => f.file)).toEqual(["two.jpg", "three.jpg"]);
  });

  it("ignores curated frames that would not fit the lead box", () => {
    const frames = buildLeadFrames([
      session("a", {
        location: "Eastern Washington",
        showcase: ["portrait.jpg"],
        images: [tall("portrait.jpg"), wide("landscape.jpg")],
      }),
    ]);
    expect(frames).toHaveLength(0);
  });

  it("sits a session out when none of its picks are close to 3:2", () => {
    const frames = buildLeadFrames([
      session("a", {
        location: "Eastern Washington",
        showcase: ["a.jpg", "b.jpg"],
        images: [tall("a.jpg"), pano("b.jpg")],
      }),
    ]);
    expect(frames).toHaveLength(0);
  });

  it("deals frames out region by region so the first few show the range", () => {
    const frames = buildLeadFrames([
      session("wa1", {
        location: "Eastern Washington",
        showcase: ["wa1.jpg"],
        images: [wide("wa1.jpg")],
      }),
      session("wa2", {
        location: "Puget Sound, Washington",
        showcase: ["wa2.jpg"],
        images: [wide("wa2.jpg")],
      }),
      session("cr1", {
        location: "Limón Province, Costa Rica",
        showcase: ["cr1.jpg"],
        images: [wide("cr1.jpg")],
      }),
    ]);
    expect(frames.map((f) => f.file)).toEqual([
      "wa1.jpg",
      "cr1.jpg",
      "wa2.jpg",
    ]);
  });
});

describe("coverFileOf", () => {
  it("prefers the chosen cover and falls back to the first photograph", () => {
    expect(
      coverFileOf(
        session("a", {
          cover: "b.jpg",
          images: [wide("a.jpg"), wide("b.jpg")],
        }),
      ),
    ).toBe("b.jpg");
    expect(coverFileOf(session("a", { images: [wide("a.jpg")] }))).toBe(
      "a.jpg",
    );
  });
});

describe("sitePhotoOf", () => {
  const shot = (file: string, caption?: string) => ({
    ...wide(file),
    caption,
    fullUrl: `https://blob.example/originals/${file}`,
  });
  const archive = [
    session("newest", {
      title: "Mount Baker",
      cover: "b.jpg",
      images: [shot("b.jpg")],
    }),
    session("tapir", {
      images: [shot("frog.jpg", "Red-eyed tree frog, Tapir Valley")],
    }),
  ];

  it("uses the pinned photo, described by its caption", () => {
    expect(
      sitePhotoOf(archive, { session: "tapir", file: "frog.jpg" }),
    ).toEqual({
      src: "https://blob.example/originals/frog.jpg",
      alt: "Red-eyed tree frog, Tapir Valley",
      width: 6000,
      height: 4000,
    });
  });

  it("falls back to the newest cover when the pinned photo is gone", () => {
    const photo = sitePhotoOf(archive, {
      session: "renamed",
      file: "frog.jpg",
    });
    expect(photo?.src).toBe("https://blob.example/originals/b.jpg");
    expect(photo?.alt).toBe("Mount Baker cover photograph");
  });
});

describe("the archive's filter", () => {
  it("really takes the sessions it hides off the list", () => {
    // Preflight is off, so a row's own `display` wins over the browser's
    // [hidden] rule unless the site says so itself.
    const css = readFileSync(
      new URL("../styles/global.css", import.meta.url),
      "utf8",
    );
    expect(css).toMatch(/^\[hidden\] \{\s*display: none !important;/m);
  });
});

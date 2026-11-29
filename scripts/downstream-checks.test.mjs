import { describe, expect, it } from "vitest";
import {
  compass,
  bearing,
  descents,
  gaugeCheck,
  gaugeWater,
  mouthCheck,
  nameCheck,
  offset,
  sameWater,
  spotCheck,
} from "./downstream-checks.mjs";

describe("gauge names", () => {
  it("read the water out of a USGS station name", () => {
    expect(gaugeWater("YAKIMA RIVER AT CLE ELUM, WA")).toBe("YAKIMA RIVER");
    expect(gaugeWater("SF AMERICAN R NR KYBURZ CA")).toBe(
      "SOUTH FORK AMERICAN RIVER",
    );
    expect(gaugeWater("N F CUT BANK CR NR BROWNING MT")).toBe(
      "NORTH FORK CUT BANK CREEK",
    );
    expect(
      gaugeWater("LITTLE R AT OLY HOT SPRINGS RD NR PORT ANGELES, WA"),
    ).toBe("LITTLE RIVER");
    expect(gaugeWater("KEECHELUS LAKE NR MARTIN, WA")).toBe("KEECHELUS LAKE");
  });

  it("skip tributaries, hatcheries and anything that isn't a water's own name", () => {
    expect(
      gaugeWater("UNNAMED TRIB TO ELWHA R NR RM 2.2 NR PORT ANGELES"),
    ).toBeNull();
    expect(
      gaugeWater("ELWHA HATCHERY REARING TANK NR PT ANGELES, WA"),
    ).toBeNull();
    expect(gaugeWater("TOWN OF SOMEWHERE WELL 3")).toBeNull();
    expect(gaugeWater(null)).toBeNull();
  });

  it("keep a canal's whole name and read C as creek, the way USGS writes them", () => {
    expect(
      gaugeWater("CHICAGO SANITARY AND SHIP CANAL AT ROMEOVILLE, IL"),
    ).toBe("CHICAGO SANITARY AND SHIP CANAL");
    expect(gaugeWater("LEE VINING C NR LEE VINING CA")).toBe(
      "LEE VINING CREEK",
    );
  });

  it("match a lake either way round", () => {
    expect(sameWater("LAKE SAMMAMISH", "SAMMAMISH LAKE")).toBe(true);
    expect(sameWater("YAKIMA RIVER", "RIVER YAKIMA")).toBe(false);
  });
});

describe("the gauge check", () => {
  const stretches = [
    { name: "Little River", from: 0, to: 15 },
    { name: "Elwha River", from: 15, to: 28 },
  ];

  it("confirms the waters the gauges name where the card has them", () => {
    const r = gaugeCheck(
      stretches,
      [
        { id: "a", name: "LITTLE R AT OLY HOT SPRINGS RD", at: 14 },
        { id: "b", name: "ELWHA RIVER AT RM 1.6", at: 26 },
      ],
      { needKm: 10, last: "Elwha River" },
    );
    expect(r.problems).toEqual([]);
    expect(r.confirmed).toEqual(["Little River", "Elwha River"]);
  });

  it("flags a gauge that puts a water out of order, but not one at a confluence", () => {
    const r = gaugeCheck(
      stretches,
      [
        { id: "a", name: "ELWHA RIVER NR X", at: 1 },
        { id: "b", name: "LITTLE R AT MOUTH", at: 16 },
      ],
      { needKm: 50 },
    );
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toMatch(
      /names Elwha River, but the card has Little River/,
    );
  });

  it("wants a gauge on every long stretch and on the last river", () => {
    const r = gaugeCheck(stretches, [], { needKm: 10, last: "Elwha River" });
    expect(r.problems).toHaveLength(2);
  });
});

describe("the gauge check on reservoirs", () => {
  it("lets a reservoir's gauge confirm but never contradict", () => {
    const r = gaugeCheck(
      [
        { name: "Housatonic River", from: 0, to: 40 },
        { name: "Lake Lillinonah", from: 40, to: 45 },
        { name: "Housatonic River", from: 45, to: 140 },
      ],
      [{ id: "a", name: "LAKE LILLINONAH NR NEWTOWN, CT", at: 100 }],
      { needKm: 500 },
    );
    expect(r.problems).toEqual([]);
  });

  it("takes the river's own gauge in its reservoir as the river", () => {
    // The card keeps Lake Lillinonah to its dam; USGS names its gauge in the
    // lake for the Housatonic, the river on either side.
    const r = gaugeCheck(
      [
        { name: "Shepaug River", from: 0, to: 30 },
        { name: "Lake Lillinonah", from: 30, to: 60 },
        { name: "Housatonic River", from: 60, to: 140 },
      ],
      [{ id: "a", name: "HOUSATONIC R NR ROCKY GLEN CT", at: 40 }],
      { needKm: 500 },
    );
    expect(r.problems).toEqual([]);
    expect(r.confirmed).toContain("Housatonic River");
  });
});

describe("the gauge check on a chain of lakes", () => {
  it("takes the river's gauge below one dam as the river past the next lake", () => {
    const r = gaugeCheck(
      [
        { name: "Harry S Truman Reservoir", from: 0, to: 65 },
        { name: "Lake of the Ozarks", from: 65, to: 215 },
        { name: "Osage River", from: 215, to: 345 },
      ],
      [
        {
          id: "a",
          name: "Osage R. bl Harry S Truman Dam at Warsaw, MO",
          at: 64,
        },
      ],
      { needKm: 500 },
    );
    expect(r.problems).toEqual([]);
  });
});

describe("the way down from a pass", () => {
  // A saddle 50 m a cell: ridges rise north and south, the ground falls
  // east and west, and the pass's GNIS point sits a little up the west side.
  const n = 31;
  const c = 15;
  const h = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      const [y, x] = [(i - c) * 50, (j - c) * 50];
      return 1000 + 0.0004 * y * y - 0.0003 * x * x - 0.05 * x;
    }),
  );

  it("finds both sides that fall away, and goes down each", () => {
    const ways = descents(h, 0.05);
    expect(ways.map((w) => compass(w.bearing)).sort()).toEqual([
      "east",
      "west",
    ]);
    for (const w of ways) {
      expect(w.fall).toBeGreaterThan(50);
      expect(w.km).toBeCloseTo(0.6, 1);
    }
  });

  it("finds no way down from a summit", () => {
    const top = h.map((row, i) =>
      row.map((_, j) => 1000 - Math.hypot(i - c, j - c) * 10),
    );
    expect(descents(top, 0.05)).toEqual([]);
  });
});

describe("the name check", () => {
  const gnis = new Map([
    [1528343, { name: "Yakima River", cls: "Stream" }],
    [1521100, { name: "Hyak", cls: "Populated Place" }],
    [9, { name: "Yokuts Creek", cls: "Stream" }],
  ]);

  it("passes a current GNIS name for its ID", () => {
    expect(nameCheck("Yakima River", 1528343, gnis)).toEqual({
      name: "Yakima River",
      feature: gnis.get(1528343),
    });
  });

  it("takes GNIS's current name where NHDPlus has an old one", () => {
    expect(nameCheck("Old Creek", 9, gnis)).toMatchObject({
      name: "Yokuts Creek",
    });
  });

  it("finds a water GNIS has renumbered by its name and where it ends", () => {
    const byName = new Map([
      [
        "North Platte River",
        [
          {
            id: 7,
            name: "North Platte River",
            cls: "Stream",
            lon: -100.7,
            lat: 41.1,
          },
        ],
      ],
    ]);
    expect(
      nameCheck("North Platte River", 3, gnis, {
        end: [-100.75, 41.12],
        byName,
      }),
    ).toMatchObject({
      name: "North Platte River",
      renamed: expect.stringMatching(/is now 7/),
    });
    expect(
      nameCheck("North Platte River", 3, gnis, { end: [-104, 42], byName })
        .problem,
    ).toBeTruthy();
  });

  it("fails a missing ID, a retired one or a feature that isn't water", () => {
    expect(nameCheck("Coal Creek", null, gnis).problem).toBeTruthy();
    expect(nameCheck("Coal Creek", 5, gnis).problem).toBeTruthy();
    expect(nameCheck("Hyak", 1521100, gnis).problem).toMatch(/not a water/);
  });
});

describe("the mouth check", () => {
  // Williams Creek's next water on the Rockfish Gap card was "North Fork",
  // whose GNIS ID belongs to a North Fork in West Virginia.
  const northFork = { id: 1552320, lon: -79.8567, lat: 38.4185 };
  const rockfish = { id: 1, lon: -78.8, lat: 37.95 };

  it("passes a stream that ends at its GNIS mouth", () => {
    expect(
      mouthCheck({
        name: "Rockfish River",
        feature: rockfish,
        end: [-78.81, 37.955],
      }),
    ).toBeNull();
  });

  it("fails a stream NHDPlus gave another stream's GNIS ID", () => {
    expect(
      mouthCheck({
        name: "North Fork",
        feature: northFork,
        end: [-78.8, 38.0],
      }),
    ).toMatch(/North Fork ends 103\.4 km from its GNIS mouth/);
  });

  it("finds a mouth drowned under the reservoir the stream runs into", () => {
    const mouth = { id: 2, lon: -112.75, lat: 42.95 };
    const end = [-112.6, 42.9];
    expect(mouthCheck({ name: "Portneuf River", feature: mouth, end })).toMatch(
      /more than 8/,
    );
    expect(
      mouthCheck({
        name: "Portneuf River",
        feature: mouth,
        end,
        lake: [end, [-112.7, 42.94]],
      }),
    ).toBeNull();
  });

  it("lets the last stream pass its mouth on the way to the sea's edge", () => {
    const headOfPasses = { id: 3, lon: -89.25, lat: 29.15 };
    const path = [
      [-89.4, 29.4],
      [-89.25, 29.16],
      [-89.42, 28.93],
    ];
    expect(
      mouthCheck({
        name: "Mississippi River",
        feature: headOfPasses,
        end: path.at(-1),
        last: path,
      }),
    ).toBeNull();
  });
});

describe("the spot check", () => {
  const peak = { name: "Hayden Peak", pt: [-110.8441, 40.7357] };

  it("names the side a drop off a summit is on", () => {
    const drop = offset(peak.pt, 0, 0.6);
    expect(compass(bearing(peak.pt, drop))).toBe("north");
    expect(
      spotCheck({
        place: "Hayden Peak, north side",
        kind: "summit",
        drop,
        gnis: peak,
      }).problems,
    ).toEqual([]);
    expect(
      spotCheck({ place: "Hayden Peak", kind: "summit", drop, gnis: peak })
        .problems,
    ).toHaveLength(1);
    expect(
      spotCheck({
        place: "Hayden Peak, south side",
        kind: "summit",
        drop,
        gnis: peak,
      }).problems[0],
    ).toMatch(/north of the summit/);
  });

  it("wants a town's drop in the town and Wikipedia to agree where it is", () => {
    const town = { name: "Boone", pt: [-81.6746, 36.2168] };
    expect(
      spotCheck({
        place: "Boone",
        kind: "town",
        drop: town.pt,
        gnis: town,
        wd: [-81.67, 36.21],
      }).problems,
    ).toEqual([]);
    expect(
      spotCheck({
        place: "Boone",
        kind: "town",
        drop: offset(town.pt, 90, 3),
        gnis: town,
      }).problems,
    ).toHaveLength(1);
    expect(
      spotCheck({
        place: "Boone",
        kind: "town",
        drop: town.pt,
        gnis: town,
        wd: [-81.0, 36.2],
      }).problems[0],
    ).toMatch(/Wikipedia puts Boone/);
  });
});

describe("gauge names written short", () => {
  it("reads C as creek, the way USGS writes it", () => {
    expect(gaugeWater("LEE VINING C NR LEE VINING CA")).toBe(
      "LEE VINING CREEK",
    );
  });
});

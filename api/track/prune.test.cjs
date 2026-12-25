const { oldestKept, PER_PING } = require("./prune");

/** A fresh copy each time: it remembers the day it last finished. */
function freshPrune() {
  delete require.cache[require.resolve("./prune")];
  return require("./prune").pruneVisits;
}

class Rows {
  constructor(days) {
    this.rows = Object.entries(days).flatMap(([day, n]) =>
      Array.from({ length: n }, (_, i) => ({
        partitionKey: `pv-${day}`,
        rowKey: String(i).padStart(5, "0"),
      })),
    );
    this.asked = 0;
    this.batches = [];
  }
  async *listEntities({ queryOptions }) {
    this.asked += 1;
    const [, from, to] = /ge '(.+?)' and PartitionKey lt '(.+?)'/.exec(
      queryOptions.filter,
    );
    yield* this.rows.filter(
      (row) => row.partitionKey >= from && row.partitionKey < to,
    );
  }
  async submitTransaction(actions) {
    this.batches.push(actions);
    const gone = new Set(
      actions.map(([, row]) => `${row.partitionKey}/${row.rowKey}`),
    );
    this.rows = this.rows.filter(
      (row) => !gone.has(`${row.partitionKey}/${row.rowKey}`),
    );
  }
  days() {
    return [...new Set(this.rows.map((row) => row.partitionKey))];
  }
}

const now = new Date("2026-12-25T18:00:00Z");

describe("pruneVisits", () => {
  it("keeps 180 days and deletes the rest", async () => {
    expect(oldestKept(now)).toBe("pv-2026-06-28");
    const table = new Rows({
      "2026-06-02": 3,
      "2026-06-27": 2,
      "2026-06-28": 4,
      "2026-12-25": 1,
    });
    expect(await freshPrune()(table, { now })).toBe(5);
    expect(table.days()).toEqual(["pv-2026-06-28", "pv-2026-12-25"]);
  });

  it("never mixes two days or passes 100 rows in one transaction", async () => {
    const table = new Rows({ "2026-06-02": 130, "2026-06-03": 40 });
    await freshPrune()(table, { now });
    expect(table.batches.map((batch) => batch.length)).toEqual([100, 30, 40]);
    for (const batch of table.batches)
      expect(new Set(batch.map(([, row]) => row.partitionKey)).size).toBe(1);
  });

  it("carries on next ping when there's a lot, then rests until tomorrow", async () => {
    const prune = freshPrune();
    const table = new Rows({ "2026-06-02": PER_PING + 20 });
    expect(await prune(table, { now })).toBe(PER_PING);
    expect(await prune(table, { now })).toBe(20);
    expect(await prune(table, { now })).toBe(0);
    expect(table.asked).toBe(2);
    await prune(table, { now: new Date("2026-12-26T00:01:00Z") });
    expect(table.asked).toBe(3);
  });

  it("logs a failure and tries again next time", async () => {
    const prune = freshPrune();
    const lines = [];
    const broken = {
      listEntities() {
        throw new Error("storage is away");
      },
    };
    expect(await prune(broken, { now, log: (l) => lines.push(l) })).toBe(0);
    expect(lines[0]).toContain("storage is away");
    expect(await prune(new Rows({ "2026-06-02": 1 }), { now })).toBe(1);
  });
});

// Visits are deleted after 180 days, which is as far back as the admin panel
// looks and what /privacy/ promises. The warm-up ping that keeps the Functions
// awake (infra/modules/warmup.bicep) does it, a few hundred rows a minute, and
// once a day has nothing left to delete it doesn't look again until the next.

const KEEP_DAYS = 180;
/** Rows a ping deletes at most: a transaction takes 100. */
const PER_PING = 500;
const BATCH = 100;

/** The oldest day kept, as its partition ("pv-2026-06-28"). */
function oldestKept(now = new Date()) {
  const day = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - KEEP_DAYS,
  );
  return `pv-${new Date(day).toISOString().slice(0, 10)}`;
}

let doneFor = "";

/** Delete what's too old. Resolves to how many rows went; never throws. */
async function pruneVisits(client, { now = new Date(), log } = {}) {
  const oldest = oldestKept(now);
  if (doneFor === oldest) return 0;
  try {
    const byDay = new Map();
    let found = 0;
    const rows = client.listEntities({
      queryOptions: {
        // Every row's partition starts "pv-", so nothing else can match.
        filter: `PartitionKey ge 'pv-' and PartitionKey lt '${oldest}'`,
        select: ["partitionKey", "rowKey"],
      },
    });
    for await (const { partitionKey, rowKey } of rows) {
      if (!byDay.has(partitionKey)) byDay.set(partitionKey, []);
      byDay.get(partitionKey).push({ partitionKey, rowKey });
      if (++found >= PER_PING) break;
    }
    for (const day of byDay.values())
      for (let i = 0; i < day.length; i += BATCH)
        await client.submitTransaction(
          day.slice(i, i + BATCH).map((row) => ["delete", row]),
        );
    if (found < PER_PING) doneFor = oldest;
    return found;
  } catch (error) {
    log?.(`Deleting old visits failed: ${error?.message ?? error}`);
    return 0;
  }
}

module.exports = { pruneVisits, oldestKept, KEEP_DAYS, PER_PING };

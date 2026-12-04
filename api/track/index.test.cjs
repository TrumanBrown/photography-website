// Sends beacons through /api/track the way a browser would. The tables, the
// network lookup and the email client are fakes, so nothing reaches Azure and
// no email goes out.

const Module = require("node:module");
const ENV = {
  AZURE_STORAGE_CONNECTION_STRING: "UseDevelopmentStorage=true",
  CONTACT_EMAIL_CONNECTION_STRING:
    "endpoint=https://acs.example/;accesskey=a2V5",
  CONTACT_EMAIL_FROM: "DoNotReply@example.azurecomm.net",
  CONTACT_NOTIFY_TO: "me@example.com",
};
const BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0";

const tables = new Map();
const sent = [];
let place = null;

class FakeTableClient {
  static fromConnectionString(_connection, name) {
    if (!tables.has(name)) tables.set(name, new Map());
    return new FakeTableClient(tables.get(name));
  }
  constructor(rows) {
    this.rows = rows;
  }
  async createTable() {}
  async createEntity(entity) {
    const key = `${entity.partitionKey}/${entity.rowKey}`;
    if (this.rows.has(key))
      throw Object.assign(new Error("exists"), { statusCode: 409 });
    this.rows.set(key, { ...entity, etag: "1" });
  }
  async getEntity(partitionKey, rowKey) {
    const row = this.rows.get(`${partitionKey}/${rowKey}`);
    if (!row) throw Object.assign(new Error("missing"), { statusCode: 404 });
    return row;
  }
  async updateEntity(entity) {
    this.rows.set(`${entity.partitionKey}/${entity.rowKey}`, {
      ...entity,
      etag: String(Number(entity.etag) + 1),
    });
  }
  async *listEntities({ queryOptions }) {
    const partition = /PartitionKey eq '([^']+)'/.exec(queryOptions.filter)[1];
    const pvid = /pvid eq '([^']+)'/.exec(queryOptions.filter)[1];
    for (const row of this.rows.values()) {
      if (
        row.partitionKey === partition &&
        row.pvid === pvid &&
        row.type === "pv"
      )
        yield row;
    }
  }
}

class FakeEmailClient {
  async beginSend(message) {
    sent.push(message);
    return { pollUntilDone: async () => ({ status: "Succeeded" }) };
  }
}

// The Lint job doesn't install the API's packages, so the Azure SDKs are
// answered before Node looks for them, and the lookup is swapped in the cache.
const SDKS = {
  "@azure/data-tables": { TableClient: FakeTableClient },
  "@azure/communication-email": { EmailClient: FakeEmailClient },
};
const load = Module._load;
const geoService = require.resolve("../shared/geo-service");
const saved = {};
let track;

beforeAll(() => {
  for (const [name, value] of Object.entries(ENV)) {
    saved[name] = process.env[name];
    process.env[name] = value;
  }
  Module._load = function (request, ...rest) {
    return Object.hasOwn(SDKS, request)
      ? SDKS[request]
      : load.call(this, request, ...rest);
  };
  require.cache[geoService] = {
    id: geoService,
    filename: geoService,
    loaded: true,
    exports: { lookupPlace: async () => place, warmGeo: async () => {} },
  };
  delete require.cache[require.resolve("./index")];
  track = require("./index");
});

afterAll(() => {
  Module._load = load;
  delete require.cache[geoService];
  delete require.cache[require.resolve("./index")];
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

beforeEach(() => {
  tables.clear();
  sent.length = 0;
});

async function beacon(body, headers = {}) {
  const context = { log: Object.assign(() => {}, { warn: () => {} }) };
  await track(context, {
    method: "POST",
    headers: {
      "user-agent": BROWSER,
      host: "trumanbrown.com",
      "x-forwarded-for": "203.0.113.10:4321",
      ...headers,
    },
    body,
  });
  return context.res;
}

describe("/api/track", () => {
  it("stores an old resume link's visit and its clicks without emailing", async () => {
    // The resume and its alert emails came off the site on 2026-12-04.
    place = { org: "Contoso Ltd", orgKind: "org", city: "Redmond" };
    await beacon({
      type: "pv",
      sid: "s1",
      pvid: "pv1",
      path: "/",
      via: "resume",
    });
    await beacon({
      type: "ev",
      sid: "s1",
      pvid: "pv1",
      events: [
        { k: "click", v: "title:projects", t: 900 },
        { k: "copy", v: "Side projects", s: "intro", t: 1200 },
      ],
    });

    const rows = [...tables.get("pageviews").values()];
    expect(rows.find((row) => row.type === "pv")?.via).toBe("resume");
    expect(JSON.parse(rows.find((row) => row.type === "ev").evs)).toHaveLength(
      2,
    );
    expect(sent).toHaveLength(0);
  });

  it("records nothing another site's page sends through its readers' browsers", async () => {
    place = { org: "Contoso Ltd", orgKind: "org", city: "Redmond" };
    const crossSite = { "sec-fetch-site": "cross-site" };
    await beacon({ type: "pv", sid: "s4", pvid: "pv4", path: "/" }, crossSite);
    await beacon(
      {
        type: "ev",
        sid: "s4",
        pvid: "pv4",
        events: [{ k: "click", v: "a", t: 900 }],
      },
      crossSite,
    );

    expect(tables.get("pageviews")?.size ?? 0).toBe(0);
    expect(sent).toHaveLength(0);
  });
});

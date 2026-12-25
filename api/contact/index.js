const { randomUUID } = require('node:crypto');
const { TableClient } = require('@azure/data-tables');
const { visitorHash } = require('../shared/visitor-hash');
const { clientIp } = require('../shared/client-ip');
const { fromOtherSite } = require('../shared/cross-site');
const { consumeRateLimit, rateLimitAddress, takeTurn } = require('./rate-limit');
const { notify, cleanPage, isEmail } = require('./notify');

const MAX_NAME = 200;
const MAX_EMAIL = 254;
const MAX_MESSAGE = 5000;
const TABLE_NAME = 'contactmessages';
const RL_TABLE = 'contactratelimit';
const MAX_PER_HOUR = 5;
/** Row key in the rate-limit table that counts emails across all visitors. */
const NOTIFY_ROW = 'notify-all';
/** And the one that counts the hour's "more are waiting" email. */
const OVERFLOW_ROW = 'notify-more';
const RL_SALT = process.env.ANALYTICS_SALT || process.env.AZURE_STORAGE_CONNECTION_STRING || '';

// Which message of this client's hour this is, from 1, or null once it's over
// the hourly cap. Fails OPEN: any backend hiccup counts as a first message, so a legitimate message is never blocked by the
// limiter. Stores only a salted hash of the IP, never the IP itself. Old rows
// accumulate harmlessly; prune the table by hand if it ever grows.
async function takeMessageTurn(connectionString, req) {
  try {
    const hourBucket = new Date().toISOString().slice(0, 13); // YYYY-MM-DDTHH
    const ipHash = visitorHash(rateLimitAddress(clientIp(req)), '', 'contact', RL_SALT);
    const rl = TableClient.fromConnectionString(connectionString, RL_TABLE);
    await rl.createTable();

    return await takeTurn(rl, {
      partitionKey: hourBucket,
      rowKey: ipHash,
      maxCount: MAX_PER_HOUR,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    return 1; // fail open: never block a real message on a limiter error
  }
}

// True once this hour's emails across every visitor reach `max` (notify.js).
// Same table and hour buckets as the per-visitor limit, under a fixed row.
function notifyLimit(connectionString, rowKey = NOTIFY_ROW) {
  return async (max) => {
    const rl = TableClient.fromConnectionString(connectionString, RL_TABLE);
    return consumeRateLimit(rl, {
      partitionKey: new Date().toISOString().slice(0, 13),
      rowKey,
      maxCount: max,
      updatedAt: new Date().toISOString(),
    });
  };
}

module.exports = async function (context, req) {
  // Only the form on the site itself (api/shared/cross-site.js).
  if (fromOtherSite(req)) {
    context.res = {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
      body: { ok: false, errors: ['Send your message from the form on trumanbrown.com.'] },
    };
    return;
  }

  // --- Honeypot: hidden "website" field. Humans never fill it; bots do. ---
  if (req.body && req.body.website) {
    // Return fake success so the bot thinks it worked.
    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: { ok: true },
    };
    return;
  }

  // --- Input validation ---
  const name = (req.body?.name ?? '').trim();
  const email = (req.body?.email ?? '').trim();
  const message = (req.body?.message ?? '').trim();
  const page = cleanPage(req.body?.page);

  const errors = [];
  if (!name) errors.push('Name is required.');
  if (name.length > MAX_NAME) errors.push(`Name must be under ${MAX_NAME} characters.`);
  if (!email) errors.push('Email is required.');
  if (email && !isEmail(email)) errors.push('Email address looks invalid.');
  if (email.length > MAX_EMAIL) errors.push(`Email must be under ${MAX_EMAIL} characters.`);
  if (!message) errors.push('Message is required.');
  if (message.length > MAX_MESSAGE) errors.push(`Message must be under ${MAX_MESSAGE} characters.`);

  if (errors.length) {
    context.res = {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
      body: { ok: false, errors },
    };
    return;
  }

  // --- Write to Azure Table Storage ---
  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
  if (!connectionString) {
    context.log.error('Missing AZURE_STORAGE_CONNECTION_STRING env var.');
    context.res = {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
      body: { ok: false, errors: ['Contact form is not configured yet. Please try again later.'] },
    };
    return;
  }

  // --- Per-IP hourly rate limit (defense against inbox flooding) ---
  const turn = await takeMessageTurn(connectionString, req);
  if (turn === null) {
    context.res = {
      status: 429,
      headers: { 'Content-Type': 'application/json' },
      body: { ok: false, errors: ['Too many messages from your network right now. Please try again later.'] },
    };
    return;
  }

  try {
    const client = TableClient.fromConnectionString(connectionString, TABLE_NAME);

    // Partition by year-month for easy browsing; row key is reverse-timestamp
    // so newest messages sort first in Storage Explorer.
    const now = new Date();
    const partitionKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const rowKey = `${String(9999999999999 - now.getTime()).padStart(13, '0')}-${randomUUID()}`;

    const entry = {
      partitionKey,
      rowKey,
      name,
      email,
      message,
      page,
      submittedAt: now.toISOString(),
      read: false,
    };
    await client.createEntity(entry);

    // A copy to my inbox. Best effort: the message is already saved.
    const sent = await notify(entry, {
      first: turn === 1,
      limit: notifyLimit(connectionString),
      overflow: () => notifyLimit(connectionString, OVERFLOW_ROW)(1),
      log: (line) => context.log.warn(line),
    });
    if (sent !== 'sent') context.log(`Contact email ${sent}.`);

    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: { ok: true },
    };
  } catch (err) {
    context.log.error('Table Storage write failed:', err.message);
    context.res = {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
      body: { ok: false, errors: ['Failed to send message. Please try again later.'] },
    };
  }
};

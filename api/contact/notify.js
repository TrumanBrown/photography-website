// Emails me a copy of each message from the contact form, through Azure
// Communication Services. The message is already safe in Table Storage by the
// time this runs, so sending is best effort: a failure is logged and the
// visitor still sees "Message sent".
//
// Settings (SWA app settings, never in the repo):
//   CONTACT_EMAIL_CONNECTION_STRING  the Communication Services resource
//   CONTACT_EMAIL_FROM               its sender, DoNotReply@<id>.azurecomm.net
//   CONTACT_NOTIFY_TO                where the copy goes (my inbox)
// Without all three, nothing is sent.

const SITE = "trumanbrown.com";
const MAX_SUBJECT_NAME = 60;
/** Emails a whole hour may send, across every visitor: a ceiling on the bill,
    and the most an Azure-managed sending domain allows anyway. */
const MAX_PER_HOUR = 10;
/** Emails an hour that a connection's second message and later may use. The
    rest are kept for people who haven't written yet, so someone sending junk
    can't use up everyone else's (two connections could, until 2026-12-25). */
const MAX_REPEATS = 5;
/** The last email of the hour says there are more, wherever they came from. */
const LAST = MAX_PER_HOUR - 1;
const SEND_TIMEOUT_MS = 8000;

/** One line, no control characters, so a name can't break the subject. */
function oneLine(value, max) {
  const flat = Array.from(String(value ?? ""), (char) => {
    const code = char.codePointAt(0);
    return code < 32 || code === 127 ? " " : char;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 3).trimEnd()}...` : flat;
}

/** The page the form was sent from, if it looks like a path on the site. */
function cleanPage(page) {
  const value = String(page ?? "").trim();
  return /^\/[\w\-./#%~]*$/.test(value) && value.length <= 300 ? value : "";
}

/** A plain address. Nothing that would add a recipient or a header when it's
    used as a mailto: link in /admin or as this email's reply-to. */
function isEmail(value) {
  return /^[^\s@?&,;:<>()[\]"\\]+@[^\s@?&,;:<>()[\]"\\]+\.[^\s@?&,;:<>()[\]"\\]+$/.test(
    String(value ?? ""),
  );
}

/** The email for one message: to me, with the visitor as the reply-to. */
function buildNotification(
  { name, email, message, page, submittedAt },
  { from, to },
) {
  const who = oneLine(name, MAX_SUBJECT_NAME) || "someone";
  const where = cleanPage(page);
  const when = new Date(submittedAt || Date.now()).toUTCString();
  const plainText = [
    message,
    "",
    "---",
    `From ${oneLine(name, 200)} <${oneLine(email, 254)}>`,
    `Sent ${when}${where ? ` from https://${SITE}${where}` : ` from ${SITE}`}`,
    "Reply to this email to answer them.",
  ].join("\n");
  return {
    senderAddress: from,
    recipients: { to: [{ address: to }] },
    replyTo: [
      { address: oneLine(email, 254), displayName: oneLine(name, 200) },
    ],
    content: {
      subject: `New message from ${who} on ${SITE}`,
      plainText,
    },
  };
}

/** The three settings, or null when any is missing. */
function readSettings(env = process.env) {
  const connectionString = (env.CONTACT_EMAIL_CONNECTION_STRING || "").trim();
  const from = (env.CONTACT_EMAIL_FROM || "").trim();
  const to = (env.CONTACT_NOTIFY_TO || "").trim();
  return connectionString && from && to ? { connectionString, from, to } : null;
}

let client = null;
let clientFor = "";
// Loaded on first use: a top-level require of an Azure SDK once crashed a
// function at load, and SWA answered 404 with no logs (docs/azure.md).
function getClient(connectionString) {
  if (!client || clientFor !== connectionString) {
    const { EmailClient } = require("@azure/communication-email");
    client = new EmailClient(connectionString);
    clientFor = connectionString;
  }
  return client;
}

/** The hour's last email: fixed words, since anyone could have caused it. */
function buildOverflow({ from, to }) {
  return {
    senderAddress: from,
    recipients: { to: [{ address: to }] },
    content: {
      subject: `More messages are waiting on ${SITE}`,
      plainText: `More messages came in this hour than I send by email. They're all saved at https://${SITE}/admin/.`,
    },
  };
}

/**
 * Send the copy. Resolves to "sent", "skipped" (not configured or over the
 * hourly ceiling) or "failed"; never throws.
 * `limit` is an async function returning true when that many emails have gone
 * this hour. `first` is false when this connection has already written this
 * hour. `overflow` is an async function returning true once the hour's last
 * email has gone.
 */
async function notify(
  entry,
  { env = process.env, first = true, limit, overflow, log, send } = {},
) {
  const settings = readSettings(env);
  if (!settings) return "skipped";
  let email = buildNotification(entry, settings);
  try {
    if (limit && (await limit(first ? LAST : MAX_REPEATS))) {
      if (!overflow || (await overflow())) return "skipped";
      email = buildOverflow(settings);
    }
  } catch {
    // The ceiling is a guard on cost, not on the message: carry on.
  }
  const deliver =
    send ||
    ((message) => getClient(settings.connectionString).beginSend(message));
  try {
    let timer;
    await Promise.race([
      deliver(email),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("timed out")),
          SEND_TIMEOUT_MS,
        );
      }),
    ]).finally(() => clearTimeout(timer));
    return "sent";
  } catch (error) {
    log?.(
      `Contact email failed: ${error && error.message ? error.message : error}`,
    );
    return "failed";
  }
}

module.exports = {
  notify,
  buildNotification,
  buildOverflow,
  readSettings,
  getClient,
  cleanPage,
  isEmail,
  oneLine,
  MAX_PER_HOUR,
  MAX_REPEATS,
  SEND_TIMEOUT_MS,
};

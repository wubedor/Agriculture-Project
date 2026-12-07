const { normalizePhone } = require("../utils/phone");

// In-memory "inbox" that mirrors SMS the backend sends out. The demo page
// polls it so the fake phones can display replies without Africa's Talking.
// Keyed by normalized phone number. Purely for demos; resets on restart.
const outbox = new Map(); // phone -> [{ id, to, message, at }]
const MAX_PER_PHONE = 100;
let seq = 0;

function recordOutbound(to, message) {
  const phone = normalizePhone(to);
  if (!phone) return;
  const entry = { id: ++seq, to: phone, message: String(message || ""), at: Date.now() };
  const list = outbox.get(phone) || [];
  list.push(entry);
  if (list.length > MAX_PER_PHONE) list.splice(0, list.length - MAX_PER_PHONE);
  outbox.set(phone, list);
}

// Returns messages for a phone newer than `since` (an id), oldest first.
function getMessages(phone, since = 0) {
  const list = outbox.get(normalizePhone(phone)) || [];
  return list.filter((m) => m.id > since);
}

function reset() {
  outbox.clear();
  seq = 0;
}

module.exports = { recordOutbound, getMessages, reset };

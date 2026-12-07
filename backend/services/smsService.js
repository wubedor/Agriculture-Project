const { recordOutbound } = require("./demoOutbox");
const { isDemoPhone } = require("../utils/phone");

let client = null;

// Numbers in the demo range are never sent real SMS; the message is mirrored
// into the in-memory demo outbox instead (see ./demoOutbox).
function getClient() {
  const apiKey = process.env.AT_API_KEY || "";
  const username = process.env.AT_USERNAME || "sandbox";
  if (!apiKey) return null;
  if (!client) {
    const AfricasTalking = require("africastalking");
    client = AfricasTalking({ apiKey, username });
  }
  return client;
}

function normalizeRecipient(phone) {
  const raw = String(phone || "").trim().replace(/\s+/g, "");
  if (!raw) return raw;
  if (raw.startsWith("+")) return raw;
  if (raw.startsWith("0")) return "+233" + raw.slice(1);
  if (raw.startsWith("233")) return "+" + raw;
  return raw;
}

async function sendSms(to, message) {
  const allRecipients = (Array.isArray(to) ? to : [to])
    .map(normalizeRecipient)
    .filter(Boolean);

  // Mirror every outbound message so the demo page can show it as a reply.
  allRecipients.forEach((recipient) => recordOutbound(recipient, message));

  const recipients = allRecipients.filter((recipient) => !isDemoPhone(recipient));
  if (recipients.length === 0) {
    console.log("[sms demo]", { to: allRecipients, message });
    return;
  }

  const smsClient = getClient();
  if (!smsClient) {
    console.log("[sms disabled]", { to: recipients, message });
    return;
  }

  try {
    console.log("[sms sending]", { to: recipients });
    const res = await smsClient.SMS.send({ to: recipients, message });
    console.log("[sms sent]", res?.SMSMessageData?.Recipients || res?.SMSMessageData || "ok");
  } catch (err) {
    console.error("SMS send error:", err.message, { to: recipients });
  }
}

module.exports = { sendSms };

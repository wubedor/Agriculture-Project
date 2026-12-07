let client = null;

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
  const smsClient = getClient();
  const recipients = (Array.isArray(to) ? to : [to]).map(normalizeRecipient).filter(Boolean);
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

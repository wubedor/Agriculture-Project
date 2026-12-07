// Normalizes Ghanaian phone numbers to the +233... form used by Africa's Talking.
function normalizePhone(phone) {
  const raw = String(phone || "")
    .trim()
    .replace(/\s+/g, "");
  if (!raw) return "";
  if (raw.startsWith("+")) return raw;
  if (raw.startsWith("0")) return "+233" + raw.slice(1); // 024... -> +23324...
  if (raw.startsWith("233")) return "+" + raw; // 23324... -> +23324...
  return raw;
}

// Returns every equivalent form of a number so lookups match records that were
// stored before normalization existed (e.g. "024..." vs "+23324...").
function phoneVariants(phone) {  const normalized = normalizePhone(phone);
  const raw = String(phone || "")
    .trim()
    .replace(/\s+/g, "");
  const variants = new Set();

  if (normalized) variants.add(normalized);
  if (raw) variants.add(raw);

  if (normalized.startsWith("+233")) {
    const local = normalized.slice(4); // "24..."
    variants.add("0" + local);
    variants.add("233" + local);
  }

  return [...variants].filter(Boolean);
}

// Demo phones (+233000000xxx) are used by the /demo page. They must never
// receive real SMS or be matched against real marketplace users.
const DEMO_PHONE_PREFIX = "+233000000";

function isDemoPhone(phone) {
  return normalizePhone(phone).startsWith(DEMO_PHONE_PREFIX);
}

module.exports = { normalizePhone, phoneVariants, isDemoPhone, DEMO_PHONE_PREFIX };

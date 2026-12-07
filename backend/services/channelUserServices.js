const User = require("../models/User");
const { normalizePhone, phoneVariants } = require("../utils/phone");

// Returns a usable name, falling back when the stored "name" is really just a
// phone number (which happens for accounts auto-created from SMS/USSD).
function displayName(user, fallback = "") {
  const name = String(user?.name || "").trim();
  const phone = String(user?.phone || "").trim();
  if (!name) return fallback;
  if (name === phone) return fallback;
  if (/^\+?[0-9][0-9\s-]*$/.test(name)) return fallback;
  return name;
}

async function findOrCreateByPhone(phone, role, extra = {}) {
  const normalized = normalizePhone(phone);
  let user = await User.findOne({ phone: { $in: phoneVariants(normalized) } });
  if (user) {
    // Accounts created via SMS/USSD have no email or password. They can act as
    // a farmer or buyer depending on their latest message, so keep the role in
    // sync. Full web accounts keep the role they signed up with.
    if (user.role !== role && !user.email && !user.password) {
      user.role = role;
      await user.save();
    }
    return { user, created: false };
  }

  user = await User.create({
    name: extra.name || normalized,
    phone: normalized,
    role, //farmer or buyer
    location: extra.location || {},
  });
  return { user, created: true };
}

module.exports = {
  normalizePhone,
  phoneVariants,
  findOrCreateByPhone,
  displayName,
};

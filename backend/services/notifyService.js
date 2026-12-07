const Notification = require("../models/Notification");

// ==========================================
// CREATE A NOTIFICATION
// ==========================================
const createNotification = async ({
  user,
  type,
  title,
  body = "",
  counterpartyName = "",
  phone = "",
  listing = null,
  buyerRequest = null,
  interest = null,
}) => {
  if (!user || !title) return null;

  return Notification.create({
    user,
    type: type || "general",
    title,
    body,
    counterpartyName,
    phone,
    listing: listing || undefined,
    buyerRequest: buyerRequest || undefined,
    interest: interest || undefined,
  });
};

// ==========================================
// FIRE-AND-FORGET NOTIFICATION
// Never let a failed notification break
// the main request.
// ==========================================
const notify = (payload) => {
  createNotification(payload).catch((error) => {
    console.error("Notification error:", error);
  });
};

module.exports = { createNotification, notify };

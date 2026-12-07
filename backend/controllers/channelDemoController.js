const User = require("../models/User");
const Listing = require("../models/Listing");
const BuyerRequest = require("../models/BuyerRequest");
const Interest = require("../models/Interest");
const { normalizePhone } = require("../utils/phone");
const { getMessages, reset: resetOutbox } = require("../services/demoOutbox");

// Demo phones live in the +233000000xxx range and are never sent real SMS.
const DEMO_PHONE_RE = /^\+233000000/;

// GET /api/channels/demo/inbox?phone=+233...&since=<id>
// Returns SMS the backend "sent" to a demo phone so the fake phone can render it.
const getInbox = (req, res) => {
  const phone = normalizePhone(req.query.phone || "");
  const since = Number(req.query.since) || 0;
  if (!phone) {
    return res.status(400).json({ success: false, message: "phone is required" });
  }
  return res.json({ success: true, messages: getMessages(phone, since) });
};

// POST|DELETE /api/channels/demo/reset
// Clears the outbox and removes demo data so a demo can run again cleanly.
const resetDemo = async (req, res) => {
  try {
    const users = await User.find({ phone: DEMO_PHONE_RE }).select("_id");
    const userIds = users.map((u) => u._id);

    let listings = 0;
    let buyerRequests = 0;
    let interests = 0;

    if (userIds.length) {
      const listingIds = (
        await Listing.find({ farmer: { $in: userIds } }).select("_id")
      ).map((l) => l._id);
      const requestIds = (
        await BuyerRequest.find({
          $or: [{ buyer: { $in: userIds } }, { matchedFarmer: { $in: userIds } }],
        }).select("_id")
      ).map((r) => r._id);

      const interestFilters = [
        { sender: { $in: userIds } },
        { recipient: { $in: userIds } },
      ];
      if (listingIds.length) interestFilters.push({ listing: { $in: listingIds } });
      if (requestIds.length)
        interestFilters.push({ buyerRequest: { $in: requestIds } });

      interests = (await Interest.deleteMany({ $or: interestFilters })).deletedCount;

      if (listingIds.length) {
        listings = (await Listing.deleteMany({ _id: { $in: listingIds } })).deletedCount;
      }
      if (requestIds.length) {
        buyerRequests = (
          await BuyerRequest.deleteMany({ _id: { $in: requestIds } })
        ).deletedCount;
      }

      await User.deleteMany({ _id: { $in: userIds } });
    }

    resetOutbox();

    return res.json({
      success: true,
      cleared: { listings, buyerRequests, interests },
    });
  } catch (err) {
    console.error("Demo reset error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getInbox, resetDemo };

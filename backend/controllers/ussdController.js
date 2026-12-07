const { findOrCreateByPhone, normalizePhone } = require("../services/channelUserServices");
const Listing = require("../models/Listing");
const BuyerRequest = require("../models/BuyerRequest");
const {
  matchListingToPendingRequests,
  matchBuyerRequest,
} = require("../services/matchingService");
const { sendSms } = require("../services/smsService");
const { isDemoPhone } = require("../utils/phone");

const UNITS = { "1": "kg", "2": "bags", "3": "crates", "4": "tonnes" };

function parseUnit(input) {
  const v = String(input || "").trim().toLowerCase();
  return UNITS[v] || (["kg", "bags", "crates", "tonnes", "bag", "crate", "tonne"].includes(v) ? (v === "bag" ? "bags" : v === "crate" ? "crates" : v === "tonne" ? "tonnes" : v) : null);
}

function con(msg) {
  return `CON ${msg}`;
}
function end(msg) {
  return `END ${msg}`;
}

async function createSell(phone, crop, quantity, unit, price, town) {
  const { user } = await findOrCreateByPhone(phone, "farmer");
  const listing = await Listing.create({
    farmer: user._id,
    demo: isDemoPhone(phone),
    crop,
    quantity,
    unit,
    minPrice: price,
    location: { town, region: town },
    status: "active",
    expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
  });
  const result = await matchListingToPendingRequests(listing._id);
  if (!result?.matched) {
    await sendSms(phone, `AgriConnect: Listing saved for ${crop}, ${quantity}${unit} @ GHS ${price} in ${town}. We will SMS you when a buyer matches.`);
  }
  return result;
}

async function createBuy(phone, crop, quantity, unit, price, town) {
  const { user } = await findOrCreateByPhone(phone, "buyer");
  const request = await BuyerRequest.create({
    buyer: user._id,
    demo: isDemoPhone(phone),
    crop,
    quantity,
    unit,
    maxPrice: price,
    location: { town, region: town },
    pickupRadius: 50,
    status: "pending",
  });
  const result = await matchBuyerRequest(request._id);
  if (!result?.matched) {
    await sendSms(phone, `AgriConnect: Request saved for ${crop}, ${quantity}${unit} @ GHS ${price} in ${town}. We will SMS you when a farmer matches.`);
  }
  return result;
}

const handleUssd = async (req, res) => {
  res.set("Content-Type", "text/plain");
  try {
    const phone = normalizePhone(req.body.phoneNumber || req.body.from || "");
    if (!/^\+?\d{7,15}$/.test(phone)) {
      return res.send(end("Invalid phone number. Please try again."));
    }
    const text = String(req.body.text || "").trim();
    const parts = text === "" ? [] : text.split("*");

    if (parts.length === 0) {
      return res.send(con("Welcome to AgriConnect\n1. Sell produce\n2. Buy produce"));
    }

    const action = parts[0];
    if (!["1", "2"].includes(action)) {
      return res.send(end("Invalid option. Dial again."));
    }
    const label = action === "1" ? "sell" : "buy";

    if (parts.length === 1) return res.send(con(`Enter crop to ${label} (e.g. Yam):`));

    const crop = String(parts[1] || "").trim().toLowerCase();
    if (!crop) return res.send(end("Crop is required. Dial again."));

    if (parts.length === 2) return res.send(con("Enter quantity (e.g. 100):"));
    const quantity = Number(parts[2]);
    if (!Number.isFinite(quantity) || quantity <= 0) return res.send(end("Invalid quantity. Dial again."));

    if (parts.length === 3) return res.send(con("Select unit:\n1. kg\n2. bags\n3. crates\n4. tonnes"));
    const unit = parseUnit(parts[3]);
    if (!unit) return res.send(end("Invalid unit. Dial again."));

    if (parts.length === 4) return res.send(con(action === "1" ? "Enter minimum price (GHS):" : "Enter maximum price (GHS):"));
    const price = Number(parts[4]);
    if (!Number.isFinite(price) || price < 0) return res.send(end("Invalid price. Dial again."));

    if (parts.length === 5) return res.send(con("Enter town (e.g. Kumasi):"));
    const town = String(parts[5] || "").trim(); // parts[6] is the confirm choice
    if (!town) return res.send(end("Town is required. Dial again."));

    if (parts.length === 6) {
      const summary = `${action === "1" ? "Sell" : "Buy"} ${crop} ${quantity}${unit} @ GHS ${price} in ${town}`;
      return res.send(con(`Confirm:\n${summary}\n1. Confirm\n2. Cancel`));
    }

    const confirm = String(parts[6] || "").trim();
    if (confirm !== "1") return res.send(end("Cancelled."));

    if (action === "1") {
      const result = await createSell(phone, crop, quantity, unit, price, town);
      return res.send(end(result?.matched ? "Listing saved. Match found! You will get SMS details." : "Listing saved. We will SMS you when a buyer matches."));
    }

    const result = await createBuy(phone, crop, quantity, unit, price, town);
    return res.send(end(result?.matched ? "Request saved. Match found! You will get SMS details." : "Request saved. We will SMS you when a farmer matches."));
  } catch (err) {
    console.error("USSD error:", err);
    return res.send(end("System error. Please try again."));
  }
};

module.exports = { handleUssd };

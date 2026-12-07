const {
  findOrCreateByPhone,
  normalizePhone,
  phoneVariants,
  displayName,
} = require("../services/channelUserServices");
const User = require("../models/User");
const Listing = require("../models/Listing");
const BuyerRequest = require("../models/BuyerRequest");
const {
  matchListingToPendingRequests,
  matchBuyerRequest,
} = require("../services/matchingService");
const { sendSms } = require("../services/smsService");
const { isDemoPhone } = require("../utils/phone");

const ALLOWED_UNITS = ["kg", "tonnes", "bags", "crates"];

// Accepts flexible formats, e.g.:
//   "SELL MAIZE 500KG 3.60 KUMASI"
//   "SELL MAIZE 500 kg GHS 3.60 Kumasi"
//   "BUY YAM 100 BAG 50 KUMASI"
//   "SELL MAIZE 20 tonnes 4.00 Cape Coast"
const UNIT_ALIASES = {
  kg: "kg",
  kgs: "kg",
  kilogram: "kg",
  kilograms: "kg",
  bag: "bags",
  bags: "bags",
  crate: "crates",
  crates: "crates",
  tonne: "tonnes",
  tonnes: "tonnes",
  ton: "tonnes",
  tons: "tonnes",
};

function normalizeUnitToken(token) {
  return UNIT_ALIASES[String(token || "").toLowerCase()] || null;
}

function parseNumberToken(token) {
  const cleaned = String(token || "").replace(/,/g, "");
  if (!/^[0-9]+(?:\.[0-9]+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

// Splits a token like "500KG", "100bags" or "500" into quantity + unit.
function parseQuantityToken(token) {
  const match = String(token || "").match(
    /^([0-9]+(?:[.,][0-9]+)?)([a-zA-Z]+)?$/
  );
  if (!match) return null;
  const quantity = parseNumberToken(match[1]);
  if (quantity === null) return null;
  let unit = "";
  if (match[2]) {
    unit = normalizeUnitToken(match[2]);
    if (!unit) return null;
  }
  return { quantity, unit };
}

// Strips currency markers so "GHS 3.60", "GH₵3.60", "₵3.60", "3.60 cedis"
// all become "3.60".
function cleanSmsText(text) {
  return String(text || "")
    .replace(/GH[SC]/gi, " ")
    .replace(/GH[₵¢]/g, " ")
    .replace(/[₵¢]/g, " ")
    .replace(/\bcedis?\b/gi, " ")
    .replace(/@/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseSms(text) {
  const tokens = cleanSmsText(text).split(/\s+/).filter(Boolean);
  const action = (tokens[0] || "").toUpperCase();
  const crop = (tokens[1] || "").toLowerCase();
  const rest = tokens.slice(2);

  let quantity = NaN;
  let unit = "";
  let price = NaN;
  const townParts = [];
  let expected = "quantity";

  for (const token of rest) {
    if (expected === "quantity") {
      const parsed = parseQuantityToken(token);
      if (parsed) {
        quantity = parsed.quantity;
        unit = parsed.unit;
        expected = "unit-or-price";
        continue;
      }
      expected = "town";
      townParts.push(token);
      continue;
    }

    if (expected === "unit-or-price") {
      const nextUnit = normalizeUnitToken(token);
      if (nextUnit) {
        if (!unit) unit = nextUnit;
        expected = "price";
        continue;
      }
      const nextPrice = parseNumberToken(token);
      if (nextPrice !== null) {
        price = nextPrice;
        expected = "town";
        continue;
      }
      expected = "town";
      townParts.push(token);
      continue;
    }

    if (expected === "price") {
      const nextPrice = parseNumberToken(token);
      if (nextPrice !== null) {
        price = nextPrice;
        expected = "town";
        continue;
      }
      expected = "town";
      townParts.push(token);
      continue;
    }

    townParts.push(token);
  }

  return {
    action,
    crop,
    quantity,
    unit,
    price,
    town: townParts.join(" ").trim(),
  };
}

function validateSms(msg, from) {
  if (!from) return "Missing sender phone";
  if (!["SELL", "BUY"].includes(msg.action)) {
    return "Format: SELL CROP QTY UNIT PRICE TOWN or BUY CROP QTY UNIT PRICE TOWN";
  }
  if (!msg.crop) return "Crop is required";
  if (!Number.isFinite(msg.quantity) || msg.quantity <= 0) return "Quantity must be a number > 0";
  if (!ALLOWED_UNITS.includes(msg.unit)) return "Unit must be kg, tonnes, bags, or crates";
  if (!Number.isFinite(msg.price) || msg.price < 0) return "Price must be a number >= 0";
  if (!msg.town) return "Town is required";
  return null;
}

const CONNECT_YES = ["YES", "Y", "OK", "CONNECT"];
const CONNECT_NO = ["NO", "N", "CANCEL", "DECLINE"];

// Handles a YES/NO reply to a "Match! ... Reply YES to connect" SMS.
// On YES we share both parties' contact details; on NO we close the offer.
async function handleConnectDecision(from, accept) {
  const user = await User.findOne({ phone: { $in: phoneVariants(from) } });
  if (!user) {
    await sendSms(
      from,
      "AgriConnect: No pending match found. Text SELL or BUY to start."
    );
    return;
  }

  const request = await BuyerRequest.findOne({
    status: "matched",
    connectStatus: "pending",
    $or: [{ buyer: user._id }, { matchedFarmer: user._id }],
  })
    .sort({ updatedAt: -1 })
    .populate("buyer", "name phone")
    .populate("matchedFarmer", "name phone")
    .populate("matchedListing", "crop quantity unit minPrice location");

  if (!request) {
    await sendSms(
      from,
      "AgriConnect: No pending match to confirm. Text SELL or BUY to start."
    );
    return;
  }

  const listing = request.matchedListing;
  const crop = listing?.crop || request.crop;
  const quantity = listing?.quantity ?? request.quantity;
  const unit = listing?.unit || request.unit;
  const price = listing?.minPrice ?? request.maxPrice;
  const buyerPhone = request.buyer?.phone;
  const farmerPhone = request.matchedFarmer?.phone;
  const buyerName = displayName(request.buyer) || "Your buyer";
  const farmerName = displayName(request.matchedFarmer) || "Your farmer";

  if (!accept) {
    request.connectStatus = "declined";
    await request.save();
    await sendSms(from, "AgriConnect: Match cancelled. We will keep looking.");

    const otherPhone =
      String(request.buyer?._id) === String(user._id) ? farmerPhone : buyerPhone;
    if (otherPhone && otherPhone !== from) {
      await sendSms(
        otherPhone,
        `AgriConnect: The other party declined the ${crop} match. We will keep looking.`
      );
    }
    return;
  }

  request.connectStatus = "connected";
  request.connectedAt = new Date();
  await request.save();

  if (buyerPhone) {
    await sendSms(
      buyerPhone,
      `AgriConnect: Connected! ${farmerName} (${farmerPhone}) has ${crop} ${quantity}${unit} @ GHS ${price}. Call to arrange.`
    );
  }
  if (farmerPhone) {
    await sendSms(
      farmerPhone,
      `AgriConnect: Connected! ${buyerName} (${buyerPhone}) wants ${crop} ${quantity}${unit} @ GHS ${price}. Call to arrange.`
    );
  }
}

const handleInboundSms = async (req, res) => {
  try {
    const from = normalizePhone(req.body.from || req.body.phoneNumber || ""); // Africa's Talking sender number
    const text = (req.body.text || "").trim();

    // Guard against malformed senders (e.g. a missing "from") so we never
    // create junk users/listings with a literal "undefined" phone number.
    if (!/^\+?\d{7,15}$/.test(from)) {
      console.warn("Inbound SMS with invalid sender:", { from, text });
      return res.status(200).send("OK");
    }

    const upper = text.toUpperCase().replace(/[^A-Z]/g, "");
    if (CONNECT_YES.includes(upper)) {
      await handleConnectDecision(from, true);
      return res.status(200).send("OK");
    }
    if (CONNECT_NO.includes(upper)) {
      await handleConnectDecision(from, false);
      return res.status(200).send("OK");
    }

    const msg = parseSms(text);
    const error = validateSms(msg, from);
    if (error) {
      console.warn("Invalid inbound SMS:", error, { from, text });
      if (from) await sendSms(from, `AgriConnect: ${error}. Example: SELL MAIZE 500KG 3.60 Kumasi`);
      return res.status(200).send("OK");
    }

    if (msg.action === "SELL") {
      const { user } = await findOrCreateByPhone(from, "farmer");
      const listing = await Listing.create({
        farmer: user._id,
        demo: isDemoPhone(from),
        crop: msg.crop,
        quantity: msg.quantity,
        unit: msg.unit,
        minPrice: msg.price,
        location: { town: msg.town, region: msg.town },
        status: "active",
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      });
      const result = await matchListingToPendingRequests(listing._id);
      if (!result?.matched) {
        await sendSms(
          from,
          `AgriConnect: Listing saved for ${msg.crop}, ${msg.quantity}${msg.unit} @ GHS ${msg.price} in ${msg.town}. We will SMS you when a buyer matches.`
        );
      }
      console.log("SELL handled:", { from, crop: msg.crop, matched: !!result?.matched });
    } else if (msg.action === "BUY") {
      const { user } = await findOrCreateByPhone(from, "buyer");
      const request = await BuyerRequest.create({
        buyer: user._id,
        demo: isDemoPhone(from),
        crop: msg.crop,
        quantity: msg.quantity,
        unit: msg.unit,
        maxPrice: msg.price,
        location: { town: msg.town, region: msg.town },
        pickupRadius: 50,
        status: "pending",
      });
      const result = await matchBuyerRequest(request._id);
      if (!result?.matched) {
        await sendSms(
          from,
          `AgriConnect: Request saved for ${msg.crop}, ${msg.quantity}${msg.unit} @ GHS ${msg.price} in ${msg.town}. We will SMS you when a farmer matches.`
        );
      }
      console.log("BUY handled:", { from, crop: msg.crop, matched: !!result?.matched });
    }

    return res.status(200).send("OK"); // always ACK provider
  } catch (err) {
    console.error("Inbound SMS error:", err);
    return res.status(200).send("OK");
  }
};

module.exports = { handleInboundSms, parseSms };

const Listing = require("../models/Listing");
const BuyerRequest = require("../models/BuyerRequest");
const Outreach = require("../models/Outreach");
const {
  runAgent,
  runBuyerAgent,
} = require("../agent/agentService.mjs");
const {
  findMatchingListings,
} = require("./matchingService");
const { notify } = require("./notifyService");

// ==========================================
// GUARDS
// ==========================================
const inFlight = new Set();

// The AI service keeps one shared session, so
// auto-runs are serialised to avoid clobbering
// each other.
let runQueue = Promise.resolve();

const enqueue = (task) => {
  const next = runQueue.then(task, task);
  runQueue = next.catch(() => {});
  return next;
};

const escapeRegex = (text) =>
  String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const priceFit = (minPrice, offer) => {
  const min = Number(minPrice) || 0;
  if (!(min > 0)) return 100;

  const value = Number(offer);
  if (!Number.isFinite(value)) return null;

  return Math.round(Math.min(value / min, 1) * 100);
};

// ==========================================
// AUTO-ADVISE A NEW LISTING
// Runs after a farmer lists produce. If any
// buyer requests match, the agent ranks them
// and saves an outreach draft + in-app alert.
// ==========================================
const autoAdviseForListing = async (listingId) => {
  const key = `listing:${listingId}`;

  if (inFlight.has(key)) return;
  inFlight.add(key);

  enqueue(async () => {
    try {
      const listing = await Listing.findById(listingId).populate(
        "farmer",
        "name phone role"
      );

      // Demo listings never trigger the paid AI agent.
      if (!listing || listing.demo || !listing.farmer) {
        return;
      }

      const requests = await BuyerRequest.find({
        crop: new RegExp(
          `^${escapeRegex(listing.crop.trim())}$`,
          "i"
        ),
        status: { $nin: ["cancelled", "fulfilled"] },
        demo: { $ne: true },
      }).populate("buyer", "name phone role");

      // No candidate buyers, so there is nothing to advise yet.
      if (requests.length === 0) return;

      // ==========================================
      // ALERT WAITING BUYERS (REVERSE MATCH)
      // A farmer just posted produce that buyers
      // were already waiting for. Notify each
      // matching buyer so a request posted earlier
      // still gets an alert when produce appears.
      // This runs before the AI ranking so buyers
      // are alerted even if the model call fails.
      // ==========================================
      const farmerName =
        listing.farmer.name || "A farmer";
      const farmerPhone = listing.farmer.phone || "";
      const townLabel =
        listing.location?.town || "your area";
      const priceLabel = Number(
        listing.minPrice
      ).toFixed(2);
      const alertedBuyers = new Set();

      requests.forEach((requestDoc) => {
        const buyerId = requestDoc.buyer?._id;

        if (!buyerId) return;
        if (alertedBuyers.has(String(buyerId))) return;

        alertedBuyers.add(String(buyerId));

        notify({
          user: buyerId,
          type: "listing_match",
          title: `A farmer just listed ${listing.crop} you requested`,
          body: `${farmerName} listed ${listing.quantity} ${listing.unit} of ${listing.crop} at GH₵${priceLabel}/${listing.unit} in ${townLabel}.`,
          counterpartyName: farmerName,
          phone: farmerPhone,
          listing: listing._id,
          buyerRequest: requestDoc._id,
        });
      });

      const agentListing = {
        crop: listing.crop,
        quantity: listing.quantity,
        unit: listing.unit,
        minPrice: listing.minPrice,
        location: {
          town: listing.location.town,
          region: listing.location.region,
        },
      };

      const buyerDemands = requests.map((requestDoc) => ({
        id: requestDoc._id.toString(),
        name: requestDoc.buyer?.name || "Buyer",
        crop: requestDoc.crop,
        pricePerKg: requestDoc.maxPrice,
        quantity: requestDoc.quantity,
        town: requestDoc.location.town,
        verified: true,
        fitScore: priceFit(
          listing.minPrice,
          requestDoc.maxPrice
        ),
      }));

      const result = await runAgent(
        agentListing,
        buyerDemands
      );

      if (
        !result ||
        result.success === false ||
        !Array.isArray(result.matches) ||
        result.matches.length === 0
      ) {
        return;
      }

      const matches = result.matches
        .map((match) => {
          const requestDoc = requests.find(
            (item) =>
              String(item.buyer?.name || "")
                .trim()
                .toLowerCase() ===
              String(match.buyer || "")
                .trim()
                .toLowerCase()
          );

          return {
            ...match,
            buyerId: requestDoc?.buyer?._id || null,
            requestId: requestDoc?._id || null,
            phone: requestDoc?.buyer?.phone || "",
            fitScore:
              priceFit(listing.minPrice, match.offer) ??
              match.fitScore ??
              0,
          };
        })
        .sort((a, b) => b.fitScore - a.fitScore);

      const best = matches[0];

      if (!best) return;

      const draft = String(
        result.outreachDraft || ""
      ).trim();

      await Outreach.create({
        owner: listing.farmer._id,
        ownerRole: "farmer",
        listing: listing._id,
        counterparty: best.buyerId || null,
        counterpartyName: best.buyer || "Buyer",
        counterpartyPhone: best.phone || "",
        crop: listing.crop,
        quantity: listing.quantity,
        unit: listing.unit,
        message: draft,
        channel: "chat",
        status: "drafted",
        notes: matches
          .slice(0, 5)
          .map(
            (match) =>
              `${match.buyer || "Buyer"} (${Math.round(
                match.fitScore || 0
              )}%): ${match.reason || "matched"}`
          )
          .join(" | "),
      });

      notify({
        user: listing.farmer._id,
        type: "ai_match",
        title: `AI found ${matches.length} buyer${
          matches.length === 1 ? "" : "s"
        } for your ${listing.crop}`,
        body: `Best match: ${best.buyer}. ${
          draft
            ? `Draft ready: ${draft.slice(0, 140)}`
            : "Open your AI Agent to review the match."
        }`,
        counterpartyName: best.buyer || "Buyer",
        phone: best.phone || "",
        listing: listing._id,
      });
    } catch (error) {
      console.error(
        "Auto agent (listing) error:",
        error
      );
    } finally {
      inFlight.delete(key);
    }
  });
};

// ==========================================
// AUTO-ADVISE A NEW BUYER REQUEST
// Runs after a buyer posts a request. Saves a
// sourcing draft + in-app alert when farmers
// match.
// ==========================================
const autoAdviseForBuyerRequest = async (
  requestId
) => {
  const key = `request:${requestId}`;

  if (inFlight.has(key)) return;
  inFlight.add(key);

  enqueue(async () => {
    try {
      const request = await BuyerRequest.findById(
        requestId
      ).populate("buyer", "name phone role");

      if (!request || request.demo || !request.buyer) {
        return;
      }

      const candidates =
        await findMatchingListings(request);

      if (candidates.length === 0) return;

      const agentRequest = {
        crop: request.crop,
        quantity: request.quantity,
        unit: request.unit,
        maxPrice: request.maxPrice,
        location: {
          town: request.location.town,
          region: request.location.region,
        },
        pickupRadius: request.pickupRadius,
        description: request.description,
        requiredBy: request.requiredBy,
      };

      const agentListings = candidates.map(
        ({ listing, distanceKm, fitScore }) => ({
          id: listing._id.toString(),
          farmer:
            listing.farmer?.name || "Farmer",
          crop: listing.crop,
          quantity: listing.quantity,
          unit: listing.unit,
          pricePerKg: listing.minPrice,
          town: listing.location?.town,
          region: listing.location?.region,
          distanceKm,
          fitScore,
        })
      );

      const result = await runBuyerAgent(
        agentRequest,
        agentListings
      );

      const best = candidates[0];

      if (!best?.listing?.farmer) return;

      const listing = best.listing;
      const farmer = listing.farmer;

      const fallbackDraft =
        `Hello ${farmer.name || "Farmer"}, I saw your ` +
        `${listing.crop} listing on AgriConnect: ` +
        `${listing.quantity} ${listing.unit} at ` +
        `GH₵${Number(listing.minPrice).toFixed(2)}/` +
        `${listing.unit} in ${
          listing.location?.town || "your area"
        }. I need ${request.quantity} ${
          request.unit
        } and would like to arrange pickup or delivery. ` +
        `Is it still available? Thank you.`;

      const draft = String(
        result?.outreachDraft || fallbackDraft
      ).trim();

      await Outreach.create({
        owner: request.buyer._id,
        ownerRole: "buyer",
        buyerRequest: request._id,
        counterparty: farmer._id || null,
        counterpartyName: farmer.name || "Farmer",
        counterpartyPhone: farmer.phone || "",
        crop: request.crop,
        quantity: request.quantity,
        unit: request.unit,
        message: draft,
        channel: "chat",
        status: "drafted",
        notes: candidates
          .slice(0, 5)
          .map(
            ({ listing: item, fitScore }) =>
              `${
                item.farmer?.name || "Farmer"
              } (${Math.round(fitScore || 0)}%): ${
                item.quantity
              } ${item.unit} @ GH₵${Number(
                item.minPrice
              ).toFixed(2)}`
          )
          .join(" | "),
      });

      notify({
        user: request.buyer._id,
        type: "ai_match",
        title: `AI found ${candidates.length} farmer${
          candidates.length === 1 ? "" : "s"
        } for your ${request.crop} request`,
        body: `Best match: ${
          farmer.name || "Farmer"
        } in ${listing.location?.town || "your area"}. ${
          draft
            ? `Draft ready: ${draft.slice(0, 140)}`
            : "Open your AI Agent to review the match."
        }`,
        counterpartyName: farmer.name || "Farmer",
        phone: farmer.phone || "",
        buyerRequest: request._id,
      });
    } catch (error) {
      console.error(
        "Auto agent (buyer request) error:",
        error
      );
    } finally {
      inFlight.delete(key);
    }
  });
};

module.exports = {
  autoAdviseForListing,
  autoAdviseForBuyerRequest,
};

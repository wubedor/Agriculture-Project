const Conversation = require("../models/Conversation");

// ==========================================
// STABLE KEY FOR A PAIR OF USERS
// ==========================================
const pairKeyFor = (userA, userB) =>
  [String(userA), String(userB)].sort().join("_");

// ==========================================
// FIND OR CREATE A CONVERSATION
// ==========================================
const findOrCreateConversation = async ({
  userA,
  userB,
  listing = null,
  buyerRequest = null,
  subject = "",
}) => {
  const pairKey = pairKeyFor(userA, userB);

  let conversation = await Conversation.findOne({
    pairKey,
  });

  if (!conversation) {
    conversation = await Conversation.create({
      pairKey,
      participants: [userA, userB],
      listing: listing || null,
      buyerRequest: buyerRequest || null,
      subject,
      lastMessageAt: new Date(),
    });

    return conversation;
  }

  // Attach context the first time it becomes available.
  let changed = false;

  if (listing && !conversation.listing) {
    conversation.listing = listing;
    changed = true;
  }

  if (buyerRequest && !conversation.buyerRequest) {
    conversation.buyerRequest = buyerRequest;
    changed = true;
  }

  if (subject && !conversation.subject) {
    conversation.subject = subject;
    changed = true;
  }

  if (changed) {
    await conversation.save();
  }

  return conversation;
};

module.exports = { pairKeyFor, findOrCreateConversation };

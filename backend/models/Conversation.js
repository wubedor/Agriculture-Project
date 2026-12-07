const mongoose = require("mongoose");

// ==========================================
// CONVERSATION
// One in-app chat thread between two users.
// pairKey keeps a single thread per pair so
// buyers and farmers always land in the same
// conversation regardless of who opens it.
// ==========================================

const conversationSchema = new mongoose.Schema(
  {
    pairKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],

    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Listing",
      default: null,
    },

    buyerRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BuyerRequest",
      default: null,
    },

    subject: {
      type: String,
      trim: true,
      default: "",
    },

    lastMessage: {
      type: String,
      trim: true,
      default: "",
    },

    lastSender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

module.exports = mongoose.model(
  "Conversation",
  conversationSchema
);

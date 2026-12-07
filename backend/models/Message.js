const mongoose = require("mongoose");

// ==========================================
// MESSAGE
// A single message in an in-app conversation.
// sender is null for assistant/system messages.
// ==========================================

const messageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    senderRole: {
      type: String,
      enum: ["farmer", "buyer", "assistant", "system"],
      default: "system",
    },

    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },

    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  {
    timestamps: true,
  }
);

messageSchema.index({ conversation: 1, createdAt: 1 });

module.exports = mongoose.model("Message", messageSchema);

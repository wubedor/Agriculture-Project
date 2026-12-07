const mongoose = require("mongoose");

const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const Listing = require("../models/Listing");
const BuyerRequest = require("../models/BuyerRequest");

const {
  findOrCreateConversation,
} = require("../services/chatService");
const { notify } = require("../services/notifyService");
const {
  runChatAssistant,
} = require("../agent/agentService.mjs");

const isValidId = (value) =>
  mongoose.isValidObjectId(value);

const isParticipant = (conversation, userId) =>
  (conversation.participants || []).some(
    (participant) =>
      String(participant._id || participant) ===
      String(userId)
  );

const populateConversation = (query) =>
  query
    .populate(
      "participants",
      "name phone role location"
    )
    .populate(
      "listing",
      "crop quantity unit minPrice location status"
    )
    .populate(
      "buyerRequest",
      "crop quantity unit maxPrice location status"
    );

// ==========================================
// LIST MY CONVERSATIONS
// ==========================================
const listConversations = async (req, res) => {
  try {
    const userId = req.user._id;

    const conversations = await populateConversation(
      Conversation.find({
        participants: userId,
      })
    )
      .sort({ lastMessageAt: -1 })
      .limit(100)
      .lean();

    const withUnread = await Promise.all(
      conversations.map(async (conversation) => {
        const unread = await Message.countDocuments(
          {
            conversation: conversation._id,
            sender: { $ne: userId },
            readBy: { $ne: userId },
          }
        );

        return { ...conversation, unread };
      })
    );

    return res.status(200).json({
      success: true,
      conversations: withUnread,
    });
  } catch (error) {
    console.error(
      "List conversations error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Server error while loading conversations.",
    });
  }
};

// ==========================================
// CREATE OR OPEN A CONVERSATION
// ==========================================
const createConversation = async (req, res) => {
  try {
    const {
      counterpartyId,
      listingId,
      buyerRequestId,
      subject,
    } = req.body;

    if (!isValidId(counterpartyId)) {
      return res.status(400).json({
        success: false,
        message:
          "A valid counterparty is required.",
      });
    }

    if (
      String(counterpartyId) ===
      String(req.user._id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "You cannot start a conversation with yourself.",
      });
    }

    const counterparty = await User.findById(
      counterpartyId
    );

    if (!counterparty) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    let listing = null;
    let buyerRequest = null;
    let subjectText = String(subject || "").trim();

    if (isValidId(listingId)) {
      listing = await Listing.findById(listingId);

      if (listing && !subjectText) {
        subjectText = `${listing.crop} listing`;
      }
    }

    if (isValidId(buyerRequestId)) {
      buyerRequest = await BuyerRequest.findById(
        buyerRequestId
      );

      if (buyerRequest && !subjectText) {
        subjectText = `${buyerRequest.crop} request`;
      }
    }

    if (!subjectText) {
      subjectText = `Chat with ${
        counterparty.name || "AgriConnect user"
      }`;
    }

    const conversation =
      await findOrCreateConversation({
        userA: req.user._id,
        userB: counterparty._id,
        listing: listing?._id || null,
        buyerRequest:
          buyerRequest?._id || null,
        subject: subjectText,
      });

    const populated =
      await populateConversation(
        Conversation.findById(
          conversation._id
        )
      );

    return res.status(200).json({
      success: true,
      conversation: populated,
    });
  } catch (error) {
    console.error(
      "Create conversation error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Server error while opening the conversation.",
    });
  }
};

// ==========================================
// GET A CONVERSATION'S MESSAGES
// ==========================================
const getMessages = async (req, res) => {
  try {
    const conversation =
      await populateConversation(
        Conversation.findById(req.params.id)
      ).lean();

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found.",
      });
    }

    if (!isParticipant(conversation, req.user._id)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not part of this conversation.",
      });
    }

    const messages = await Message.find({
      conversation: conversation._id,
    })
      .sort({ createdAt: 1 })
      .limit(300)
      .lean();

    await Message.updateMany(
      {
        conversation: conversation._id,
        readBy: { $ne: req.user._id },
      },
      { $addToSet: { readBy: req.user._id } }
    );

    return res.status(200).json({
      success: true,
      conversation,
      messages,
    });
  } catch (error) {
    console.error("Get messages error:", error);

    return res.status(500).json({
      success: false,
      message:
        "Server error while loading messages.",
    });
  }
};

// ==========================================
// SEND A MESSAGE
// ==========================================
const sendMessage = async (req, res) => {
  try {
    const text = String(
      req.body.text || ""
    ).trim();

    if (!text) {
      return res.status(400).json({
        success: false,
        message: "Message text is required.",
      });
    }

    if (text.length > 4000) {
      return res.status(400).json({
        success: false,
        message:
          "Message is too long (max 4000 characters).",
      });
    }

    const conversation = await Conversation.findById(
      req.params.id
    ).populate(
      "participants",
      "name phone role"
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found.",
      });
    }

    if (!isParticipant(conversation, req.user._id)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not part of this conversation.",
      });
    }

    const message = await Message.create({
      conversation: conversation._id,
      sender: req.user._id,
      senderRole:
        req.user.role === "buyer"
          ? "buyer"
          : "farmer",
      text,
      readBy: [req.user._id],
    });

    conversation.lastMessage = text.slice(0, 200);
    conversation.lastMessageAt = new Date();
    conversation.lastSender = req.user._id;

    await conversation.save();

    const senderName =
      req.user.name ||
      (req.user.role === "buyer"
        ? "Buyer"
        : "Farmer");

    conversation.participants.forEach(
      (participant) => {
        if (
          String(participant._id) ===
          String(req.user._id)
        ) {
          return;
        }

        notify({
          user: participant._id,
          type: "message",
          title: `New message from ${senderName}`,
          body: text.slice(0, 140),
          counterpartyName: senderName,
          phone: req.user.phone || "",
          listing: conversation.listing,
          buyerRequest:
            conversation.buyerRequest,
        });
      }
    );

    return res.status(201).json({
      success: true,
      message,
    });
  } catch (error) {
    console.error("Send message error:", error);

    return res.status(500).json({
      success: false,
      message:
        "Server error while sending the message.",
    });
  }
};

// ==========================================
// SUGGEST A REPLY (AI DRAFT ONLY)
// ==========================================
const suggestReply = async (req, res) => {
  try {
    const conversation =
      await populateConversation(
        Conversation.findById(req.params.id)
      ).lean();

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found.",
      });
    }

    if (!isParticipant(conversation, req.user._id)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not part of this conversation.",
      });
    }

    const other = (conversation.participants || []).find(
      (participant) =>
        String(participant._id) !==
        String(req.user._id)
    );

    const recent = await Message.find({
      conversation: conversation._id,
    })
      .sort({ createdAt: -1 })
      .limit(12)
      .lean();

    recent.reverse();

    const context = {
      currentUser: {
        name: req.user.name,
        role: req.user.role,
      },
      counterparty: other
        ? {
            name: other.name,
            role: other.role,
            location: other.location,
          }
        : null,
      listing: conversation.listing
        ? {
            crop: conversation.listing.crop,
            quantity:
              conversation.listing.quantity,
            unit: conversation.listing.unit,
            minPrice:
              conversation.listing.minPrice,
            town:
              conversation.listing.location
                ?.town,
            region:
              conversation.listing.location
                ?.region,
          }
        : null,
      buyerRequest: conversation.buyerRequest
        ? {
            crop: conversation.buyerRequest.crop,
            quantity:
              conversation.buyerRequest.quantity,
            unit: conversation.buyerRequest.unit,
            maxPrice:
              conversation.buyerRequest.maxPrice,
            town:
              conversation.buyerRequest.location
                ?.town,
            region:
              conversation.buyerRequest.location
                ?.region,
          }
        : null,
      recentMessages: recent.map((item) => ({
        from: item.sender
          ? String(item.sender) ===
            String(req.user._id)
            ? "me"
            : "them"
          : item.senderRole,
        text: item.text,
      })),
      instruction: String(
        req.body.instruction || ""
      ).slice(0, 500),
    };

    const result = await runChatAssistant(
      context
    );

    return res.status(200).json({
      success: true,
      draft: result?.draft || "",
    });
  } catch (error) {
    console.error(
      "Suggest reply error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Could not generate a suggestion right now.",
    });
  }
};

module.exports = {
  listConversations,
  createConversation,
  getMessages,
  sendMessage,
  suggestReply,
};

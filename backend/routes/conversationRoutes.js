const express = require("express");

const {
  listConversations,
  createConversation,
  getMessages,
  sendMessage,
  suggestReply,
} = require("../controllers/conversationController");

const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// All my conversations
router.get("/", protect, listConversations);

// Open (or create) a conversation
router.post("/", protect, createConversation);

// Messages in one conversation
router.get("/:id/messages", protect, getMessages);

// Send a message
router.post("/:id/messages", protect, sendMessage);

// AI draft suggestion (does not send)
router.post("/:id/assistant", protect, suggestReply);

module.exports = router;

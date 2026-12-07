const express = require("express");
const { handleInboundSms } = require("../controllers/channelSmsController");
const { handleUssd } = require("../controllers/ussdController");
const { getInbox, resetDemo } = require("../controllers/channelDemoController");

const router = express.Router();

// Real Africa's Talking webhooks
router.post("/sms/inbound", handleInboundSms);
router.post("/ussd", handleUssd);

// Demo helpers used by the /demo fake-phone page
router.get("/demo/inbox", getInbox);
router.post("/demo/reset", resetDemo);
router.delete("/demo/reset", resetDemo);

module.exports = router;

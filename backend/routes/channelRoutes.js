const express = require("express");
const { handleInboundSms } = require("../controllers/channelSmsController");
const { handleUssd } = require("../controllers/ussdController");

const router = express.Router();
router.post("/sms/inbound", handleInboundSms);
router.post("/ussd", handleUssd);
module.exports = router;

const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config();

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const listingRoutes = require("./routes/listingRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const buyerRequestRoutes = require("./routes/buyerRequestRoutes");
const agentRoutes = require("./routes/agentRoutes");
const outreachRoutes = require("./routes/outreachRoutes");
const interestRoutes = require("./routes/interestRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const channelRoutes = require("./routes/channelRoutes");
const conversationRoutes = require("./routes/conversationRoutes");

const app = express();

// ==========================================
// CORS CONFIGURATION
// ==========================================
const allowedOrigins = [
  "https://agriculture-project-iit5.vercel.app",
  "https://agricproject.vercel.app",
  "https://agriculture-project-pz8n.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://10.133.75.252:5173",
];

if (process.env.CLIENT_URL) {
  allowedOrigins.push(process.env.CLIENT_URL);
}

// The /demo page is served by this same backend, so allow its own origin.
const SELF_PORT = process.env.PORT || 5000;
allowedOrigins.push(
  `http://localhost:${SELF_PORT}`,
  `http://127.0.0.1:${SELF_PORT}`
);
if (process.env.RENDER_EXTERNAL_URL) {
  allowedOrigins.push(process.env.RENDER_EXTERNAL_URL);
}

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.warn("Blocked CORS origin:", origin);
      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// ==========================================
// MIDDLEWARE
// ==========================================
app.use(express.json());
// Africa's Talking posts SMS/USSD callbacks as form-encoded data.
app.use(express.urlencoded({ extended: true }));

// ==========================================
// HEALTH CHECK
// ==========================================
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "AgriConnect AI backend is running",
  });
});

app.get("/api", (req, res) => {
  res.status(200).json({
    success: true,
    message: "AgriConnect AI API is running",
    routes: [
      "/api/auth",
      "/api/listings",
      "/api/dashboard",
      "/api/buyer-requests",
      "/api/agent",
      "/api/channels",
    ],
  });
});

// ==========================================
// ROUTES
// ==========================================
app.use("/api/auth", authRoutes);
app.use("/api/listings", listingRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/buyer-requests", buyerRequestRoutes);
app.use("/api/agent", agentRoutes);
app.use("/api/outreach", outreachRoutes);
app.use("/api/interests", interestRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/channels", channelRoutes);
app.use("/api/conversations", conversationRoutes);

// ==========================================
// DEMO PAGE (fake phones for SMS + USSD demos)
// Open at /demo — no Africa's Talking account needed.
// ==========================================
app.use("/demo", express.static(path.join(__dirname, "public", "demo")));

// ==========================================
// UNKNOWN API ROUTE
// ==========================================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================
app.use((err, req, res, next) => {
  console.error("SERVER ERROR:", err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

// ==========================================
// SERVER
// ==========================================
const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (!process.env.MONGO_URI && !process.env.MONGODB_URI) {
      throw new Error("Missing MONGO_URI/MONGODB_URI environment variable");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("Missing JWT_SECRET environment variable");
    }

    await connectDB();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`AgriConnect AI server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start AgriConnect AI server:", error);
    process.exit(1);
  }
}

startServer();

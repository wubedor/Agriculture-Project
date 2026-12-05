const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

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

const app = express();

<<<<<<< HEAD
const allowedOrigins = [
  "https://agriculture-project-iit5.vercel.app",
  "https://agricproject.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://10.133.75.252:5173",
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.warn("Blocked CORS origin:", origin);
      return callback(new Error("Origin not allowed by CORS"));
    },
=======
// ==========================================
// CORS CONFIGURATION
// ==========================================
const allowedOrigins = [
  "https://agriculture-project-pz8n.vercel.app",
  "http://localhost:5173",
];

if (process.env.CLIENT_URL) {
  allowedOrigins.push(process.env.CLIENT_URL);
}

app.use(
  cors({
    origin: allowedOrigins,
>>>>>>> 1de1d13178a101ea65b30ba5e6b940a6ccbefb7c
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

<<<<<<< HEAD
=======
// ==========================================
// MIDDLEWARE
// ==========================================
>>>>>>> 1de1d13178a101ea65b30ba5e6b940a6ccbefb7c
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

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
    ],
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/listings", listingRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/buyer-requests", buyerRequestRoutes);
app.use("/api/agent", agentRoutes);
app.use("/api/outreach", outreachRoutes);
app.use("/api/interests", interestRoutes);
app.use("/api/notifications", notificationRoutes);

<<<<<<< HEAD
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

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

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("Missing MONGO_URI environment variable");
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
=======
// ==========================================
// HEALTH CHECK
// ==========================================
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "AgriConnect AI backend is running",
  });
});

// ==========================================
// UNKNOWN API ROUTE
// ==========================================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
  });
});

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================
app.use((error, req, res, next) => {
  console.error("Unhandled server error:", error);

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
});

// ==========================================
// SERVER
// ==========================================
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`AgriConnect AI server running on port ${PORT}`);
});
>>>>>>> 1de1d13178a101ea65b30ba5e6b940a6ccbefb7c

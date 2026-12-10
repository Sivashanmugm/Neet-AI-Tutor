
import "dotenv/config";
import express from "express";
import cors from "cors";

// Import API routes
import chatRoutes from "./routes/chat.routes.js";
import testRoutes from "./routes/test.routes.js";
import performanceRoutes from "./routes/performance.routes.js";

const app = express();

app.use((req, res, next) => {
  console.log(`[API REQUEST] ${req.method} ${req.url}`);
  next();
});

// =====================================================
// MIDDLEWARE
// =====================================================

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// =====================================================
// HOME ROUTE
// =====================================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "NEET AI Personal Tutor is running!",
  });
});

// =====================================================
// HEALTH CHECK
// =====================================================

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "healthy",
  });
});

// =====================================================
// CHAT AND CONVERSATION APIs
// =====================================================

app.use("/api/chat", chatRoutes);

// =====================================================
// DAILY NEET TEST APIs
// =====================================================

app.use("/api/tests", testRoutes);

// =====================================================
// PERFORMANCE DASHBOARD APIs
// =====================================================

app.use("/api/performance", performanceRoutes);

// =====================================================
// HANDLE UNKNOWN ROUTES
// =====================================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found.",
  });
});

// =====================================================
// GLOBAL ERROR HANDLER
// =====================================================

app.use((err, req, res, next) => {
  console.error("Server error:", err);

  res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
});

// =====================================================
// START SERVER
// =====================================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log("--------------------------------");
  console.log("NEET AI PERSONAL TUTOR");
  console.log(`Server running on port ${PORT}`);
  console.log("--------------------------------");
  console.log("Chat API:        /api/chat");
  console.log("Tests API:       /api/tests");
  console.log("Performance API: /api/performance");
});

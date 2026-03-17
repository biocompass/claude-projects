import express from "express";
import cors from "cors";
import path from "path";
import dotenv from "dotenv";
import { chatRouter } from "./routes/chat.js";
import { caseStudiesRouter } from "./routes/case-studies.js";
import { discoveryRouter } from "./routes/discovery.js";
import { analyticsRouter } from "./routes/analytics.js";

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || "3000", 10);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || `http://localhost:${PORT}`;

// Middleware
app.use(
  cors({
    origin: [FRONTEND_ORIGIN, "https://case-study-match.webflow.io"],
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Static files (frontend)
const publicDir = path.join(process.cwd(), "public");
app.use(express.static(publicDir));

// API Routes
app.use("/api/chat", chatRouter);
app.use("/api/case-studies", caseStudiesRouter);
app.use("/api/discovery", discoveryRouter);
app.use("/api/analytics", analyticsRouter);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    model: "claude-opus-4-6",
  });
});

// SPA fallback — serve index.html for all non-API routes
app.get("*", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`\n🚀 AI Case Study Agent running at http://localhost:${PORT}`);
  console.log(`   Model: claude-opus-4-6 (adaptive thinking + streaming)`);
  console.log(`   Webflow CMS: ${process.env.WEBFLOW_COLLECTION_ID ? "configured" : "using mock data"}`);
  console.log(`\n   Open http://localhost:${PORT} to start\n`);
});

export default app;

import "dotenv/config";
import cors from "cors";
import express from "express";
import { DB_PATH, UPLOADS_DIR, initDatabase } from "./db.js";
import { isCloudConfigured, restoreFromSupabaseIfNeeded } from "./cloud-sync.js";
import { lessonsRouter } from "./routes/lessons.js";
import { vocabRouter } from "./routes/vocab.js";
import { documentsRouter } from "./routes/documents.js";
import { aiRouter } from "./routes/ai.js";
import { adminRouter } from "./routes/admin.js";
import { statsRouter } from "./routes/stats.js";
import { mediaRouter } from "./routes/media.js";

initDatabase();
void restoreFromSupabaseIfNeeded();

const app = express();
const PORT = Number(process.env.PORT || 4000);

const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        // Allow LAN IP during iPhone local Wi-Fi testing
        cb(null, true);
      }
    },
  })
);

app.use(express.json({ limit: "10mb" }));

// Stream MP3 / PDF directly from disk (supports HTTP Range for iPhone Safari seeking!)
app.use("/uploads", express.static(UPLOADS_DIR, { acceptRanges: true }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "hanlo-backend",
    database: "SQLite (node:sqlite)",
    dbPath: DB_PATH,
    uploadsDir: UPLOADS_DIR,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    cloudConfigured: isCloudConfigured(),
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash",
    adminProtected: Boolean(process.env.ADMIN_TOKEN),
  });
});

app.use("/api/lessons", lessonsRouter);
app.use("/api/vocab", vocabRouter);
app.use("/api/documents", documentsRouter);
app.use("/api/ai", aiRouter);
app.use("/api/admin", adminRouter);
app.use("/api/stats", statsRouter);
app.use("/api/media", mediaRouter);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ HánLộ Backend chạy tại: http://localhost:${PORT}`);
  console.log(`🗄️  SQLite Database: ${DB_PATH}`);
  console.log(`📁 Thư mục tài liệu: ${UPLOADS_DIR}`);
});

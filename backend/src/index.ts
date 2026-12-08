import express, { Request, Response } from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { fileURLToPath } from "url";
import path from "path";
import env from "./config/env";
import { connectDatabase } from "./config/database";
import { errorHandler } from "./middleware/error.middleware";
import uploadRoutes from "./routes/upload.routes";
import queryRoutes from "./routes/query.routes";
import chatRoutes from "./routes/chat.routes";
import browseRoutes from "./routes/browse.routes";
import posterRoutes from "./routes/poster.routes";
import lmrRoutes from "./routes/lmr.routes";
import stitchRoutes from "./routes/stitch.routes";
import filesRoutes from "./routes/files.routes";
import speechRoutes from "./routes/speech.routes";
import analyzeRoutes from "./routes/analyze.routes";
import boardRoutes from "./routes/board.routes";
import documentTreeRoutes from "./routes/documentTree.routes";
import planRoutes from "./routes/plan.routes";

const app = express();

// Behind a reverse proxy (Caddy in deploy/), trust its X-Forwarded-For so rate
// limiting sees real client IPs. Set TRUST_PROXY=0 when exposed directly.
if (process.env.TRUST_PROXY !== "0") app.set("trust proxy", 1);

// ESM workaround for __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Middleware
// CORS - only local dev origins plus any explicitly listed in CORS_ORIGINS
// (comma-separated, e.g. "https://pragya.vercel.app"). Requests without an Origin
// header (curl, server-to-server) are allowed. Previously every origin was allowed,
// which let any website the user visited call this local API (incl. DELETE routes).
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const extraOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || LOCAL_ORIGIN.test(origin) || extraOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Accept",
    ],
    exposedHeaders: ["Content-Type"],
  }),
);
// Rate limiting: the API has no login, so cap requests per IP. AI endpoints
// (each call runs the LLM) get a tighter limit. Tune via env; 0 disables.
const apiLimit = Number(process.env.RATE_LIMIT_PER_MIN ?? 300);
const aiLimit = Number(process.env.AI_RATE_LIMIT_PER_MIN ?? 30);
const limiter = (limit: number) =>
  rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { success: false, error: "Too many requests, please slow down." },
  });
if (apiLimit > 0) app.use("/api", limiter(apiLimit));
if (aiLimit > 0) {
  const ai = limiter(aiLimit);
  for (const p of [
    "/api/query",
    "/api/chats/query",
    "/api/upload",
    "/api/lmr/generate",
    "/api/lmr/download",
    "/api/stitch/generate",
    "/api/stitch/refine",
    "/api/board/generate",
    "/api/board/action",
    "/api/posters/generate",
    "/api/plan",
    "/api/document-tree",
    "/api/analyze",
    "/api/speech",
  ]) {
    app.use(p, (req, res, next) => (req.method === "POST" ? ai(req, res, next) : next()));
  }
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.get("/", (req: Request, res: Response) => {
  res.json({
    success: true,
    message: "EduRAG Assistant API with Multilingual Support",
    version: "3.1.0",
    features: [
      "PDF page-wise processing",
      "Multi-file type support (PDF, TXT, DOCX, PPT, Images)",
      "Document preview with file streaming",
      "Stateful chat history (MongoDB)",
      "Multi-document support",
      "Multilingual support (22 Indian languages)",
      "Autonomous language detection",
      "Chat-based isolation",
      "Source citations (PDF name, page number)",
    ],
    endpoints: {
      upload: "/api/upload",
      query: "/api/query",
      files: "/api/files/:fileId",
      chats: "/api/chats",
      browse: "/api/browse",
      posters: "/api/posters",
      lmr: "/api/lmr",
      stitch: "/api/stitch",
      speech: "/api/speech/transcribe",
      health: "/api/query/health",
      stats: "/api/upload/stats",
    },
  });
});

app.use("/api/upload", uploadRoutes);
app.use("/api/query", queryRoutes);
app.use("/api/chats", chatRoutes);
app.use("/api/browse", browseRoutes);
app.use("/api/posters", posterRoutes);
app.use("/api/lmr", lmrRoutes);
app.use("/api/stitch", stitchRoutes);
app.use("/api/files", filesRoutes);
app.use("/api/speech", speechRoutes);
app.use("/api/analyze", analyzeRoutes);
app.use("/api/board", boardRoutes);
app.use("/api/document-tree", documentTreeRoutes);
app.use("/api/plan", planRoutes);

// Error handling middleware (must be last)
app.use(errorHandler);

// Initialize and start server
async function startServer() {
  // Connect to MongoDB (optional - app works without it)
  await connectDatabase();

  // Check ChromaDB connection
  try {
    const chromaResponse = await fetch(`${env.CHROMA_URL}/api/v2/heartbeat`);
    if (chromaResponse.ok) {
      console.log("ChromaDB connected");
    }
  } catch (error) {
    // ChromaDB not available - silent
  }

  // Check Ollama connection
  try {
    const ollamaUrl = env.OLLAMA_URL || "http://localhost:11434";
    const ollamaResponse = await fetch(`${ollamaUrl}/api/tags`);
    if (ollamaResponse.ok) {
      console.log("Ollama connected");
    }
  } catch (error) {
    // Ollama not available - silent
  }

  // Check Whisper availability (bundled binary for this OS or WHISPER_CLI_PATH)
  const fs = await import("fs");
  const whisperPath =
    process.env.WHISPER_CLI_PATH ||
    path.join(
      __dirname,
      "..",
      "bin",
      "whisper",
      process.platform === "win32" ? "whisper-cli.exe" : "whisper-cli",
    );
  if (fs.existsSync(whisperPath)) {
    console.log("Whisper is available");
  }

  // Start server
  app.listen(env.PORT, () => {
    console.log(`Server running on port ${env.PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});

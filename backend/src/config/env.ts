import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Load backend/.env regardless of the directory the server is started from
dotenv.config({
  path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", ".env"),
  quiet: true,
});

interface EnvConfig {
  // Server
  PORT: number;
  NODE_ENV: string;

  // ChromaDB
  CHROMA_URL: string;
  CHROMA_COLLECTION_NAME: string;

  // MongoDB
  MONGODB_URI: string;

  // File Storage
  UPLOAD_DIR: string;
  MAX_FILE_SIZE: number;

  // Chunking
  CHUNK_SIZE: number;
  CHUNK_OVERLAP: number;

  // Query Optimization
  ENABLE_QUERY_OPTIMIZATION: boolean;

  // Ollama Configuration (local AI)
  OLLAMA_URL: string;
  OLLAMA_CHAT_MODEL: string;
  OLLAMA_EMBED_MODEL: string;

  // Legacy external APIs (kept for type compatibility; not used in fully-local mode)
  OLLAMA_MODEL: string;
  GEMMA_API_KEY: string;

  // Groq API (for cloud mode - optional)
  GROQ_API_KEY: string;

  // NLLB-200 Configuration (translation service)
  NLLB_ENABLED: boolean;

  // Python Executable (for proxy services)
  PYTHON_EXECUTABLE: string;
}

// Environment values override the defaults below (e.g. from backend/.env).
// Unset or empty values fall back to the default, so the app runs with no .env.
const str = (name: string, fallback: string): string =>
  process.env[name]?.trim() || fallback;

const num = (name: string, fallback: number): number => {
  const value = Number(process.env[name]);
  return process.env[name]?.trim() && Number.isFinite(value) ? value : fallback;
};

const bool = (name: string, fallback: boolean): boolean => {
  const value = process.env[name]?.trim().toLowerCase();
  if (!value) return fallback;
  return ["1", "true", "yes", "on"].includes(value);
};

/**
 * Configuration - fully local Ollama-based system by default.
 * Groq is optional (Stitch "cloud" mode only).
 */
export const env: EnvConfig = {
  // Server
  PORT: num("PORT", 5001),
  NODE_ENV: str("NODE_ENV", "development"),

  // ChromaDB - Local vector database
  CHROMA_URL: str("CHROMA_URL", "http://localhost:8000"),
  CHROMA_COLLECTION_NAME: str("CHROMA_COLLECTION_NAME", "edu_notes"),

  // MongoDB - Local database
  MONGODB_URI: str("MONGODB_URI", "mongodb://localhost:27017/pragya"),

  // File Storage
  UPLOAD_DIR: str("UPLOAD_DIR", "./uploads"),
  MAX_FILE_SIZE: num("MAX_FILE_SIZE", 31457280), // 30MB

  // Chunking Configuration
  CHUNK_SIZE: 1000,
  CHUNK_OVERLAP: 200,

  // Query Optimization
  ENABLE_QUERY_OPTIMIZATION: true,

  // Ollama Configuration (local AI - DeepSeek R1)
  OLLAMA_URL: str("OLLAMA_URL", "http://localhost:11434"),
  OLLAMA_CHAT_MODEL: str("OLLAMA_CHAT_MODEL", "deepseek-r1:1.5b"),
  OLLAMA_EMBED_MODEL: str("OLLAMA_EMBED_MODEL", "embeddinggemma:latest"),

  // Legacy (not actively used in local-only mode)
  OLLAMA_MODEL: str("OLLAMA_CHAT_MODEL", "deepseek-r1:1.5b"),
  GEMMA_API_KEY: str("GEMMA_API_KEY", ""),

  // Groq API (for Stitch cloud mode - optional)
  GROQ_API_KEY: str("GROQ_API_KEY", ""),

  // NLLB-200 Configuration (translation)
  NLLB_ENABLED: bool("NLLB_ENABLED", true),

  // Python Executable (used when backend/proxy/ModENv is absent)
  PYTHON_EXECUTABLE: str("PYTHON_EXECUTABLE", "python3"),
};

export default env;

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Pragya** is a multilingual (22 Indian languages) educational AI platform designed to run offline. It has three independent npm projects with no root package.json and no workspace tooling. Run commands inside each folder.

- `backend/`: Express 5 + TypeScript API, ESM (`"type": "module"`), port 5001
- `frontend/`: React 19 + Vite 7 + Tailwind 4 web app, deployed to Vercel (`vercel.json` rewrites everything to SPA)
- `app/`: Expo 54 / React Native 0.81 mobile app that runs AI fully on-device (does not talk to the backend)

## Commands

There are no tests in any package (`backend` `npm test` is a stub).

```bash
# backend
npm run dev          # nodemon -> tsx src/index.ts (watches src/)
npm run build        # tsc -> dist/
npx tsc --noEmit     # type-check (tsconfig has strict: false)

# frontend
npm run dev          # vite --open (http://localhost:5173)
npm run build        # tsc && vite build  (tsc errors block the build)
npm run typecheck    # tsc --noEmit
npm run lint         # eslint, --max-warnings 0

# app
npm start            # expo start
npm run android / ios   # expo run:* (needs dev client; llama.rn is native)
npm run lint         # expo lint
```

### External services the backend expects

| Service | Port | Notes |
|---|---|---|
| MongoDB | 27017 | DB `pragya`. The backend still starts if Mongo is down. Chat-history calls check `mongoose.connection.readyState` and degrade silently. |
| ChromaDB | 8000 | `chroma run --host localhost --port 8000` |
| Ollama | 11434 | `ollama pull deepseek-r1:1.5b` (chat) and `ollama pull embeddinggemma:latest` (embeddings) |
| ComfyUI | 8188 | Only for Posters. Workflow at `backend/src/workflows/poster.json`. |
| NLLB-200 | (child process) | `backend/proxy/`: `pip install -r requirements.txt`, then `python setup_models.py` downloads to `proxy/models/nllb-200-distilled-600M`. The backend prefers the venv at `proxy/ModENv/` and falls back to `python3`. |

Speech-to-text (`speech.service.ts`) uses whisper.cpp: `WHISPER_CLI_PATH`, else `backend/bin/whisper/whisper-cli(.exe)`, else `whisper-cli` on PATH. It also needs the model at `backend/models/whisper/ggml-base.bin` and ffmpeg, and runs with `-l auto` (language detection). PPT preview uses LibreOffice (`soffice`) if found.

## Backend architecture

- **Config** lives in `src/config/env.ts`. Every value has a hardcoded default and can be overridden from `backend/.env` or the environment. `.env.example` lists every supported variable. A few are read directly instead of through `env.ts`: `FILE_STORAGE_DIR` (in `fileStorage.service.ts` and `files.routes.ts`), `CORS_ORIGINS` (in `index.ts`), and `WHISPER_CLI_PATH`.
- **Security invariants:**
  - `userId`/`sessionId`/`fileId` become filesystem path segments, so validate them with `utils/pathSafety.ts` (`[A-Za-z0-9_-]`).
  - Run external tools with `execFile`, never with a shell string.
  - CORS allows localhost plus `CORS_ORIGINS` only, and is set globally in `index.ts`. Don't add per-route `Access-Control-*` headers.
- **Layout:** `routes/*.routes.ts` → `controllers/*.controller.ts` → `services/*.service.ts`. Services are exported as singletons (`export const xService = new XService()`). Some routes contain logic inline instead of using a controller (`board.routes.ts`, `documentTree.routes.ts`, `analyze.routes.ts`). Several of them call Ollama directly with axios.
- **Mongoose models** are mostly defined inside the service or route that uses them (`chat.service.ts` → ChatHistory, `document.service.ts` → PageDocument/Document, `board.service.ts`, `stitch.service.ts`, `plan.service.ts`, `documentTree.routes.ts`). Only a few live in `src/models/`.
- **Identity:** there is no auth. `userId` and `sessionId` are client-generated strings (`frontend/src/services/chatApi.ts`: `user_<ts>_<rand>` in localStorage, `session_<ts>_<rand>`). They are passed in body or query and used as Mongo keys and filesystem path segments.

### Document / RAG pipeline

1. **Upload** (`POST /api/upload`, multer → `uploads/`)
   - `upload.controller.ts` calls `textExtractorService.extract`, which handles PDF via `pdf.service`, images via Tesseract `ocr.service`, and DOCX/PPT via mammoth/officeparser.
   - Pages go to Mongo via `documentService.storePages`.
   - `chunkingService.createChunks` splits text into ~400 tiktoken tokens with word overlap (`utils/tokenCounter.ts` `splitRecursively`).
   - Chunks are embedded with `ollamaEmbedding.service` (sequential `/api/embeddings` calls).
   - Embeddings are stored via `vectordb.service` in a **per-session Chroma collection** named `chat_<userId>_<sessionId>`. New collections use cosine distance, while older ones are squared L2. Use `vectorDBService.getDistanceSpace()` before turning distances into scores; `rerankerService.rerank` takes the space.
   - The original file is copied to `uploads/files/<userId>/<sessionId>/<fileId><ext>` for preview (`/api/files/:fileId`).
2. **Query:** there are two parallel paths. Know which one you're changing.
   - **`/api/query` and `/api/query/stream`** (`query.controller.ts` → `syncRAGPipeline.service.ts`) are **what the web chat uses**. Steps: `ollamaChatService.classifyQuery` (GREETING/SIMPLE/RAG plus an output-token estimate), then embedding, then Chroma top-K, then a prompt built against a 32k budget (`config/ragConstants.ts`), then `generateWithMaxOutput`. `/stream` streams real Ollama tokens:
     - Callbacks: `onLayer`/`onThinking`/`onText`.
     - Generation is aborted when the client disconnects.
     - GREETING/SIMPLE answers are sent in one piece.
     - Body `mentionedFileIds` (`@file` mentions) skips the classifier and filters retrieval to those files.
     - Body `grade` sets the prompt level.
     - Answers are generated in English. The UI translates each message through NLLB (`/api/chats/:id/translate`).
   - **`/api/chats/query`** (`chat.controller.ts` → `asyncRAGOrchestrator` → `decisionEngine.service.ts` → `reranker.service.ts`) supports `@filename` strict document filtering. The web UI does not call it.
3. **DeepSeek-R1 output:** contains `<think>…</think>`. `parseDeepSeekResponse` in `ollamaChat.service.ts` splits it into `thinking` and `answer`, and the frontend renders both.

### Feature → backend mapping

- **LMR** (`/api/lmr`): summary, questions, quiz and recall notes built from stored Mongo pages (`lmr.service.ts`). Results are cached in `LMRHistory`. Translation goes through NLLB, and `pdfGenerator.service` handles PDF export.
- **Stitch** (`/api/stitch`): curriculum content generation. `mode: "local"` uses `ollama.service` and `"cloud"` uses `groqStitch.service`. Translation is NLLB (local) or `groqTranslation.service` (cloud). SSE streaming is real here (`ollamaService.generateStream`).
- **Board** (`/api/board`): whiteboard AI generate/action endpoints that parse card output from Ollama, plus session CRUD.
- **Plan / document tree** (`/api/plan`, `/api/document-tree`, `/api/analyze`): Plan mode in the chat UI. The LLM extracts topic trees from session documents.
- **Posters** (`/api/posters`): an Ollama-enhanced prompt is sent to the ComfyUI queue and polled via `/history`.
- **Translation** (`nllb.service.ts`): spawns `proxy/nllb_server.py` once at import time. It uses a JSON line protocol over stdin/stdout. When the process exits it auto-restarts with exponential backoff and gives up after 5 consecutive crashes. If the model folder is missing, it doesn't spawn at all. Language codes are mapped by `languageService.toNLLBCode`.

Unused services (not imported anywhere): `embedding`, `gemini`, `smartClassifier`, `topicAnalysis`.

## Frontend architecture

- Routes are in `src/App.tsx`. Each feature page is in `src/components/<Feature>/`, except the Playground, Benchmarks and Pitch pages, which are in `src/pages/`.
- All backend calls go through `src/services/*Api.ts`. The base URL is `import.meta.env.VITE_API_URL || "http://localhost:5001"`, **without** a trailing `/api`. Stitch is the exception: it inlines its own fetches with `/api` appended.
- Markdown, math and code rendering live in `components/ui/MarkdownRenderer.tsx` (react-markdown + remark-gfm/math + rehype-katex). File preview is handled by `components/viewers/ViewerRouter.tsx`.
- `Banner.tsx` and `Badge.tsx` sit at the `frontend/` root (outside `src/`) and are imported with `../../Banner`.
- `npm run lint` must stay at 0 warnings (`--max-warnings 0`). `no-unused-vars` ignores rest siblings and `_`-prefixed names. `utils/errorMessage.ts` (`getErrorMessage`) handles `unknown` catch values.
- `frontend/ARCHITECTURE.md` diagrams the chat upload, query and session flows.

## Mobile app architecture

- Expo Router: tabs live in `app/(tabs)/`. Home is `index`. The tab file `learn.tsx` is titled "Stitch". The other tabs are `ask` and `scan`. Dev/test screens are under `app/ai-test/`.
- All AI is on-device through `services/ai/`:
  - `ModelManager` (llama.rn) runs Gemma-3-1B q4_0 for text and Sarvam-1 Q4_K_M for translation. Both are configured in `services/ai/constants.ts`.
  - `ModelDownloader` fetches the GGUF files from Hugging Face on first use.
  - `services/ai/rag/` is a local RAG stack: chunking, search engine, and an expo-sqlite document store.
  - `PDFQAService`, `CameraOCRService` (ML Kit), `ContentGenerationService` and `CBSECurriculumConfig` cover PDF Q&A, camera OCR, content generation and curriculum alignment.
- `*.web.ts` files are web-platform stubs and alternates that Metro resolves per platform.
- State is Redux Toolkit (`store/slices/aiSlice.ts`). The path alias `@/` maps to the app root.

## Docs

`docs/flow/*.md` describes each feature's flow (chat, LMR, board, stitch, poster, AI board). `docs/benchmarks/` holds the LLM and translation benchmark write-ups. `docs/ps.md` is the original hackathon problem statement, and `docs/prd.md` is the PRD. Its Groq-centric stack description is outdated; the current default is local Ollama. `SETUP_GUIDE.md` and `QUICK_START.md` use Windows `D:\Pragya` paths.

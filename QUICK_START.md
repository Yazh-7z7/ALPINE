# Pragya Quick Start - One Page Reference

> Run each `cd` command from the repository root (the folder containing `backend/`, `frontend/` and `app/`).

## 🎯 Start External Services First (Required)

Open 4 separate terminals and run:

```bash
# Terminal 1: MongoDB
docker run -d -p 27017:27017 --name pragya-mongo mongo:latest

# Terminal 2: Ollama + Models
ollama serve
# Then in another terminal: ollama pull deepseek-r1:1.5b && ollama pull embeddinggemma:latest

# Terminal 3: ChromaDB
cd backend && python3 -m pip install chromadb && chroma run --host localhost --port 8000

# Terminal 4: NLLB Service (Optional)
cd backend && python3 -m pip install -r proxy/requirements.txt
```

## 🚀 Start Development Servers (After External Services)

```bash
# Terminal 5: Backend API
cd backend
npm run dev
# Starts on port 5001

# Terminal 6: Frontend (new terminal)
cd frontend
npm run dev
# Opens at http://localhost:5173

# Terminal 7: Mobile (optional, new terminal)
cd app
npm start
# Select 'a' for Android or 'i' for iOS
```

## ✅ Verify Everything is Working

- **Backend**: http://localhost:5001 (should return JSON)
- **Frontend**: http://localhost:5173 (should load UI)
- **Pitch Page**: http://localhost:5173/pitch (demo page)

## 🗂️ Directory Reference

```
Backend:   backend/    (Express API on port 5001)
Frontend:  frontend/   (React + Vite on port 5173)
Mobile:    app/        (React Native + Expo)
```

## 📝 Key Commands

```bash
# Install dependencies
npm install (in each directory)

# Type checking
npm run typecheck (in backend/ or frontend/)

# Build for production
npm run build (in backend/ or frontend/)

# Clean everything
npm run clean (in frontend/)
```

## 🔌 All Ports at a Glance

| Service  | Port  | Status    |
| -------- | ----- | --------- |
| Frontend | 5173  | Web UI    |
| Backend  | 5001  | API       |
| Ollama   | 11434 | LLM       |
| ChromaDB | 8000  | Vector DB |
| MongoDB  | 27017 | State DB  |

## 🆘 Common Issues & Fixes

| Issue                           | Fix                                         |
| ------------------------------- | ------------------------------------------- |
| "Port already in use"           | Kill process: `taskkill /PID <id> /F`       |
| "Ollama connection refused"     | Start: `ollama serve`                       |
| "MongoDB connection refused"    | Start: `docker run -d -p 27017:27017 mongo` |
| "ModuleNotFoundError: chromadb" | Install: `python3 -m pip install chromadb`  |
| "Unknown file extension .ts"    | Check: `"type": "module"` in package.json   |

## 📚 Documentation

- Full setup guide: [SETUP_GUIDE.md](SETUP_GUIDE.md)
- Project README: [README.md](README.md)
- Architecture docs: [docs/](docs/)

---

**TL;DR**: Start 4 external services → Start 2 dev servers → Open browser → Done! 🎉

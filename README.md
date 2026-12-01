# AetherVoice AI — Real-Time Voice Assistant

Full-duplex WebSocket voice assistant built with **FastAPI**, **MongoDB (Beanie/Motor)**, **Faster-Whisper / Groq Whisper STT**, **Groq Streaming LLM**, **Kokoro-82M Neural TTS**, and an animated **Next.js App Router** frontend.

## Folder Structure

- `backend/` — FastAPI REST & WebSocket server, MongoDB schemas/repositories, JWT/Argon2 auth, and voice pipeline (`vad.py`, `stt.py`, `llm.py`, `tts.py`, `pipeline.py`).
- `frontend/` — Next.js App Router TypeScript UI (`/` landing, `/register`, `/login`, `/studio`, `/history`, `/settings`) with Framer Motion and 60fps Canvas audio visualizations.
- `docker-compose.yml` — MongoDB 7 + Backend + Frontend orchestration.

## Quick Start (Local)

1. **Start MongoDB** (or point `MONGODB_URI` in `backend/.env` to MongoDB Atlas):
   ```bash
   docker compose up -d mongodb
   ```
2. **Configure `backend/.env`** (copy from `backend/.env.example` and set `GROQ_API_KEY` + `JWT_SECRET_KEY`).
3. **Run Backend**:
   ```bash
   cd backend
   ..\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000 --reload
   ```
4. **Run Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
5. Open `http://localhost:3000`, create an organization account on `/register`, and launch `/studio`.

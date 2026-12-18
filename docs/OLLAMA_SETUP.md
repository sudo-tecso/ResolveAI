# ResolveAI — Local Ollama Setup & Hardware Benchmark (`gemma4:e4b`)

ResolveAI uses **local Ollama** (`LLM_PROVIDER=ollama`) exclusively from the **FastAPI backend**. Browser code never calls Ollama directly, and Ollama is bound locally (`http://localhost:11434`)—never exposed publicly.

## 1. Installation & Model Pull
1. Install Ollama from [ollama.com](https://ollama.com) (verified on this host: `ollama version 0.40.22`).
2. Pull the configured ResolveAI model tag (`6.6 GB`):
   ```powershell
   ollama pull gemma4:e4b
   ```
3. Verify the model is available locally:
   ```powershell
   ollama list
   ```

## 2. Backend Environment Configuration
In `.env` (server-side only):
```env
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=gemma4:e4b
OLLAMA_TIMEOUT_SECONDS=60.0
```
To swap providers or models later, change `LLM_PROVIDER` / `OLLAMA_MODEL` in `.env` and implement `LLMProvider` in [llm_gateway.py](file:///c:/Users/User/Downloads/EPI-RESOLVE/backend/app/services/llm_gateway.py)—no route changes required.

## 3. Startup & Connectivity Verification
1. Start Ollama (`ollama serve` if not already running as a Windows service).
2. Start FastAPI (`uvicorn app.main:app --reload --port 8000`).
3. Check `GET http://localhost:8000/api/v1/health` (shows `"llm": "ready (gemma4:e4b)"`).
4. Authenticated smoke test: `POST /api/v1/ai/smoke-test` (returns `status: "ok"` and `elapsed_ms`).

## 4. Hardware & Benchmark Notes (`gemma4:e4b`)
- **Model Size:** `6.6 GB` on disk (`dc35e8d9c606`).
- **Recommended Hardware:** 8 GB+ VRAM GPU (or 16 GB+ system RAM for CPU fallback).
- **Timeout Policy:** `OLLAMA_TIMEOUT_SECONDS=60.0` (returns `504` safely on timeout; health checks use a `3.0s` timeout).

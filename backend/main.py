"""
main.py — FastAPI application entry point.
Exposes a single WebSocket endpoint /ws that proxies to Gemini Live.
"""
import os
from dotenv import load_dotenv

# Load .env from project root (one level up from backend/)
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware

from gemini_handler import run_gemini_session

app = FastAPI(title="Voice Agent API", version="1.0.0")

# ── CORS ─────────────────────────────────────────────────────────────────────
cors_origin = os.getenv("CORS_ORIGIN", "http://localhost:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[cors_origin, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    return {
        "status": "ok",
        "model": os.getenv("MODEL_ID", "gemini-2.5-flash-preview-native-audio-dialog"),
    }


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """
    Main WebSocket endpoint.
    Accepts connection immediately, then delegates to the Gemini handler.
    """
    await websocket.accept()
    await run_gemini_session(websocket)


# ── Dev entrypoint ────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("BACKEND_PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)

# VoiceAgent

Real-time, bidirectional voice conversation web application powered by the Gemini 2.5 Flash Native Audio Dialog model. Press Start, speak naturally, and hear the agent respond with streamed audio — with barge-in interruption, a live transcript, and a dev metrics overlay.

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite |
| Backend | FastAPI, Python 3.10+ |
| Realtime transport | WebSocket (binary PCM + JSON control frames) |
| AI model | Gemini 2.5 Flash Native Audio Dialog (via google-genai SDK) |

---

## Project Structure

```
realtimestttts/
├── .env                        # API key and model config
├── .venv/                      # Python virtual environment
├── start_backend.sh            # Backend startup script
├── start_frontend.sh           # Frontend startup script
├── backend/
│   ├── main.py                 # FastAPI app — /health and /ws endpoints
│   ├── gemini_handler.py       # Gemini Live session bridge
│   ├── session_manager.py      # Per-connection session state
│   ├── metrics.py              # Latency and cost instrumentation
│   └── requirements.txt
└── frontend/
    ├── index.html
    ├── vite.config.js          # Vite config with WebSocket proxy
    └── src/
        ├── App.jsx
        ├── index.css           # Design system — tokens, animations, layout
        ├── components/
        │   ├── StatusIndicator.jsx
        │   ├── ControlBar.jsx
        │   ├── ConversationPanel.jsx
        │   ├── MetricsOverlay.jsx
        │   └── ErrorBanner.jsx
        ├── hooks/
        │   ├── useSession.js       # WebSocket lifecycle, event routing, reconnect
        │   ├── useAudioCapture.js  # Mic capture (16kHz PCM) + barge-in detection
        │   └── useAudioPlayback.js # Streamed PCM playback queue + interrupt clear
        └── utils/
            ├── constants.js
            └── audioUtils.js
```

---

## Prerequisites

- Node.js 18+
- Python 3.10+
- A Gemini API key with Live API access

---

## Setup

### 1. Configure environment

Edit `.env` in the project root:

```env
GEMINI_API_KEY=your_api_key_here
MODEL_ID=gemini-2.5-flash-native-audio-latest
BACKEND_PORT=8000
CORS_ORIGIN=http://localhost:5173
SYSTEM_PROMPT=You are a helpful, friendly voice assistant.
```

### 2. Install backend dependencies

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 3. Install frontend dependencies

```bash
cd frontend
npm install
```

---

## Running

Open two terminals from the project root.

**Terminal 1 — Backend**
```bash
./start_backend.sh
```
Starts FastAPI on `http://localhost:8000`. Verify with `GET /health`.

**Terminal 2 — Frontend**
```bash
./start_frontend.sh
```
Opens Vite dev server at `http://localhost:5173`.

Then open `http://localhost:5173` in your browser, allow microphone access, and click **Start Conversation**.

---

## Audio Protocol

| Direction | Sample Rate | Bit Depth | Channels | Format |
|---|---|---|---|---|
| Browser to Backend | 16,000 Hz | 16-bit | Mono | Raw PCM (little-endian) |
| Backend to Browser | 24,000 Hz | 16-bit | Mono | Raw PCM (little-endian) |

Binary WebSocket frames carry raw PCM. JSON frames carry control events (state changes, transcripts, metrics, errors).

---

## Barge-in / Interruption

Client-side RMS energy monitoring detects user speech during agent playback. When energy exceeds the threshold for 150ms, the playback queue is cleared immediately and an interrupt signal is sent to the backend, which cancels the active Gemini turn.

Threshold and hold duration are configurable in `frontend/src/utils/constants.js`.

---

## Metrics Overlay

Click the metrics button (top right of the control bar) to open the dev panel. It shows:

- Time to first audio byte (TTFA) — last and average
- Turn latency — last and average
- Interruption latency
- Audio bytes sent and received
- Estimated Gemini API cost for the session

Color coding: green below 800ms, amber 800–1500ms, red above 1500ms.

---

## Session State Machine

```
IDLE --> CONNECTING --> LISTENING --> THINKING --> SPEAKING
                        ^                              |
                        |____ INTERRUPTED <____________|
         ERROR (reachable from any state)
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `GEMINI_API_KEY` | — | Required. Your Gemini API key. |
| `MODEL_ID` | `gemini-2.5-flash-native-audio-latest` | Gemini Live model ID. |
| `BACKEND_PORT` | `8000` | Port for the FastAPI server. |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed CORS origin. |
| `SYSTEM_PROMPT` | (generic assistant) | System instruction passed to the model. |
| `EXPORT_METRICS` | `0` | Set to `1` to dump session metrics JSON to disk. |

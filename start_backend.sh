#!/bin/bash
# Start the FastAPI backend (Gemini Voice Agent)
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Activate venv
source .venv/bin/activate

echo "🚀 Starting VoiceAgent backend on http://localhost:8000"
echo "   Model: $(grep MODEL_ID .env | cut -d= -f2)"
echo ""

cd backend
python main.py

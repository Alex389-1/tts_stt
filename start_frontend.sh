#!/bin/bash
# Start the Vite frontend dev server
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/frontend"

echo "🌐 Starting VoiceAgent frontend on http://localhost:5173"
echo ""

npm run dev

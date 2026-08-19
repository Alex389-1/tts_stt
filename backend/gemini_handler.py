"""
gemini_handler.py — Bidirectional WebSocket bridge to Gemini Live API.

Echo-free continuous streaming:
- When agent is speaking, incoming mic audio is suppressed to prevent acoustic speaker feedback from confusing Gemini's VAD.
- When agent finishes speaking (turn_complete), clean mic audio streams to Gemini.
- Gemini's native VAD detects speech onset and offset cleanly on every turn.
"""
import asyncio
import json
import os
import time
import traceback

from fastapi import WebSocket, WebSocketDisconnect
from google import genai
from google.genai import types

from session_manager import SessionManager


def _make_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set in environment")
    return genai.Client(api_key=api_key)


def _build_config() -> types.LiveConnectConfig:
    system_prompt = os.getenv(
        "SYSTEM_PROMPT",
        "You are a helpful, friendly voice assistant. Respond conversationally and concisely in 1 short sentence.",
    )
    return types.LiveConnectConfig(
        response_modalities=["AUDIO"],
        system_instruction=system_prompt,
        thinking_config=types.ThinkingConfig(thinking_budget=0),
        input_audio_transcription=types.AudioTranscriptionConfig(),
        output_audio_transcription=types.AudioTranscriptionConfig(),
        realtime_input_config=types.RealtimeInputConfig(
            automatic_activity_detection=types.AutomaticActivityDetection(
                disabled=False,
                start_of_speech_sensitivity=types.StartSensitivity.START_SENSITIVITY_HIGH,
                end_of_speech_sensitivity=types.EndSensitivity.END_SENSITIVITY_HIGH,
                silence_duration_ms=100,
                prefix_padding_ms=20,
            )
        ),
    )


async def _send_json(ws: WebSocket, payload: dict):
    try:
        await ws.send_text(json.dumps(payload))
    except Exception:
        pass


async def _send_state(ws: WebSocket, state: str):
    await _send_json(ws, {"type": "state", "value": state})


async def run_gemini_session(websocket: WebSocket):
    session = SessionManager()
    model_id = os.getenv("MODEL_ID", "gemini-2.5-flash-native-audio-latest")
    client = _make_client()
    config = _build_config()

    await _send_state(websocket, "connecting")

    try:
        async with client.aio.live.connect(model=model_id, config=config) as gemini_session:
            session.activate()
            await _send_state(websocket, "listening")
            await _send_json(websocket, {
                "type": "session_ready",
                "session_id": session.session_id,
                "model": model_id,
            })
            print(f"[session {session.session_id}] Connected to Gemini Live ({model_id})")

            stop_event = asyncio.Event()
            agent_speaking = asyncio.Event()
            agent_transcript_buf: list[str] = []
            audio_bytes_received = 0
            resumed_speaking_at = None

            # ── Task 1: Browser → Gemini ──────────────────────────────
            async def browser_to_gemini():
                nonlocal audio_bytes_received, resumed_speaking_at
                try:
                    while not stop_event.is_set():
                        try:
                            message = await asyncio.wait_for(
                                websocket.receive(), timeout=0.1
                            )
                        except asyncio.TimeoutError:
                            continue
                        except (WebSocketDisconnect, RuntimeError):
                            stop_event.set()
                            break

                        # Binary frame = 16kHz PCM audio chunk
                        if "bytes" in message and message["bytes"]:
                            raw_chunk: bytes = message["bytes"]
                            chunk: bytes = raw_chunk

                            # While agent speaks, zero-pad instead of dropping to keep PCM timeline continuous
                            if agent_speaking.is_set():
                                chunk = b"\x00" * len(chunk)
                            elif resumed_speaking_at is None:
                                resumed_speaking_at = time.monotonic()

                            audio_bytes_received += len(chunk)
                            session.metrics.record_audio_sent(len(chunk))

                            if session.metrics.total_audio_bytes_sent % (640 * 25) < len(chunk):
                                print(f"[WS] received audio: {len(raw_chunk)} bytes")
                                print(f"[AUDIO STATE] agent_speaking = {agent_speaking.is_set()} chunk = {len(chunk)} (zeroed: {chunk == b'\x00' * len(chunk)})")
                                print(f"[GEMINI SEND] {len(chunk)} bytes (Total: {audio_bytes_received // 1024} KB)")

                            try:
                                await gemini_session.send_realtime_input(
                                    media=types.Blob(
                                        data=chunk,
                                        mime_type="audio/pcm;rate=16000",
                                    )
                                )
                            except Exception as send_err:
                                print(f"[session {session.session_id}] Warning: audio chunk send error: {send_err}")

                        # JSON control frame
                        elif "text" in message and message["text"]:
                            try:
                                ctrl = json.loads(message["text"])
                            except json.JSONDecodeError:
                                continue

                            ctrl_type = ctrl.get("type")

                            if ctrl_type == "interrupt":
                                print(f"[session {session.session_id}] User interrupt")
                                agent_speaking.clear()
                                agent_transcript_buf.clear()
                                await _send_state(websocket, "listening")

                            elif ctrl_type == "close":
                                stop_event.set()
                                break

                except Exception as exc:
                    print(f"[browser_to_gemini] error: {exc}")
                    traceback.print_exc()
                    stop_event.set()

            # ── Task 2: Gemini → Browser ──────────────────────────────
            async def gemini_to_browser():
                nonlocal resumed_speaking_at
                try:
                    while not stop_event.is_set():
                        async for response in gemini_session.receive():
                            if stop_event.is_set():
                                break

                            print(f"[DEBUG] raw response: {response.model_dump(exclude_none=True)}")

                            server_content = response.server_content
                            if not server_content:
                                continue

                            # ── 1. User Input Transcription ───────────────────
                            if server_content.input_transcription:
                                text = server_content.input_transcription.text or ""
                                finished = server_content.input_transcription.finished
                                if text.strip():
                                    if not agent_speaking.is_set():
                                        session.metrics.turn_started()
                                        await _send_state(websocket, "thinking")
                                    print(f"[session {session.session_id}] User: \"{text.strip()}\"")
                                    await _send_json(websocket, {
                                        "type": "transcript",
                                        "role": "user",
                                        "text": text.strip(),
                                        "partial": not finished,
                                    })

                            # ── 2. Agent Output Audio ─────────────────────────
                            if server_content.model_turn and server_content.model_turn.parts:
                                for part in server_content.model_turn.parts:
                                    if part.inline_data and part.inline_data.data:
                                        audio_bytes = part.inline_data.data
                                        if not agent_speaking.is_set():
                                            agent_speaking.set()
                                            session.metrics.first_audio_received()
                                            await _send_state(websocket, "speaking")
                                        session.metrics.record_audio_received(len(audio_bytes))
                                        await websocket.send_bytes(audio_bytes)

                            # ── 3. Agent Output Transcription ─────────────────
                            if server_content.output_transcription:
                                frag = server_content.output_transcription.text or ""
                                finished = server_content.output_transcription.finished
                                if frag.strip():
                                    agent_transcript_buf.append(frag)
                                    accumulated = "".join(agent_transcript_buf).strip()
                                    await _send_json(websocket, {
                                        "type": "transcript",
                                        "role": "agent",
                                        "text": accumulated,
                                        "partial": not finished,
                                    })
                                    if finished:
                                        print(f"[session {session.session_id}] Agent: \"{accumulated}\"")
                                        agent_transcript_buf.clear()

                            # ── 4. Interruption Detected by Gemini ────────────
                            if server_content.interrupted:
                                print(f"[STATE] Gemini detected interruption -> agent_speaking.clear() (enabling microphone)")
                                agent_speaking.clear()
                                agent_transcript_buf.clear()
                                await _send_state(websocket, "listening")

                            # ── 5. Turn Complete ──────────────────────────────
                            if server_content.turn_complete:
                                print(f"[STATE] Gemini turn complete -> agent_speaking.clear() (enabling microphone)")
                                agent_speaking.clear()
                                agent_transcript_buf.clear()
                                session.metrics.turn_completed()
                                await _send_state(websocket, "listening")
                                await _send_json(websocket, {
                                    "type": "metrics",
                                    "data": session.metrics.snapshot(),
                                })
                                if resumed_speaking_at:
                                    elapsed = time.monotonic() - resumed_speaking_at
                                    print(f"[TIMING] Turn #{session.metrics.turn_count} took {elapsed:.2f}s from resumed speech to turn_complete")
                                    resumed_speaking_at = None
                                else:
                                    print(f"[session {session.session_id}] Turn #{session.metrics.turn_count} COMPLETE -> LISTENING for next question")

                        # Re-enters receive() for the next turn when the inner iterator ends
                        if stop_event.is_set():
                            break

                except Exception as exc:
                    print(f"[gemini_to_browser] error: {exc}")
                    traceback.print_exc()
                    if not stop_event.is_set():
                        await _send_json(websocket, {
                            "type": "error",
                            "code": "SESSION_DROP",
                            "message": str(exc),
                        })
                    stop_event.set()

            await asyncio.gather(
                browser_to_gemini(),
                gemini_to_browser(),
                return_exceptions=True,
            )

    except WebSocketDisconnect:
        print(f"[gemini_handler] WebSocket disconnected — session {session.session_id}")
    except Exception as exc:
        print(f"[gemini_handler] Fatal error: {exc}")
        traceback.print_exc()
        try:
            await _send_json(websocket, {
                "type": "error",
                "code": "API_ERROR",
                "message": str(exc),
            })
        except Exception:
            pass
    finally:
        session.deactivate()
        await _send_state(websocket, "idle")
        print(
            f"[gemini_handler] Session {session.session_id} closed. "
            f"Duration: {session.elapsed():.1f}s, Turns: {session.metrics.turn_count}"
        )

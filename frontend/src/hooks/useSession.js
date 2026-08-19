/**
 * useSession.js — WebSocket session manager for Gemini Live real-time audio.
 */
import { useState, useRef, useCallback, useEffect } from 'react';
import { useAudioCapture } from './useAudioCapture';
import { useAudioPlayback } from './useAudioPlayback';
import { SESSION_STATE, WS_IN, WS_OUT, WS_URL, ERROR_CODE } from '../utils/constants';

const MAX_RECONNECT = 3;

export function useSession() {
  const [sessionState, setSessionState] = useState(SESSION_STATE.IDLE);
  const [transcript, setTranscript] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState(null);
  const [muted, setMutedState] = useState(false);
  const [sessionId, setSessionId] = useState(null);

  const wsRef = useRef(null);
  const reconnectCountRef = useRef(0);
  const isIntentionalClose = useRef(false);
  const sessionStateRef = useRef(SESSION_STATE.IDLE);

  const { enqueue, clearQueue, resume } = useAudioPlayback();
  const { start: startCapture, stop: stopCapture, setMuted } = useAudioCapture();

  const updateState = useCallback((s) => {
    sessionStateRef.current = s;
    setSessionState(s);
  }, []);

  // ── Transcript accumulator ────────────────────────────────────────────────
  const upsertTranscript = useCallback((role, text, partial) => {
    setTranscript(prev => {
      const last = prev[prev.length - 1];
      const entry = {
        id: (last && last.role === role && last.partial)
          ? last.id
          : Date.now() + Math.random(),
        role,
        text,
        partial,
        timestamp: new Date(),
      };
      if (last && last.role === role && last.partial) {
        return [...prev.slice(0, -1), entry];
      }
      return [...prev, entry];
    });
  }, []);

  // ── WebSocket lifecycle ───────────────────────────────────────────────────
  const openWebSocket = useCallback(() => {
    const ws = new WebSocket(WS_URL);
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    ws.onopen = async () => {
      reconnectCountRef.current = 0;
      setError(null);
      await resume();
      try {
        await startCapture(ws);
      } catch (err) {
        setError({ code: ERROR_CODE.MIC_DENIED, message: err.message });
        updateState(SESSION_STATE.ERROR);
        ws.close();
      }
    };

    ws.onmessage = (event) => {
      // Binary frame = 24kHz audio from Gemini
      if (event.data instanceof ArrayBuffer) {
        enqueue(event.data);
        return;
      }

      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }

      switch (msg.type) {
        case WS_IN.SESSION_READY:
          setSessionId(msg.session_id);
          break;

        case WS_IN.STATE:
          updateState(msg.value);
          break;

        case WS_IN.TRANSCRIPT:
          upsertTranscript(msg.role, msg.text, msg.partial);
          break;

        case WS_IN.METRICS:
          setMetrics(msg.data);
          break;

        case WS_IN.ERROR:
          setError({ code: msg.code, message: msg.message });
          updateState(SESSION_STATE.ERROR);
          break;

        default:
          break;
      }
    };

    ws.onerror = () => {
      if (!isIntentionalClose.current) {
        setError({ code: ERROR_CODE.NETWORK_ERROR, message: 'WebSocket connection error' });
      }
    };

    ws.onclose = () => {
      stopCapture();
      clearQueue();

      if (isIntentionalClose.current) {
        updateState(SESSION_STATE.IDLE);
        isIntentionalClose.current = false;
        return;
      }

      if (reconnectCountRef.current < MAX_RECONNECT) {
        reconnectCountRef.current += 1;
        setError({
          code: ERROR_CODE.SESSION_DROP,
          message: `Connection lost. Reconnecting (${reconnectCountRef.current}/${MAX_RECONNECT})…`,
        });
        updateState(SESSION_STATE.CONNECTING);
        setTimeout(openWebSocket, 1500 * reconnectCountRef.current);
      } else {
        setError({ code: ERROR_CODE.SESSION_DROP, message: 'Connection lost. Please try again.' });
        updateState(SESSION_STATE.ERROR);
      }
    };
  }, [resume, startCapture, stopCapture, enqueue, clearQueue, upsertTranscript, updateState]);

  // ── Public API ────────────────────────────────────────────────────────────
  const startSession = useCallback(() => {
    if (wsRef.current) return;
    isIntentionalClose.current = false;
    reconnectCountRef.current = 0;
    setTranscript([]);
    setMetrics(null);
    setError(null);
    updateState(SESSION_STATE.CONNECTING);
    openWebSocket();
  }, [openWebSocket, updateState]);

  const stopSession = useCallback(() => {
    isIntentionalClose.current = true;
    stopCapture();
    clearQueue();
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: WS_OUT.CLOSE }));
      }
      wsRef.current.close();
      wsRef.current = null;
    }
    updateState(SESSION_STATE.IDLE);
  }, [stopCapture, clearQueue, updateState]);

  const toggleMute = useCallback(() => {
    const newMuted = !muted;
    setMutedState(newMuted);
    setMuted(newMuted);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: WS_OUT.MUTE, value: newMuted }));
    }
  }, [muted, setMuted]);

  useEffect(() => () => stopSession(), [stopSession]);

  const isActive = sessionStateRef.current !== SESSION_STATE.IDLE &&
                   sessionStateRef.current !== SESSION_STATE.ERROR;

  return {
    sessionState,
    transcript,
    metrics,
    error,
    muted,
    sessionId,
    isActive,
    startSession,
    stopSession,
    toggleMute,
  };
}

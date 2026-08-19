/**
 * useAudioCapture.js — Continuous microphone capture for Gemini Live.
 *
 * Captures clean 16kHz PCM audio from microphone and streams 20ms chunks
 * continuously over WebSocket.
 */
import { useRef, useCallback, useEffect } from 'react';
import { float32ToPCM16 } from '../utils/audioUtils';
import { AUDIO } from '../utils/constants';

const SAMPLE_RATE       = AUDIO.INPUT_SAMPLE_RATE; // 16000 Hz
const CHUNK_MS          = AUDIO.CHUNK_MS;          // 20ms
const SAMPLES_PER_CHUNK = (SAMPLE_RATE * CHUNK_MS) / 1000; // 320 samples

export function useAudioCapture() {
  const streamRef     = useRef(null);
  const audioCtxRef   = useRef(null);
  const sourceRef     = useRef(null);
  const processorRef  = useRef(null);
  const gainRef       = useRef(null);
  const wsRef         = useRef(null);
  const mutedRef      = useRef(false);
  const activeRef     = useRef(false);

  const start = useCallback(async (ws) => {
    wsRef.current     = ws;
    mutedRef.current  = false;
    activeRef.current = true;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount:     1,
        sampleRate:       SAMPLE_RATE,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl:  true,
      },
    });
    streamRef.current = stream;

    const audioCtx = new (window.AudioContext || window.webkitAudioContext)({
      sampleRate: SAMPLE_RATE,
    });
    audioCtxRef.current = audioCtx;
    await audioCtx.resume();

    const source = audioCtx.createMediaStreamSource(stream);
    sourceRef.current = source;

    const bufferSize = 1024;
    const processor = audioCtx.createScriptProcessor(bufferSize, 1, 1);
    processorRef.current = processor;

    const gain = audioCtx.createGain();
    gain.gain.value = 0;
    gainRef.current = gain;

    window.__persistentMicGraph = { source, processor, gain, stream, audioCtx };

    let accumulator = new Float32Array(0);

    processor.onaudioprocess = (e) => {
      if (!activeRef.current || mutedRef.current) return;

      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      const inputData = e.inputBuffer.getChannelData(0);
      const combined = new Float32Array(accumulator.length + inputData.length);
      combined.set(accumulator);
      combined.set(inputData, accumulator.length);
      accumulator = combined;

      let chunkCount = 0;
      while (accumulator.length >= SAMPLES_PER_CHUNK) {
        const chunk = accumulator.slice(0, SAMPLES_PER_CHUNK);
        accumulator = accumulator.slice(SAMPLES_PER_CHUNK);

        const pcm = float32ToPCM16(chunk);
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(pcm);
          chunkCount++;
          if (chunkCount % 50 === 1) {
            console.log('[MIC] chunk', pcm.byteLength, 'bytes (streaming)');
          }
        }
      }
    };

    source.connect(processor);
    processor.connect(gain);
    gain.connect(audioCtx.destination);
  }, []);

  const stop = useCallback(() => {
    activeRef.current = false;
    if (sourceRef.current) {
      try { sourceRef.current.disconnect(); } catch (_) {}
      sourceRef.current = null;
    }
    if (processorRef.current) {
      try { processorRef.current.disconnect(); } catch (_) {}
      processorRef.current = null;
    }
    if (gainRef.current) {
      try { gainRef.current.disconnect(); } catch (_) {}
      gainRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      try { audioCtxRef.current.close(); } catch (_) {}
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    delete window.__persistentMicGraph;
    wsRef.current = null;
  }, []);

  const setMuted = useCallback((muted) => {
    mutedRef.current = muted;
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach(t => { t.enabled = !muted; });
    }
  }, []);

  useEffect(() => () => stop(), [stop]);

  return { start, stop, setMuted };
}

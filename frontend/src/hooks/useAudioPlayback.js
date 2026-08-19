/**
 * useAudioPlayback.js — Gapless, sample-accurate PCM audio playback.
 *
 * Uses Web Audio API's native timeline scheduling:
 * Each chunk is scheduled at `Math.max(ctx.currentTime, nextStartTime)`
 * and advances `nextStartTime` by `buffer.duration`.
 *
 * This provides zero-gap, glitch-free audio streaming without race conditions.
 */
import { useRef, useCallback, useEffect } from 'react';
import { pcm16ToFloat32 } from '../utils/audioUtils';
import { AUDIO } from '../utils/constants';

const OUTPUT_SAMPLE_RATE = AUDIO.OUTPUT_SAMPLE_RATE; // 24000 Hz from Gemini

export function useAudioPlayback() {
  const audioCtxRef = useRef(null);
  const nextStartTimeRef = useRef(0);
  const activeNodesRef = useRef([]);

  const getCtx = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)({
        sampleRate: OUTPUT_SAMPLE_RATE,
      });
      nextStartTimeRef.current = 0;
    }
    return audioCtxRef.current;
  }, []);

  /**
   * Schedule a raw PCM16 24kHz audio chunk for immediate gapless playback.
   */
  const enqueue = useCallback((arrayBuffer) => {
    if (!arrayBuffer || arrayBuffer.byteLength === 0) return;

    const ctx = getCtx();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    const float32 = pcm16ToFloat32(arrayBuffer);
    const audioBuffer = ctx.createBuffer(1, float32.length, OUTPUT_SAMPLE_RATE);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    // Schedule seamlessly on the audio timeline
    const now = ctx.currentTime;
    const startAt = Math.max(now, nextStartTimeRef.current);
    
    source.start(startAt);
    nextStartTimeRef.current = startAt + audioBuffer.duration;

    activeNodesRef.current.push(source);
    source.onended = () => {
      activeNodesRef.current = activeNodesRef.current.filter(n => n !== source);
    };
  }, [getCtx]);

  /**
   * Immediately stop all playing audio and reset the timeline (for barge-in / stop).
   */
  const clearQueue = useCallback(() => {
    activeNodesRef.current.forEach(node => {
      try { node.stop(); } catch (_) {}
    });
    activeNodesRef.current = [];

    const ctx = audioCtxRef.current;
    if (ctx && ctx.state !== 'closed') {
      nextStartTimeRef.current = ctx.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const resume = useCallback(async () => {
    const ctx = getCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  }, [getCtx]);

  useEffect(() => {
    return () => {
      clearQueue();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close();
      }
    };
  }, [clearQueue]);

  return { enqueue, clearQueue, resume };
}

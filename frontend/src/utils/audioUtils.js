/**
 * audioUtils.js — Helpers for PCM encoding/decoding and resampling
 * between Web Audio API format (Float32Array) and 16-bit PCM (ArrayBuffer)
 * needed by the Gemini Live API.
 */

/**
 * Convert a Float32Array to a 16-bit PCM ArrayBuffer (little-endian).
 */
export function float32ToPCM16(float32Buffer) {
  const pcm = new Int16Array(float32Buffer.length);
  for (let i = 0; i < float32Buffer.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Buffer[i]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return pcm.buffer;
}

/**
 * Convert raw 16-bit PCM ArrayBuffer to Float32Array.
 */
export function pcm16ToFloat32(arrayBuffer) {
  const pcm = new Int16Array(arrayBuffer);
  const float32 = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    float32[i] = pcm[i] / (pcm[i] < 0 ? 0x8000 : 0x7fff);
  }
  return float32;
}

/**
 * Linear interpolation resampling from inputRate to targetRate (16000Hz).
 */
export function downsampleTo16k(inputBuffer, inputSampleRate, targetRate = 16000) {
  if (inputSampleRate === targetRate) {
    return inputBuffer;
  }
  const ratio = inputSampleRate / targetRate;
  const newLength = Math.round(inputBuffer.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetInput = 0;

  while (offsetResult < result.length) {
    const nextOffsetInput = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetInput; i < nextOffsetInput && i < inputBuffer.length; i++) {
      accum += inputBuffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : inputBuffer[offsetInput] || 0;
    offsetResult++;
    offsetInput = nextOffsetInput;
  }
  return result;
}

/**
 * Compute RMS energy.
 */
export function computeRMS(float32Buffer) {
  if (!float32Buffer || float32Buffer.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < float32Buffer.length; i++) {
    sum += float32Buffer[i] * float32Buffer[i];
  }
  return Math.sqrt(sum / float32Buffer.length);
}

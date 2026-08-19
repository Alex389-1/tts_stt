// Session state machine values
export const SESSION_STATE = {
  IDLE: 'idle',
  CONNECTING: 'connecting',
  LISTENING: 'listening',
  THINKING: 'thinking',
  SPEAKING: 'speaking',
  INTERRUPTED: 'interrupted',
  ERROR: 'error',
};

// WebSocket message types (browser → backend)
export const WS_OUT = {
  INTERRUPT: 'interrupt',
  CLOSE: 'close',
  MUTE: 'mute',
  ACTIVITY_START: 'activity_start',
  ACTIVITY_END: 'activity_end',
};

// WebSocket event types (backend → browser)
export const WS_IN = {
  STATE: 'state',
  TRANSCRIPT: 'transcript',
  METRICS: 'metrics',
  ERROR: 'error',
  SESSION_READY: 'session_ready',
};

// Error codes
export const ERROR_CODE = {
  MIC_DENIED: 'MIC_DENIED',
  SESSION_DROP: 'SESSION_DROP',
  API_ERROR: 'API_ERROR',
  NETWORK_ERROR: 'NETWORK_ERROR',
  GEMINI_ERROR: 'GEMINI_ERROR',
};

// Audio constants
export const AUDIO = {
  INPUT_SAMPLE_RATE: 16000,
  OUTPUT_SAMPLE_RATE: 24000,
  CHUNK_MS: 20,               // 20ms chunks sent to backend
};

// WebSocket backend URL (proxied by Vite in dev)
export const WS_URL = '/ws';

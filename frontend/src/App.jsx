import { useState, useCallback } from 'react';
import { useSession } from './hooks/useSession';
import { SESSION_STATE, ERROR_CODE } from './utils/constants';
import StatusIndicator from './components/StatusIndicator';
import ControlBar from './components/ControlBar';
import ConversationPanel from './components/ConversationPanel';
import MetricsOverlay from './components/MetricsOverlay';
import ErrorBanner from './components/ErrorBanner';
import './index.css';

export default function App() {
  const [metricsVisible, setMetricsVisible] = useState(false);

  const {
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
  } = useSession();

  // Error banner action — retry or reconnect
  const handleErrorAction = useCallback(() => {
    if (error?.code === ERROR_CODE.MIC_DENIED) {
      // Guide user to browser settings — we can't re-prompt programmatically
      window.open('chrome://settings/content/microphone', '_blank');
    } else {
      startSession();
    }
  }, [error, startSession]);

  const handleDismissError = useCallback(() => {
    // Error state is managed inside useSession — stopping clears it
    stopSession();
  }, [stopSession]);

  return (
    <>
      {/* Aurora animated background */}
      <div className="aurora-bg" aria-hidden="true" />

      <div className="app">
        {/* Header */}
        <header className="app-header">
          <div className="app-logo">
            <div className="app-logo-icon" aria-hidden="true">🎙</div>
            <span className="app-logo-text">VoiceAgent</span>
          </div>
          <span className="app-model-badge">Gemini 2.5 Flash · Native Audio</span>
        </header>

        {/* Status Orb */}
        <StatusIndicator state={sessionState} />

        {/* Controls */}
        <ControlBar
          sessionState={sessionState}
          muted={muted}
          metricsVisible={metricsVisible}
          onStart={startSession}
          onStop={stopSession}
          onToggleMute={toggleMute}
          onToggleMetrics={() => setMetricsVisible(v => !v)}
        />

        {/* Session info strip (when active) */}
        {isActive && sessionId && (
          <div className="session-strip" aria-label="Session information">
            <div className="session-strip-dot" aria-hidden="true" />
            <span>Live session · {sessionId}</span>
          </div>
        )}

        {/* Transcript */}
        <ConversationPanel transcript={transcript} />
      </div>

      {/* Metrics Overlay */}
      <MetricsOverlay
        open={metricsVisible}
        onClose={() => setMetricsVisible(false)}
        metrics={metrics}
        sessionState={sessionState}
      />

      {/* Error Banner */}
      <ErrorBanner
        error={error}
        onAction={handleErrorAction}
        onDismiss={handleDismissError}
      />
    </>
  );
}

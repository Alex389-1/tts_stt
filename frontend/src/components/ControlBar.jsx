import { SESSION_STATE } from '../utils/constants';

export default function ControlBar({
  sessionState,
  muted,
  metricsVisible,
  onStart,
  onStop,
  onToggleMute,
  onToggleMetrics,
}) {
  const isActive = sessionState !== SESSION_STATE.IDLE && sessionState !== SESSION_STATE.ERROR;
  const isConnecting = sessionState === SESSION_STATE.CONNECTING;

  return (
    <div className="control-bar" role="toolbar" aria-label="Conversation controls">
      {/* Mute Button */}
      <button
        id="btn-mute"
        className={`btn-icon-round ${muted ? 'muted' : ''}`}
        onClick={onToggleMute}
        disabled={!isActive}
        aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
        title={muted ? 'Unmute' : 'Mute'}
      >
        {muted ? '🔇' : '🎤'}
      </button>

      {/* Start / Stop */}
      {!isActive ? (
        <button
          id="btn-start"
          className="btn-start-stop start"
          onClick={onStart}
          aria-label="Start voice conversation"
        >
          <span aria-hidden="true">▶</span>
          Start Conversation
        </button>
      ) : (
        <button
          id="btn-stop"
          className="btn-start-stop stop"
          onClick={onStop}
          disabled={isConnecting}
          aria-label="Stop voice conversation"
        >
          <span aria-hidden="true">■</span>
          {isConnecting ? 'Connecting…' : 'Stop'}
        </button>
      )}

      {/* Metrics Toggle */}
      <button
        id="btn-metrics"
        className={`btn-icon-round ${metricsVisible ? 'active' : ''}`}
        onClick={onToggleMetrics}
        aria-label={metricsVisible ? 'Hide metrics' : 'Show metrics'}
        title="Dev metrics"
      >
        📊
      </button>
    </div>
  );
}

import { useState, useEffect } from 'react';

function classifyLatency(ms) {
  if (ms === null || ms === undefined) return 'neutral';
  if (ms < 800)  return 'good';
  if (ms < 1500) return 'warn';
  return 'bad';
}

function MetricRow({ label, value, unit = 'ms', classifier }) {
  const display = value !== null && value !== undefined ? `${value}${unit}` : '—';
  const cls = classifier ? classifier(value) : 'neutral';
  return (
    <div className="metric-row">
      <span className="metric-label">{label}</span>
      <span className={`metric-value ${cls}`}>{display}</span>
    </div>
  );
}

function formatDuration(seconds) {
  if (seconds == null) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function MetricsOverlay({ open, onClose, metrics, sessionState }) {
  // Live session clock
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setElapsed(e => e + 1), 1000);
    return () => clearInterval(id);
  }, [open]);

  return (
    <aside
      className={`metrics-overlay ${open ? 'open' : ''}`}
      aria-label="Debug metrics panel"
      aria-hidden={!open}
    >
      <div className="metrics-header">
        <span className="metrics-title">⚡ Live Metrics</span>
        <button className="metrics-close" onClick={onClose} aria-label="Close metrics">✕</button>
      </div>

      {/* Session overview */}
      <div className="metrics-group">
        <div className="metrics-group-label">Session</div>
        <MetricRow label="Status"       value={sessionState}   unit="" classifier={null} />
        <MetricRow label="Duration"     value={formatDuration(metrics?.session_duration_s ?? elapsed)} unit="" classifier={null} />
        <MetricRow label="Turns"        value={metrics?.turn_count ?? 0} unit="" classifier={null} />
        <MetricRow label="Session ID"   value={metrics?.session_id ?? '—'} unit="" classifier={null} />
      </div>

      {/* Latency */}
      <div className="metrics-group">
        <div className="metrics-group-label">Latency</div>
        <MetricRow
          label="TTFA (last)"
          value={metrics?.ttfa_ms?.last}
          classifier={classifyLatency}
        />
        <MetricRow
          label="TTFA (avg)"
          value={metrics?.ttfa_ms?.avg}
          classifier={classifyLatency}
        />
        <MetricRow
          label="Turn latency (last)"
          value={metrics?.turn_latency_ms?.last}
          classifier={v => classifyLatency(v ? v * 0.6 : null)}
        />
        <MetricRow
          label="Turn latency (avg)"
          value={metrics?.turn_latency_ms?.avg}
          classifier={v => classifyLatency(v ? v * 0.6 : null)}
        />
        <MetricRow
          label="Interrupt latency (last)"
          value={metrics?.interrupt_latency_ms?.last}
          classifier={v => classifyLatency(v ? v * 1.5 : null)}
        />
      </div>

      {/* Audio bytes */}
      <div className="metrics-group">
        <div className="metrics-group-label">Audio</div>
        <MetricRow
          label="Sent"
          value={metrics?.audio_bytes_sent ? `${(metrics.audio_bytes_sent / 1024).toFixed(1)}` : '—'}
          unit=" KB"
          classifier={null}
        />
        <MetricRow
          label="Received"
          value={metrics?.audio_bytes_received ? `${(metrics.audio_bytes_received / 1024).toFixed(1)}` : '—'}
          unit=" KB"
          classifier={null}
        />
      </div>

      {/* Gemini cost */}
      <div className="metrics-group">
        <div className="metrics-group-label">Cost (Gemini)</div>
        <MetricRow
          label="Est. cost"
          value={metrics?.estimated_cost_usd != null
            ? `$${metrics.estimated_cost_usd.toFixed(5)}`
            : '—'}
          unit=""
          classifier={null}
        />
      </div>
    </aside>
  );
}

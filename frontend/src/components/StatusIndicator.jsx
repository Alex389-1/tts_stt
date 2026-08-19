import { SESSION_STATE } from '../utils/constants';

const STATE_CONFIG = {
  [SESSION_STATE.IDLE]:        { label: 'Ready',       icon: '🎙️' },
  [SESSION_STATE.CONNECTING]:  { label: 'Connecting',  icon: '⟳'  },
  [SESSION_STATE.LISTENING]:   { label: 'Listening',   icon: null  },
  [SESSION_STATE.THINKING]:    { label: 'Thinking',    icon: null  },
  [SESSION_STATE.SPEAKING]:    { label: 'Speaking',    icon: null  },
  [SESSION_STATE.INTERRUPTED]: { label: 'Interrupted', icon: '✋'  },
  [SESSION_STATE.ERROR]:       { label: 'Error',       icon: '⚠️'  },
};

export default function StatusIndicator({ state }) {
  const config = STATE_CONFIG[state] ?? STATE_CONFIG[SESSION_STATE.IDLE];

  const renderOrbContent = () => {
    if (state === SESSION_STATE.SPEAKING) {
      return (
        <div className="waveform" aria-hidden="true">
          {[...Array(7)].map((_, i) => (
            <div key={i} className="waveform-bar" />
          ))}
        </div>
      );
    }

    if (state === SESSION_STATE.THINKING) {
      return (
        <div className="thinking-dots" aria-hidden="true">
          <div className="thinking-dot" />
          <div className="thinking-dot" />
          <div className="thinking-dot" />
        </div>
      );
    }

    if (state === SESSION_STATE.LISTENING) {
      return <span className="orb-icon" aria-hidden="true">👂</span>;
    }

    return <span className="orb-icon" aria-hidden="true">{config.icon}</span>;
  };

  return (
    <div className="status-section" role="status" aria-live="polite" aria-label={`Status: ${config.label}`}>
      <div className="status-orb-container">
        <div className={`status-orb-ring ${state}`} />
        <div className={`status-orb ${state}`}>
          {renderOrbContent()}
        </div>
      </div>
      <span className={`status-label ${state}`}>{config.label}</span>
    </div>
  );
}

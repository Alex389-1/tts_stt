import { ERROR_CODE } from '../utils/constants';

const ERROR_META = {
  [ERROR_CODE.MIC_DENIED]: {
    icon: '🎙️',
    actionLabel: 'Retry mic access',
  },
  [ERROR_CODE.SESSION_DROP]: {
    icon: '📡',
    actionLabel: 'Reconnect',
  },
  [ERROR_CODE.API_ERROR]: {
    icon: '🤖',
    actionLabel: null,
  },
  [ERROR_CODE.NETWORK_ERROR]: {
    icon: '🌐',
    actionLabel: 'Retry',
  },
  [ERROR_CODE.GEMINI_ERROR]: {
    icon: '⚠️',
    actionLabel: null,
  },
};

export default function ErrorBanner({ error, onAction, onDismiss }) {
  const visible = !!error;
  const meta = error ? (ERROR_META[error.code] ?? { icon: '⚠️', actionLabel: null }) : null;

  return (
    <div
      className={`error-banner ${visible ? 'visible' : ''}`}
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
    >
      {error && (
        <>
          <span className="error-banner-icon" aria-hidden="true">{meta.icon}</span>
          <div className="error-banner-body">
            <div className="error-banner-code">{error.code}</div>
            <div className="error-banner-message">{error.message}</div>
          </div>
          <div className="error-banner-actions">
            {meta.actionLabel && (
              <button
                className="btn-error-action"
                onClick={onAction}
                aria-label={meta.actionLabel}
              >
                {meta.actionLabel}
              </button>
            )}
          </div>
          <button
            className="btn-dismiss"
            onClick={onDismiss}
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </>
      )}
    </div>
  );
}

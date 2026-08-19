import { useEffect, useRef } from 'react';

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function MessageBubble({ message }) {
  return (
    <div className={`message ${message.role}`} role="listitem">
      <div className="message-avatar" aria-hidden="true">
        {message.role === 'user' ? 'U' : 'A'}
      </div>
      <div>
        <div className={`message-bubble${message.partial ? ' partial' : ''}`}>
          {message.text}
          {message.partial && <span aria-hidden="true"> ▌</span>}
        </div>
        <div className="message-meta">{formatTime(message.timestamp)}</div>
      </div>
    </div>
  );
}

export default function ConversationPanel({ transcript }) {
  const bottomRef = useRef(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  return (
    <section
      className="conversation-panel"
      role="log"
      aria-label="Conversation transcript"
      aria-live="polite"
      aria-atomic="false"
    >
      {transcript.length === 0 ? (
        <div className="conversation-empty" aria-label="No messages yet">
          <div className="conversation-empty-icon" aria-hidden="true">💬</div>
          <p className="conversation-empty-text">
            Press <strong>Start Conversation</strong> and begin speaking — your conversation will appear here.
          </p>
        </div>
      ) : (
        <div role="list" style={{ display: 'contents' }}>
          {transcript.map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))}
        </div>
      )}
      <div ref={bottomRef} aria-hidden="true" />
    </section>
  );
}

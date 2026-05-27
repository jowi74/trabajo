import React from 'react';

interface MessageBubbleProps {
  sender: string;
  recipient: string;
  timestamp: string;
  subject?: string;
  content: string;
  messageId: string;
  direction?: 'inbound' | 'outbound';
  footerType?: 'ia_generated' | 'delivered';
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  sender,
  recipient,
  timestamp,
  subject,
  content,
  messageId,
  direction = 'inbound',
  footerType,
}) => {
  return (
    <div className={`msg-wrapper msg-wrapper-${direction}`}>
      <div className="msg-card">
        <div className="msg-card-header">
          <div>
            <div className="msg-card-from">{sender}</div>
            <div className="msg-card-to">De: {recipient}</div>
          </div>
          <div className="msg-card-time">
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{timestamp}</span>
          </div>
        </div>

        <div className="msg-card-body">
          {subject && <div className="msg-card-subject">{subject}</div>}
          <div className="msg-card-content">{content}</div>
        </div>

        <div className="msg-card-footer" style={{ borderTop: '1px solid #f0f0f0' }}>
          <div className="msg-card-id">ID: {messageId}</div>
          
          {footerType === 'ia_generated' && (
            <div className="msg-card-status" style={{color: '#111'}}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}>
                <rect x="3" y="11" width="18" height="10" rx="2"/><path d="M12 11V7"/><circle cx="12" cy="5" r="2"/>
                <path d="M8 16h.01M12 16h.01M16 16h.01"/>
              </svg>
              Respuesta hecha con ia
            </div>
          )}

          {footerType === 'delivered' && (
            <div className="msg-card-status" style={{color: '#6b7280'}}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7M5 13l4 4L19 7" />
              </svg>
              Entregado
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

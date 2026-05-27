import React from 'react';
import { Badge } from './Badge';

interface InboxItemProps {
  name: string;        // lead domain / company name
  subject: string;
  preview?: string;    // short excerpt of last message
  time: string;
  badge?: 'nuevo' | 'atencion' | 'sin_clasificar';
  isActive?: boolean;
}

export const InboxItem: React.FC<InboxItemProps> = ({
  name,
  subject,
  preview,
  time,
  badge,
  isActive = false,
}) => {
  const mailSvg = (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  );

  return (
    <div className={`inbox-item${isActive ? ' active' : ''}`}>
      <div className="inbox-item-left">
        <div className="inbox-item-icon">{mailSvg}</div>
        <div className="inbox-item-content">
          <div className="inbox-item-top">
            <span className="inbox-item-name">{name}</span>
            {badge === 'nuevo' && (
              <Badge label="Nuevo" variant="blue" icon={
                <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:11,height:11}}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              } />
            )}
            {badge === 'atencion' && (
              <Badge label="Requiere atención" variant="red" icon={
                <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:11,height:11}}>
                  <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
              } />
            )}
            {badge === 'sin_clasificar' && (
              <Badge label="Sin clasificar" variant="orange" icon={
                <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:11,height:11}}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                </svg>
              } />
            )}
          </div>
          <div className="inbox-item-subject">{subject}</div>
          {preview && (
            <div className="inbox-item-subject" style={{color:'#9ca3af', fontWeight:400, fontSize:'0.8rem'}}>
              {preview}
            </div>
          )}
        </div>
      </div>

      <div className="inbox-item-right">
        <div className="inbox-item-actions">
          <button title="Eliminar">
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
          <button title="Marcar como leído">
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </button>
        </div>

        <div className="inbox-item-time">
          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{time}</span>
        </div>
      </div>
    </div>
  );
};

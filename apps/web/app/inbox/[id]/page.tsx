import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MessageBubble } from '../../../components/MessageBubble';
import { AISuggestionPanel } from '../../../components/AISuggestionPanel';
import { getInboxThread, type InboxMessage } from '../../../lib/api';

const BackIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
  </svg>
);
const EyeIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
);
const ReplyIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
  </svg>
);
const InfoIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);
const ClockIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:48,height:48,color:'#9ca3af'}}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

function formatFull(iso: string) {
  return new Date(iso).toLocaleString('es-ES', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function groupByDate(messages: InboxMessage[]) {
  const groups: { date: string; messages: InboxMessage[] }[] = [];
  for (const msg of messages) {
    const ts = msg.sentAt ?? msg.receivedAt ?? '';
    const date = ts
      ? new Date(ts).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      : 'Sin fecha';
    const last = groups.at(-1);
    if (last && last.date === date) {
      last.messages.push(msg);
    } else {
      groups.push({ date, messages: [msg] });
    }
  }
  return groups;
}

// Devuelve el badge que aparece en el header de la conversación según el estado del lead
function getStatusBadge(leadStatus: string, hasInbound: boolean): {
  label: string;
  variant: 'blue' | 'red' | 'orange' | 'gray';
  spinning?: boolean;
} | null {
  if (!hasInbound) return null; // Solo outbounds: sin badge de estado
  if (leadStatus === 'MANUAL') return { label: 'Requiere acción', variant: 'red' };
  if (leadStatus === 'ENGAGED') return { label: 'En conversación', variant: 'red' };
  if (leadStatus === 'NEW' || leadStatus === 'EMAIL_SENT') return { label: 'Nuevo', variant: 'blue' };
  if (leadStatus === 'WAITING_REPLY') return { label: 'Sin clasificar', variant: 'orange' };
  return null;
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let thread;
  let messages: InboxMessage[] = [];

  try {
    const result = await getInboxThread(id);
    if (!result) notFound();
    thread = result.thread;
    messages = result.messages;
  } catch (e: unknown) {
    const status = (e as { status?: number })?.status;
    if (status === 404) notFound();
    return (
      <div className="msg-view-shell">
        <div style={{padding: '24px'}}>
          <Link href="/inbox" className="msg-back-link"><BackIcon /> Volver al Inbox</Link>
        </div>
        <div className="msg-view-content" style={{textAlign:'center', paddingTop: '60px'}}>
          <p style={{fontSize:'1.4rem', fontWeight:700, color:'#111'}}>Error al cargar la conversación</p>
          <p style={{color:'#6b7280'}}>Por favor, intenta de nuevo más tarde.</p>
        </div>
      </div>
    );
  }

  const hasInbound = messages.some((m) => m.direction === 'inbound');
  const lastMsg = messages.at(-1);
  const isWaitingReply = messages.length > 0 && lastMsg?.direction === 'outbound' && !hasInbound;
  // "Clasificando" — cuando hay inbound pero el lead sigue en estado automático sin haber cambiado a MANUAL
  const isClassifying = hasInbound && (thread.leadStatus === 'EMAIL_SENT' || thread.leadStatus === 'WAITING_REPLY');

  const statusBadge = getStatusBadge(thread.leadStatus, hasInbound);
  const groups = groupByDate(messages);

  // Determina el footerType de cada mensaje automáticamente
  function getFooterType(msg: InboxMessage): 'ia_generated' | 'delivered' | undefined {
    if (msg.direction === 'outbound') return 'delivered';
    // Los mensajes inbound no tienen footer especial (lo muestra el reverso IA si aplica)
    return undefined;
  }

  return (
    <div className="msg-view-shell">
      <div style={{padding: '16px 24px'}}>
        <Link href="/inbox" className="msg-back-link">
          <BackIcon /> Volver al Inbox
        </Link>
      </div>

      <div className="msg-view-content" style={{paddingTop: 0}}>
        {/* ── Header ─────────────────────────────────────── */}
        <div className="msg-header">
          <div className="msg-header-left">
            <h1>{thread.subject}</h1>
            <div className="msg-meta">
              <span className="company">{thread.leadName}</span>
              <span className="domain">({thread.leadDomain})</span>
              <a href={`/leads/${thread.leadId}`}>Ver detalles del lead</a>
            </div>
            {/* Badge de estado del lead */}
            {isClassifying && (
              <div style={{marginTop:8}}>
                <span className="badge badge-gray" style={{display:'inline-flex', alignItems:'center', gap:6, animation:'spin 1s linear infinite'}}>
                  <svg style={{width:12,height:12,animation:'spin 1s linear infinite'}} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                  </svg>
                  Clasificando...
                </span>
              </div>
            )}
            {!isClassifying && statusBadge && (
              <div style={{marginTop:8}}>
                <span className={`badge badge-${statusBadge.variant}`}>{statusBadge.label}</span>
              </div>
            )}
          </div>

          <div className="msg-actions">
            <button className="btn btn-outline"><EyeIcon /> Marcar como leído</button>
            {!isWaitingReply && (
              <Link href={`/inbox/${id}/reply`} className="btn btn-primary" style={{color:'#fff', textDecoration:'none'}}>
                <ReplyIcon /> Responder
              </Link>
            )}
            <AISuggestionPanel threadId={id} leadId={thread.leadId} />
          </div>
        </div>

        {/* ── Banner: Clasificación en progreso ──────────── */}
        {isClassifying && (
          <div className="alert-banner alert-blue" style={{margin:'16px 0', display:'flex', alignItems:'center', gap:10}}>
            <InfoIcon />
            <div>
              <strong>Clasificación en progreso</strong>
              <div style={{fontSize:'0.85rem', marginTop:2}}>La respuesta más reciente está siendo clasificada automáticamente.</div>
            </div>
          </div>
        )}

        {/* ── Estado: Esperando respuesta ────────────────── */}
        {isWaitingReply ? (
          <div style={{textAlign:'center', padding:'60px 0', display:'flex', flexDirection:'column', alignItems:'center', gap:16}}>
            <ClockIcon />
            <h2 style={{fontSize:'1.4rem', fontWeight:700, color:'#111', margin:0}}>Esperando respuesta</h2>
            <p style={{color:'#6b7280', margin:0, maxWidth:400}}>
              Has enviado un mensaje pero aún no hay respuesta del destinatario.<br />
              Te notificaremos cuando llegue una respuesta
            </p>
          </div>
        ) : (
          <div className="msg-container" style={{marginTop: 24}}>
            {messages.length === 0 && (
              <p style={{textAlign:'center', color:'#9ca3af', padding: '48px 0'}}>
                Sin mensajes en esta conversación.
              </p>
            )}
            {groups.map((group) => (
              <React.Fragment key={group.date}>
                <div className="date-divider"><span>{group.date}</span></div>
                {group.messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    sender={msg.fromEmail}
                    recipient={msg.toEmail}
                    timestamp={formatFull(msg.sentAt ?? msg.receivedAt ?? '')}
                    subject={msg.subject}
                    content={msg.bodyText}
                    messageId={msg.messageId}
                    direction={msg.direction}
                    footerType={getFooterType(msg)}
                  />
                ))}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

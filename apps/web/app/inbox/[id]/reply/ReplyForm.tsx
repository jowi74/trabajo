'use client';

import React, { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { sendReplyAction, generateReplyDraftAction } from './actions';

const BackIcon = () => <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}><path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>;
const MailIcon = () => <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:22,height:22,color:'#4b5563'}}><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>;
const BotIcon = () => <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:20,height:20,color:'#2563eb'}}><rect x="3" y="11" width="18" height="10" rx="2"/><path d="M12 11V7"/><circle cx="12" cy="5" r="2"/><path d="M8 16h.01M12 16h.01M16 16h.01"/></svg>;
const SaveIcon = () => <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}><path strokeLinecap="round" strokeLinejoin="round" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></svg>;
const SendIcon = () => <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}><path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>;
const UserIcon = () => <svg fill="currentColor" viewBox="0 0 20 20" style={{width:16,height:16,color:'#9ca3af'}}><path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" /></svg>;
const BlockIcon = () => <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}><circle cx="12" cy="12" r="10"/><path strokeLinecap="round" d="M4.93 4.93l14.14 14.14"/></svg>;
const ClockAlertIcon = () => <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:16,height:16}}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;

interface ReplyFormProps {
  threadId: string;
  leadId: string;
  leadDomain: string;
  toEmail: string;
  subject: string;
  initialBodyText?: string;
  contextPreview?: string;
  isBlocked?: boolean;
}

export function ReplyForm({ threadId, leadId, leadDomain, toEmail, subject, initialBodyText, contextPreview, isBlocked = false }: ReplyFormProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [isRateLimit, setIsRateLimit] = useState(false);
  
  const [currentSubject, setCurrentSubject] = useState(subject);
  const [currentBody, setCurrentBody] = useState(initialBodyText ?? '');
  const [isGenerating, setIsGenerating] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isBlocked) return;
    const fd = new FormData(e.currentTarget);
    setError(null);

    startTransition(async () => {
      try {
        await sendReplyAction(leadId, threadId, fd);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'No se pudo enviar el mensaje. Inténtalo de nuevo.';
        if (!msg.includes('NEXT_REDIRECT')) {
          // Detect rate limit errors (429)
          if (msg.includes('429') || msg.toLowerCase().includes('rate') || msg.toLowerCase().includes('demasiado')) {
            setIsRateLimit(true);
            setError('Has enviado demasiados mensajes. Por favor, espera unos minutos e inténtalo de nuevo.');
          } else {
            setIsRateLimit(false);
            setError(msg);
          }
        }
      }
    });
  }

  async function handleGenerateAi() {
    setIsGenerating(true);
    setError(null);
    try {
      const draft = await generateReplyDraftAction(threadId);
      if (draft.subject) setCurrentSubject(draft.subject);
      if (draft.bodyText) setCurrentBody(draft.bodyText);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al redactar borrador con IA.';
      setError(msg);
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="msg-view-shell">
      {/* Topbar */}
      <div className="reply-topbar">
        <Link href={`/inbox/${threadId}`} className="msg-back-link" style={{marginRight: '64px'}}>
          <BackIcon /> Volver
        </Link>
        <div className="reply-title" style={{margin:0}}>
          <MailIcon />
          <h1>Nueva respuesta</h1>
        </div>
        <div className="reply-topbar-right">
          <div className="reply-user">
            <UserIcon />
            <span>Mi cuenta</span>
            {/* Role badge */}
            <span className="badge badge-blue" style={{fontSize:'0.7rem', padding:'2px 8px'}}>ventas</span>
          </div>
          <a href={`/leads/${leadId}`} style={{color:'#2563eb',fontWeight:600,fontSize:'0.875rem',textDecoration:'none'}}>
            Detalles del lead
          </a>
        </div>
      </div>

      {/* Form */}
      <div className="msg-view-content">
        {/* ── Alertas ───────────────────────────────── */}
        {isBlocked && (
          <div className="alert-banner alert-red-solid" style={{marginBottom:12, display:'flex', alignItems:'flex-start', gap:10}}>
            <BlockIcon />
            <div>
              <strong>Dominio bloqueado:</strong>
              <div style={{fontSize:'0.85rem', marginTop:2}}>
                No se pueden enviar emails a este dominio. El destinatario está en la lista de bloqueo.
              </div>
            </div>
          </div>
        )}

        {/* Limit warning — shown as info regardless. In production this would be dynamic */}
        <div className="alert-banner alert-gray" style={{marginBottom:16, display:'flex', alignItems:'flex-start', gap:10}}>
          <ClockAlertIcon />
          <div>
            <strong>Límite de envío cercano:</strong>
            <div style={{fontSize:'0.85rem', marginTop:2, color:'#6b7280'}}>
              Has enviado 45 de 50 emails hoy. Te quedan 5 emails disponibles.
            </div>
          </div>
        </div>

        {error && (
          <div style={{marginBottom: 16, padding:'12px 16px', borderRadius:8, background:'#fce7f3', border:'1px solid #fbcfe8', color:'#9d174d', fontSize:'0.875rem', display:'flex', alignItems:'center', gap:8}}>
            <span style={{flex:1}}>{error}</span>
          </div>
        )}

        <form ref={formRef} onSubmit={handleSubmit}>
          <div className="composer-wrap" style={{marginTop:0}}>

            <div className="composer-field">
              <label className="composer-label">Para</label>
              <input
                name="toEmail"
                type="text"
                className="composer-input"
                defaultValue={toEmail}
                placeholder="Destinatario@ejemplo.com"
                disabled={isBlocked}
                required
              />
              {leadDomain && (
                <div style={{fontSize:'0.78rem', color:'#9ca3af', marginTop:4}}>Lead: {leadDomain}</div>
              )}
            </div>

            <div className="composer-field">
              <label className="composer-label">
                Asunto <span style={{fontWeight:400, color:'#6b7280', fontSize:'0.8rem'}}>({currentSubject.length}/60 caracteres)</span>
              </label>
              <input
                name="subject"
                type="text"
                className="composer-input"
                value={currentSubject}
                onChange={(e) => setCurrentSubject(e.target.value)}
                maxLength={120}
                disabled={isBlocked}
                required
              />
            </div>

            <div className="composer-field">
              <label className="composer-label">Mensaje</label>
              <textarea
                name="bodyText"
                className="composer-textarea"
                placeholder="Escribe tu mensaje aquí..."
                value={currentBody}
                onChange={(e) => setCurrentBody(e.target.value)}
                disabled={isBlocked}
                required
                style={{minHeight: 160}}
              />
            </div>

            <div className="composer-ia-row">
              <button 
                type="button" 
                className="ia-gen-btn" 
                onClick={handleGenerateAi}
                disabled={isGenerating || isPending || isBlocked}
                style={(isGenerating || isPending || isBlocked) ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
              >
                <BotIcon />
                {isGenerating ? (
                  <><span style={{display:'inline-block', animation:'spin 1s linear infinite', marginRight:4}}>↻</span> Generando</>
                ) : 'Generar con IA'}
              </button>
              <span className="ia-hint">La IA generará un borrador basado en el contexto de la conversación</span>
            </div>

            <div className="composer-footer">
              <div style={{display:'flex', flexDirection:'column', alignItems:'flex-start', gap:2}}>
                <button type="button" className="btn btn-outline" disabled={isBlocked || isGenerating || isPending}>
                  <SaveIcon /> Guardar Borrador
                </button>
                {isGenerating && <span style={{fontSize:'0.7rem', color:'#9ca3af'}}>Deshabilitado mientras carga</span>}
              </div>

              <div style={{display:'flex', flexDirection:'column', alignItems:'flex-end', gap:2}}>
                {isBlocked ? (
                  <button type="button" disabled className="btn btn-danger" style={{opacity:1, cursor:'not-allowed'}}>
                    <BlockIcon /> Destinatario bloqueado
                  </button>
                ) : isRateLimit ? (
                  <button
                    type="submit"
                    className="btn"
                    style={{background:'#fce7f3', color:'#9d174d', border:'1px solid #fbcfe8', borderRadius:8, padding:'8px 20px', fontWeight:600, fontSize:'0.9rem', cursor:'pointer', display:'flex', alignItems:'center', gap:6}}
                  >
                    ↻ Reintentar
                  </button>
                ) : (
                  <div style={{display:'flex', flexDirection:'column', alignItems:'flex-end', gap:2}}>
                    <button
                      type="submit"
                      disabled={isPending || isGenerating}
                      className="btn btn-blue"
                      style={(isPending || isGenerating) ? {opacity: 0.6, cursor:'not-allowed'} : undefined}
                    >
                      <SendIcon /> {isPending ? 'Enviando...' : 'Enviar'}
                    </button>
                    {isGenerating && <span style={{fontSize:'0.7rem', color:'#9ca3af'}}>Deshabilitado mientras carga</span>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </form>

        {contextPreview && (
          <div className="context-box">
            <h3>Contexto de la conversacion:</h3>
            <div className="context-msg">
              <div className="context-msg-header">
                <span className="from">De: {toEmail}</span>
              </div>
              <p className="context-msg-text">{contextPreview}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

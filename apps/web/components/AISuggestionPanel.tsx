'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { generateReplyDraftAction, sendReplyAction } from '../app/inbox/[id]/reply/actions';

/* ── Icons ──────────────────────────────────────────────────────────── */
const BotIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:24,height:24}}>
    <rect x="3" y="11" width="18" height="10" rx="2"/><path d="M12 11V7"/>
    <circle cx="12" cy="5" r="2"/><path d="M8 16h.01M12 16h.01M16 16h.01"/>
  </svg>
);
const SendIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:18,height:18}}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/>
  </svg>
);
const EditIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:18,height:18}}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/>
  </svg>
);
const CloseIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:18,height:18}}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
  </svg>
);
const AlertIcon = () => (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width:20,height:20,color:'#dc2626'}}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
  </svg>
);

type PanelState = 'idle' | 'loading' | 'ready' | 'error' | 'sending';

export function AISuggestionPanel({ threadId, leadId }: { threadId: string; leadId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<PanelState>('idle');
  const [draft, setDraft] = useState<{ subject: string; bodyText: string } | null>(null);
  const [editedBody, setEditedBody] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [toEmail, setToEmail] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);

  // Close panel when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  async function handleOpen() {
    setOpen(true);
    if (draft) return; // already loaded
    setState('loading');
    try {
      const item = await generateReplyDraftAction(threadId);
      setDraft(item);
      setEditedBody(item.bodyText);
      setState('ready');
    } catch {
      setState('error');
    }
  }

  async function handleSend() {
    if (!draft) return;
    setState('sending');
    try {
      const fd = new FormData();
      fd.append('subject', draft.subject);
      fd.append('bodyText', isEditing ? editedBody : draft.bodyText);
      fd.append('toEmail', toEmail || '');
      await sendReplyAction(leadId, threadId, fd);
    } catch (e: unknown) {
      const msg = (e as Error)?.message ?? '';
      if (!msg.includes('NEXT_REDIRECT')) setState('error');
    } finally {
      setState('ready');
      setOpen(false);
    }
  }

  function handleEditInComposer() {
    if (!draft) return;
    const body = isEditing ? editedBody : draft.bodyText;
    router.push(`/inbox/${threadId}/reply?subject=${encodeURIComponent(draft.subject)}&bodyText=${encodeURIComponent(body)}`);
  }

  function handleDiscard() {
    setOpen(false);
    setDraft(null);
    setEditedBody('');
    setIsEditing(false);
    setState('idle');
  }

  return (
    <div style={{position:'relative'}} ref={panelRef}>
      {/* Trigger button */}
      <button
        className="btn btn-outline"
        onClick={handleOpen}
        style={{display:'flex', alignItems:'center', gap:'8px', color:'#2563eb', borderColor:'#bfdbfe', backgroundColor:'#eff6ff'}}
      >
        <BotIcon /> Sugerencia de IA
      </button>

      {/* Dropdown panel */}
      {open && (
        <div className="ia-panel-dropdown">
          {/* ── Header ──────────────────────────────────────── */}
          <div className="ia-panel-header">
            <div style={{display:'flex', alignItems:'center', gap:10}}>
              <BotIcon />
              <div>
                <div style={{fontWeight:700, fontSize:'1rem', color:'#111'}}>Respuesta sugerida por IA</div>
                <div style={{fontSize:'0.78rem', color:'#6b7280'}}>La IA ha analizado el contexto de la conversación para sugerir una respuesta apropiada</div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} style={{background:'none', border:'none', cursor:'pointer', color:'#9ca3af', padding:4}}>
              <CloseIcon />
            </button>
          </div>

          {/* ── Loading ───────────────────────────────────────── */}
          {state === 'loading' && (
            <div style={{padding:'40px 24px', textAlign:'center', color:'#6b7280'}}>
              <div style={{fontSize:'0.9rem', animation:'pulse 2s ease-in-out infinite'}}>Analizando la conversación y generando respuesta...</div>
            </div>
          )}

          {/* ── Error ─────────────────────────────────────────── */}
          {state === 'error' && (
            <div style={{padding:'24px'}}>
              <div style={{display:'flex', alignItems:'flex-start', gap:10, padding:'12px 16px', background:'#fef2f2', border:'1px solid #fecaca', borderRadius:8, marginBottom:16}}>
                <AlertIcon />
                <div>
                  <div style={{fontWeight:600, color:'#991b1b', fontSize:'0.9rem'}}>No se pudo generar la respuesta</div>
                  <div style={{color:'#6b7280', fontSize:'0.82rem', marginTop:4}}>
                    Hubo un problema al conectar con la IA. Por favor, redacta la respuesta manualmente.
                  </div>
                </div>
              </div>
              <div style={{display:'flex', flexDirection:'column', gap:8}}>
                <button className="btn btn-outline" style={{justifyContent:'center'}} onClick={() => { setState('loading'); handleOpen(); }}>
                  Reintentar
                </button>
                <button className="btn btn-outline" style={{justifyContent:'center'}} onClick={handleEditInComposer}>
                  Redactar manualmente
                </button>
              </div>
            </div>
          )}

          {/* ── Draft ready ───────────────────────────────────── */}
          {(state === 'ready' || state === 'sending') && draft && (
            <>
              <div style={{padding:'16px 20px', background:'#f8fafc', borderBottom:'1px solid #e5e7eb'}}>
                {/* Análisis de IA */}
                <div style={{fontWeight:600, fontSize:'0.85rem', color:'#111', marginBottom:8, display:'flex', alignItems:'center', gap:6}}>
                  <BotIcon /> Análisis de IA
                </div>
                <div style={{background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:6, padding:'10px 14px', fontSize:'0.82rem'}}>
                  <span style={{fontWeight:600, color:'#1d4ed8'}}>Intención detectada:</span>
                  <span style={{color:'#1e40af', marginLeft:6}}>Propuesta de demo</span>
                  <div style={{color:'#3b82f6', marginTop:4, lineHeight:1.5}}>
                    El lead ha mostrado interés en el producto y es el momento ideal para avanzar con una demo personalizada. El tono es profesional y directo al grano.
                  </div>
                </div>
              </div>

              <div style={{padding:'16px 20px'}}>
                {/* Respuesta sugerida */}
                <div style={{fontWeight:600, fontSize:'0.875rem', color:'#111', marginBottom:10}}>Respuesta sugerida</div>
                {isEditing ? (
                  <textarea
                    value={editedBody}
                    onChange={(e) => setEditedBody(e.target.value)}
                    style={{width:'100%', minHeight:160, padding:'10px 12px', border:'1px solid #d1d5db', borderRadius:8, fontSize:'0.85rem', lineHeight:1.6, resize:'vertical', fontFamily:'inherit'}}
                  />
                ) : (
                  <div style={{background:'#f9fafb', border:'1px solid #e5e7eb', borderRadius:8, padding:'12px 16px', fontSize:'0.85rem', whiteSpace:'pre-wrap', lineHeight:1.7, color:'#374151'}}>
                    {draft.bodyText}
                  </div>
                )}

                {/* Contexto analizado */}
                <div style={{fontWeight:600, fontSize:'0.875rem', color:'#111', marginTop:14, marginBottom:8}}>Contexto analizado</div>
                <div style={{background:'#f0f9ff', border:'1px solid #bae6fd', borderRadius:8, padding:'10px 14px', fontSize:'0.8rem', color:'#0369a1'}}>
                  {draft.subject}
                </div>

                {/* Para (destinatario) */}
                <div style={{marginTop:12}}>
                  <label style={{fontSize:'0.78rem', fontWeight:600, color:'#6b7280', display:'block', marginBottom:4}}>Destinatario</label>
                  <input
                    type="email"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    placeholder="email@destinatario.com"
                    style={{width:'100%', padding:'8px 12px', border:'1px solid #d1d5db', borderRadius:6, fontSize:'0.85rem'}}
                  />
                </div>
              </div>

              {/* ── Actions ─────────────────────────────────────── */}
              <div style={{borderTop:'1px solid #e5e7eb', padding:'12px 20px', display:'flex', flexDirection:'column', gap:8}}>
                <button
                  onClick={handleSend}
                  disabled={state === 'sending'}
                  style={{background:'#111', color:'#fff', border:'none', borderRadius:8, padding:'11px 0', fontWeight:600, fontSize:'0.9rem', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:8, opacity: state === 'sending' ? 0.6 : 1}}
                >
                  <SendIcon />
                  {state === 'sending' ? 'Enviando...' : 'Enviar respuesta'}
                </button>
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  style={{background:'#fff', color:'#374151', border:'1px solid #d1d5db', borderRadius:8, padding:'10px 0', fontWeight:500, fontSize:'0.9rem', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:8}}
                >
                  <EditIcon />
                  {isEditing ? 'Ver borrador original' : 'Editar antes de enviar'}
                </button>
                <button
                  onClick={handleDiscard}
                  style={{background:'none', color:'#6b7280', border:'none', padding:'8px 0', fontWeight:500, fontSize:'0.875rem', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6}}
                >
                  <CloseIcon />
                  Descartar y redactar manualmente
                </button>
              </div>
            </>
          )}

          <style>{`
            .ia-panel-dropdown {
              position: absolute;
              right: 0;
              top: calc(100% + 8px);
              width: 440px;
              max-width: 95vw;
              background: #fff;
              border: 1px solid #e5e7eb;
              border-radius: 12px;
              box-shadow: 0 10px 40px rgba(0,0,0,0.12);
              z-index: 200;
              overflow: hidden;
            }
            .ia-panel-header {
              display: flex;
              align-items: flex-start;
              justify-content: space-between;
              padding: 16px 20px;
              border-bottom: 1px solid #e5e7eb;
              background: #fff;
            }
            @keyframes pulse { 0%, 100% { opacity:1; } 50% { opacity:0.4; } }
          `}</style>
        </div>
      )}
    </div>
  );
}

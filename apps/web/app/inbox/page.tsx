import React from 'react';
import Link from 'next/link';
import { Suspense } from 'react';
import { SearchBar } from '../../components/SearchBar';
import { InboxItem } from '../../components/InboxItem';
import { getInboxList, type InboxThread } from '../../lib/api';

function InboxIcon() {
  return (
    <div className="inbox-icon">
      <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-2m-4-1v8m0 0l-3-3m3 3l3-3" />
      </svg>
    </div>
  );
}

function InboxEmpty() {
  return (
    <div style={{ textAlign: 'center', padding: '80px 24px', color: '#6b7280' }}>
      <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"
        style={{ width: 64, height: 64, margin: '0 auto 16px', color: '#d1d5db' }}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 13.5h3.86a2.25 2.25 0 012.012 1.244l.256.512a2.25 2.25 0 002.013 1.244h3.218a2.25 2.25 0 002.013-1.244l.256-.512a2.25 2.25 0 012.013-1.244h3.859m-19.5.338V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18v-4.162c0-.224-.034-.447-.1-.661L19.24 5.338a2.25 2.25 0 00-2.15-1.588H6.911a2.25 2.25 0 00-2.15 1.588L2.35 13.177a2.25 2.25 0 00-.1.661z" />
      </svg>
      <p style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 4px' }}>Sin conversaciones</p>
      <p style={{ fontSize: '0.875rem' }}>Cuando envíes o recibas emails, aparecerán aquí.</p>
    </div>
  );
}

function InboxError() {
  return (
    <div style={{ textAlign: 'center', padding: '80px 24px' }}>
      <p style={{ fontSize: '1.5rem', fontWeight: 700, color: '#111', marginBottom: 20 }}>
        Error al cargar los mensajes
      </p>
      <form action="/inbox">
        <button
          type="submit"
          className="btn btn-blue"
          style={{ padding: '10px 28px', fontSize: '0.9rem' }}
        >
          Reintentar
        </button>
      </form>
    </div>
  );
}

function formatDate(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000) {
    return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
}

export default async function InboxPage() {
  let threads: InboxThread[] = [];
  let total = 0;
  let error = false;

  try {
    const result = await getInboxList();
    threads = result.items;
    total = result.total;
  } catch {
    error = true;
  }

  return (
    <div className="page-shell">
      <div className="inbox-header">
        <InboxIcon />
        <div className="inbox-title-container">
          <h1>Inbox</h1>
          <span className="inbox-subtitle">{error ? '—' : `${total} conversacion${total !== 1 ? 'es' : ''}`}</span>
        </div>
      </div>

      <Suspense fallback={<div style={{ padding: '16px 24px', color: '#6b7280' }}>Cargando buscador...</div>}>
        <SearchBar />
      </Suspense>

      {error ? (
        <InboxError />
      ) : threads.length === 0 ? (
        <InboxEmpty />
      ) : (
        <div className="inbox-list">
          {threads.map((t) => {
            function getBadge(thread: typeof t): 'nuevo' | 'atencion' | 'sin_clasificar' | undefined {
              if (thread.lastMessageDirection === 'outbound') return undefined;
              // Inbound message — assign badge based on lead status
              if (thread.leadStatus === 'MANUAL' || thread.leadStatus === 'ENGAGED') return 'atencion';
              if (thread.leadStatus === 'NEW' || thread.leadStatus === 'EMAIL_SENT') return 'nuevo';
              return 'sin_clasificar';
            }
            return (
              <Link key={t.id} href={`/inbox/${t.id}`} style={{ textDecoration: 'none' }}>
                <InboxItem
                  name={t.leadDomain}
                  subject={t.subject}
                  preview={t.lastMessagePreview}
                  time={formatDate(t.lastMessageAt)}
                  badge={getBadge(t)}
                />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

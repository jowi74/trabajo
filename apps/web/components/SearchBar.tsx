'use client';
import React, { useState, useRef, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export const SearchBar: React.FC = () => {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [statusOpen, setStatusOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  
  const statusRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (statusRef.current && !statusRef.current.contains(event.target as Node)) {
        setStatusOpen(false);
      }
      if (sortRef.current && !sortRef.current.contains(event.target as Node)) {
        setSortOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const updateParam = (key: string, value: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value && value !== 'all') params.set(key, value);
    else params.delete(key);
    router.push(`?${params.toString()}`);
  };

  const currentStatus = searchParams.get('status') || 'all';
  const currentSort = searchParams.get('sort') || 'recent';

  const statusOptions = [
    { value: 'all', label: 'Todos los estados' },
    { value: 'new', label: 'Nuevo' },
    { value: 'waiting', label: 'Requiere acción' },
    { value: 'unclassified', label: 'Sin clasificar' },
    { value: 'read', label: 'Leído' },
    { value: 'by-lead', label: 'Por lead' }
  ];

  const sortOptions = [
    { value: 'recent', label: 'Reciente' },
    { value: '24h', label: 'Ultimas 24h' },
    { value: 'month', label: 'Ultimo mes' },
    { value: 'oldest', label: 'Antiguo' },
    { value: 'waiting', label: 'Requiere accion' }
  ];

  const currentStatusLabel = statusOptions.find(o => o.value === currentStatus)?.label || 'Todos los estados';
  const currentSortLabel = sortOptions.find(o => o.value === currentSort)?.label || 'Reciente';

  return (
    <div className="search-bar-row">
      <div className="search-input-wrap">
        <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          placeholder="Buscar por Lead, dominio o asunto"
          className="search-input"
          defaultValue={searchParams.get('q') || ''}
          onChange={(e) => {
             const val = e.target.value;
             setTimeout(() => updateParam('q', val), 500);
          }}
        />
      </div>

      <div className="filter-buttons">
        <div className="custom-dropdown-container" ref={statusRef} style={{ position: 'relative' }}>
          <button className="filter-btn" onClick={() => setStatusOpen(!statusOpen)}>
            {currentStatusLabel}
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width: 14, height: 14}}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          
          {statusOpen && (
            <div style={{ position: 'absolute', top: '110%', left: 0, background: '#e5e7eb', borderRadius: 8, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)', zIndex: 50, width: 220, padding: '8px 0' }}>
              {statusOptions.map(opt => (
                <div key={opt.value} 
                     onClick={() => { updateParam('status', opt.value); setStatusOpen(false); }}
                     style={{ 
                       padding: '8px 16px', 
                       fontSize: 14, 
                       cursor: 'pointer',
                       display: 'flex',
                       justifyContent: 'space-between',
                       alignItems: 'center',
                       color: '#111827'
                     }}>
                  <span>{opt.label}</span>
                  {currentStatus === opt.value && (
                    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width: 14, height: 14}}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="custom-dropdown-container" ref={sortRef} style={{ position: 'relative' }}>
          <button className="filter-btn" onClick={() => setSortOpen(!sortOpen)}>
            {currentSortLabel}
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width: 14, height: 14}}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          {sortOpen && (
            <div style={{ position: 'absolute', top: '110%', left: 0, background: '#e5e7eb', borderRadius: 8, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)', zIndex: 50, width: 200, padding: '8px 0' }}>
              {sortOptions.map(opt => (
                <div key={opt.value}
                     onClick={() => { updateParam('sort', opt.value); setSortOpen(false); }}
                     style={{ 
                       padding: '8px 16px', 
                       fontSize: 14, 
                       cursor: 'pointer',
                       display: 'flex',
                       justifyContent: 'space-between',
                       alignItems: 'center',
                       color: '#111827'
                     }}>
                  <span>{opt.label}</span>
                  {currentSort === opt.value && (
                    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{width: 14, height: 14}}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';

// ─── Leaflet só renderiza no browser ────────────────────────
const DashMap = dynamic(() => import('@/components/DashMap'), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full bg-slate-800 flex items-center justify-center">
      <div className="text-slate-500 text-sm animate-pulse">A carregar mapa…</div>
    </div>
  ),
});

// ─── Tipos ───────────────────────────────────────────────────
interface Wristband { deviceId: string; battery: number; lastZone?: string; }
interface User {
  id: number; name: string;
  bloodType?: string; allergies?: string;
  wristband?: Wristband;
}
interface SosAlert {
  id: number;
  zone: string;
  info?: string;
  resolved: boolean;
  createdAt: string;
  lat?: number | null;   // 🔑 novo
  lon?: number | null;   // 🔑 novo
  user: User;
}

// ─── Config ──────────────────────────────────────────────────
const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
const POLL_MS = 2500;

// ─────────────────────────────────────────────────────────────
export default function Dashboard() {
  const [history,     setHistory]     = useState<SosAlert[]>([]);
  const [activeAlert, setActiveAlert] = useState<SosAlert | null>(null);
  const [viewing,     setViewing]     = useState<SosAlert | null>(null); // alert displayed (may be history)
  const [mobileTab,   setMobileTab]   = useState<'map' | 'feed'>('feed');
  const [online,      setOnline]      = useState(true);
  const prevActiveId  = useRef<number | null>(null);

  // ── Polling ──────────────────────────────────────────────
  const fetchAlerts = useCallback(async () => {
    try {
      const res  = await fetch(`${API}/api/alerts/all`, { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const data: SosAlert[] = await res.json();
      setOnline(true);
      setHistory(data);

      const active = data.find(a => !a.resolved) ?? null;
      setActiveAlert(active);

      // Se chegou um alerta NOVO, mostrá-lo automaticamente
      if (active && active.id !== prevActiveId.current) {
        setViewing(active);
        prevActiveId.current = active.id;
      }
      // Se o alerta ativo foi resolvido e estávamos a vê-lo, limpa
      if (!active && prevActiveId.current !== null) {
        setViewing(prev => (prev && !prev.resolved ? null : prev));
        prevActiveId.current = null;
      }
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const id = setInterval(fetchAlerts, POLL_MS);
    return () => clearInterval(id);
  }, [fetchAlerts]);

  // ── Resolver alerta ──────────────────────────────────────
const resolve = async (alertId: number) => {
  try {
    const res = await fetch(`${API}/api/alerts/${alertId}/resolve`, {
      method: 'PATCH',
      // sem headers nem body
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    setHistory(prev =>
      prev.map(a => (a.id === alertId ? { ...a, resolved: true } : a))
    );
    setActiveAlert(null);
    setViewing(null);
    prevActiveId.current = null;

    await fetchAlerts();
  } catch (err) {
    console.error('Erro ao resolver alerta:', err);
    alert('Não foi possível marcar como resolvido. Verifica a ligação.');
  }
};
  // ── Ver histórico ────────────────────────────────────────
  const viewHistory = (alert: SosAlert) => {
    setViewing(alert);
    setMobileTab('feed');
  };

  const isViewingActive = viewing && !viewing.resolved && activeAlert?.id === viewing.id;

  // ═════════════════════════════════════════════════════════
  // RENDER
  // ═════════════════════════════════════════════════════════
  return (
    <div className="h-screen flex flex-col overflow-hidden">

      {/* ── Header (mobile only) ─────────────────────────── */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 shrink-0">
        <div>
          <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">LoRa Gateway</p>
          <p className="text-base font-semibold text-white">Central de Triagem</p>
        </div>
        <StatusBadge online={online} />
      </header>

      {/* ── Mobile tab bar ───────────────────────────────── */}
      <div className="lg:hidden flex border-b border-slate-800 shrink-0 bg-slate-900">
        {(['map', 'feed'] as const).map(tab => (
          <button key={tab} onClick={() => setMobileTab(tab)}
            className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-widest transition-colors
              ${mobileTab === tab ? 'text-white border-b-2 border-red-500' : 'text-slate-500'}`}>
            {tab === 'map' ? 'Mapa' : 'Feed'}
            {tab === 'feed' && activeAlert && (
              <span className="ml-1.5 w-2 h-2 rounded-full bg-red-500 inline-block animate-pulse" />
            )}
          </button>
        ))}
      </div>

      {/* ── Main layout ──────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ══ MAP PANEL ══ */}
        <div className={`
          ${mobileTab === 'map' ? 'flex' : 'hidden'} lg:flex
          flex-col w-full lg:w-[60%] relative
        `}>
          <DashMap
  sosActive={!!activeAlert}
  sosZone={activeAlert?.zone}
  sosLat={activeAlert?.lat}
  sosLon={activeAlert?.lon}
/>

          {/* Map legend */}
          {/* Map legend */}
<div className="absolute bottom-4 left-4 bg-slate-900/90 backdrop-blur-sm
  border border-slate-700 rounded-xl px-4 py-3 text-xs z-20">
  <p className="text-slate-500 font-bold uppercase tracking-widest text-[9px] mb-2">Legenda</p>
  <div className="flex items-center gap-2 mb-1.5">
    <div className="w-3 h-3 rounded-full bg-red-500 shrink-0" />
    <span className="text-slate-300 font-medium">Equipa Alpha</span>
  </div>
  {activeAlert && (
    <div className="flex items-center gap-2">
      <div className="w-3 h-3 rounded-full bg-blue-500 shrink-0 animate-pulse" />
      <span className="text-blue-400 font-bold">SOS Ativo</span>
    </div>
  )}
</div>
        </div>

        {/* ══ FEED PANEL ══ */}
        <div className={`
          ${mobileTab === 'feed' ? 'flex' : 'hidden'} lg:flex
          flex-col w-full lg:w-[40%]
          border-l border-slate-800 bg-slate-900
        `}>

          {/* Header (desktop) */}
          <div className="hidden lg:flex items-center justify-between px-6 py-4
            border-b border-slate-800 shrink-0">
            <div>
              <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">LoRa Gateway</p>
              <p className="text-lg font-semibold text-white">Central de Triagem</p>
            </div>
            <StatusBadge online={online} />
          </div>

          {/* ── Alert area ─────────────────────────────── */}
          <div className="flex-1 overflow-y-auto thin-scroll p-4">
            {!viewing ? (
              /* Calmo */
              <div className="flex flex-col items-center justify-center h-full text-center opacity-50 select-none">
                <svg className="w-14 h-14 text-slate-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-base font-bold text-slate-400">Sem Ocorrências Ativas</p>
                <p className="text-xs text-slate-600 mt-1">A escutar rede LoRa…</p>
              </div>
            ) : (
              /* Alerta / Histórico */
              <div className={`rounded-2xl p-5 border
                ${isViewingActive
                  ? 'bg-slate-800 border-red-500/60 emergency-pulse'
                  : 'bg-slate-800/60 border-slate-700'}`}>

                {/* Badge */}
                <div className="flex items-center justify-between mb-4">
                  <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full
                    ${isViewingActive
                      ? 'bg-red-500 text-white animate-pulse'
                      : 'bg-slate-600 text-slate-300'}`}>
                    {isViewingActive ? 'ALERTA SOS' : 'HISTÓRICO'}
                  </span>
                  <button onClick={() => setViewing(null)}
                    className="text-slate-500 hover:text-white text-lg leading-none">✕</button>
                </div>

                {/* ID + hora */}
                <h3 className="text-2xl font-bold font-mono text-white mb-0.5">
                  {viewing.user.wristband?.deviceId ?? `USR-${viewing.user.id}`}
                </h3>
                <p className="text-xs text-slate-400 mb-5">
                  Recebido às {new Date(viewing.createdAt).toLocaleTimeString('pt-PT')} ·{' '}
                  {new Date(viewing.createdAt).toLocaleDateString('pt-PT')}
                </p>

                {/* Identidade */}
                <div className="bg-slate-900 rounded-xl p-4 border border-slate-700 mb-4">
                  <p className="text-[9px] text-slate-500 uppercase tracking-widest font-bold mb-3 border-b border-slate-800 pb-2">
                    Identidade
                  </p>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-full bg-red-600 flex items-center justify-center
                      text-white font-bold text-sm shrink-0">
                      {viewing.user.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                    </div>
                    <span className="font-bold text-white text-sm">{viewing.user.name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <InfoChip label="Tipo Sanguíneo" value={viewing.user.bloodType ?? 'N/D'} red />
                    <InfoChip label="Alergias"       value={viewing.user.allergies  ?? 'Nenhuma'} red />
                  </div>
                </div>

                {/* Info adicional */}
                {viewing.info && (
                  <div className="bg-red-950/20 border border-red-500/20 rounded-xl p-4 mb-4">
                    <p className="text-[9px] text-red-400 uppercase tracking-widest font-bold mb-1">
                      Detalhes
                    </p>
                    <p className="text-sm text-white font-medium">{viewing.info}</p>
                  </div>
                )}

                {/* Zona */}
                <div className="bg-slate-950 border border-red-500/30 rounded-xl p-4 mb-5">
                  <p className="text-[9px] text-slate-500 uppercase tracking-widest font-bold mb-1">
                    Localização (BLE Edge)
                  </p>
                  <p className="text-sm font-bold text-red-400">{viewing.zone}</p>
                </div>

                {/* Botão Resolver */}
                {isViewingActive && (
                  <button onClick={() => resolve(viewing.id)}
                    className="w-full bg-red-600 hover:bg-red-700 active:scale-95 transition-all
                      text-white font-black py-4 rounded-xl uppercase tracking-widest text-sm
                      shadow-[0_0_20px_rgba(239,68,68,0.35)]">
                    ✓ Marcar como Resolvido
                  </button>
                )}

                {/* Estado resolvido */}
                {viewing.resolved && (
                  <div className="w-full bg-green-900/30 border border-green-700/40
                    text-green-400 font-bold py-3 rounded-xl text-center text-sm">
                    ✓ Resolvido
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Histórico / Log ──────────────────────────── */}
          <div className="shrink-0 h-56 border-t border-slate-800 bg-slate-950 flex flex-col">
            <div className="px-4 pt-3 pb-2 shrink-0">
              <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">
                Registo de Ocorrências
              </p>
            </div>
            <div className="flex-1 overflow-y-auto thin-scroll px-4 pb-3 space-y-2">
              {history.length === 0 ? (
                <p className="text-slate-600 text-[11px] italic text-center mt-4">
                  Nenhum registo gravado.
                </p>
              ) : history.map(alert => (
                <button key={alert.id} onClick={() => viewHistory(alert)}
                  className={`w-full text-left transition-colors rounded-lg border-l-2 px-3 py-2.5 text-xs
                    hover:bg-slate-800/60
                    ${alert.resolved
                      ? 'border-green-500 bg-slate-900/40'
                      : 'border-red-500 bg-slate-900'}`}>
                  <div className="flex justify-between items-center mb-0.5">
                    <span className="text-slate-500 font-mono">
                      [{new Date(alert.createdAt).toLocaleTimeString('pt-PT')}] INBOUND
                    </span>
                    <span className={`font-bold font-mono
                      ${alert.resolved ? 'text-green-400' : 'text-red-400'}`}>
                      {alert.user.wristband?.deviceId ?? `USR-${alert.user.id}`}
                      {alert.resolved && <span className="text-green-500 text-[10px] ml-1">[OK]</span>}
                    </span>
                  </div>
                  <p className="text-slate-400">
                    <span className="text-slate-600">Local:</span> {alert.zone}
                  </p>
                </button>
              ))}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

// ─── Sub-componentes ─────────────────────────────────────────
function StatusBadge({ online }: { online: boolean }) {
  return (
    <span className={`text-xs font-mono px-3 py-1 rounded border
      ${online
        ? 'bg-slate-800 text-green-400 border-slate-700'
        : 'bg-red-950 text-red-400 border-red-900 animate-pulse'}`}>
      {online ? 'Online' : 'Sem ligação'}
    </span>
  );
}

function InfoChip({ label, value, red }: { label: string; value: string; red?: boolean }) {
  return (
    <div className={`p-2.5 rounded-lg border
      ${red ? 'bg-red-950/40 border-red-900/50' : 'bg-slate-800 border-slate-700'}`}>
      <span className="block text-[9px] text-slate-500 uppercase tracking-wide mb-0.5">{label}</span>
      <span className={`font-bold text-xs ${red ? 'text-red-400' : 'text-white'}`}>{value}</span>
    </div>
  );
}
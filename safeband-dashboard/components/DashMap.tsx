'use client';

import { useEffect, useRef } from 'react';
import type { Map as LeafletMap, Marker as LeafletMarker } from 'leaflet';

interface Props {
  sosActive: boolean;
  sosZone?: string;
  sosLat?: number | null;
  sosLon?: number | null;
}
const EVENT_CENTER: [number, number] = [38.7368, -9.1386];
const ALPHA_TEAM:   [number, number] = [38.7360506, -9.1379303];

const ZONES_COORDS: Record<string, [number, number]> = {
  'PALCO':   [38.7365, -9.1382],
  'ENTRADA': [38.7371, -9.1390],
  'CERVEJA': [38.7362, -9.1388],
};

export default function DashMap({ sosActive, sosZone, sosLat, sosLon }: Props) {
  const mapRef    = useRef<LeafletMap | null>(null);
  const sosMarker = useRef<LeafletMarker | null>(null);
  const divRef    = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!divRef.current) return;
    let cancelled = false;

    import('leaflet').then(L => {
      if (cancelled || !divRef.current) return;

      const container = divRef.current as HTMLDivElement & { _leaflet_id?: number };
      if (container._leaflet_id || mapRef.current) return;

      // @ts-ignore
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
        iconUrl:       'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
        shadowUrl:     'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
      });

      const map = L.map(divRef.current, {
        center: EVENT_CENTER,
        zoom: 18,
        zoomControl: false,
        maxZoom: 19, // 🔑 limita o zoom máximo do mapa
      });

      // 🔑 Usar tiles que suportam zoom até 19 e têm boa cobertura
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
        maxZoom: 19,
        maxNativeZoom: 19, // não tenta pedir tiles inexistentes
      }).addTo(map);

      // 🔵 Ícone AZUL → Tua posição / SOS
      // (criamos a função para reusar)
      mapRef.current = map;

      // 🔴 ÍCONE VERMELHO → Equipa Alpha (socorristas)
      const redTeamIcon = L.divIcon({
        className: '',
        html: `<div style="position:relative;width:20px;height:20px">
          <div style="position:absolute;inset:0;background:#ef4444;border-radius:50%;
            animation:ping 1.4s cubic-bezier(0,0,.2,1) infinite;opacity:.6"></div>
          <div style="position:relative;width:20px;height:20px;background:#dc2626;
            border:2px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.4)"></div>
        </div>
        <style>@keyframes ping{0%{transform:scale(1);opacity:.6}100%{transform:scale(2.2);opacity:0}}</style>`,
        iconSize:   [20, 20],
        iconAnchor: [10, 10],
      });

      L.marker(ALPHA_TEAM, { icon: redTeamIcon })
        .addTo(map)
        .bindPopup('<b>Equipa Alpha</b>');

      setTimeout(() => {
        map.invalidateSize();
      }, 100);
    });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // ResizeObserver
  useEffect(() => {
    if (!divRef.current) return;
    const observer = new ResizeObserver(() => {
      if (mapRef.current) mapRef.current.invalidateSize();
    });
    observer.observe(divRef.current);
    return () => observer.disconnect();
  }, []);

  // Marker SOS
  useEffect(() => {
    if (!mapRef.current) return;

    import('leaflet').then(L => {
      if (!mapRef.current) return;
      mapRef.current.invalidateSize();

      if (sosActive) {
        if (sosMarker.current) {
            
          mapRef.current.removeLayer(sosMarker.current);
        }

        // 🔵 SOS = AZUL (posição do utilizador em emergência)
        const blueSosIcon = L.divIcon({
          className: '',
          html: `<div style="position:relative;width:24px;height:24px">
            <div style="position:absolute;inset:0;background:#3b82f6;border-radius:50%;
              animation:pingBlue 1s cubic-bezier(0,0,.2,1) infinite;opacity:.7"></div>
            <div style="position:relative;width:24px;height:24px;background:#2563eb;
              border:3px solid white;border-radius:50%;
              box-shadow:0 0 14px rgba(59,130,246,.8)"></div>
          </div>
          <style>@keyframes pingBlue{0%{transform:scale(1);opacity:.7}100%{transform:scale(2.4);opacity:0}}</style>`,
          iconSize:   [24, 24],
          iconAnchor: [12, 12],
        });

        let targetCoords: [number, number] = EVENT_CENTER;

        // PRIORIDADE 1: coordenadas calculadas por trilateração
        if (sosLat != null && sosLon != null) {
        targetCoords = [sosLat, sosLon];
        }
        // FALLBACK: zona pré-definida
        else if (sosZone) {
        const zonaUpper = sosZone.toUpperCase();
        if (zonaUpper.includes('PALCO')) targetCoords = ZONES_COORDS['PALCO'];
        else if (zonaUpper.includes('ENTRADA')) targetCoords = ZONES_COORDS['ENTRADA'];
        else if (zonaUpper.includes('CERVEJA')) targetCoords = ZONES_COORDS['CERVEJA'];
        }
        sosMarker.current = L.marker(targetCoords, { icon: blueSosIcon, zIndexOffset: 1000 })
          .addTo(mapRef.current)
          .bindPopup(`<b>SOS Ativo</b><br>${sosZone ?? ''}`)
          .openPopup();

        try {
          // 🔑 Zoom 18 em vez de 19 (mais seguro, sem cinzento)
          mapRef.current.flyTo(targetCoords, 18, { duration: 1 });
        } catch {}

      } else {
        if (sosMarker.current) {
          mapRef.current.removeLayer(sosMarker.current);
          sosMarker.current = null;
        }
        try {
          mapRef.current.flyTo(EVENT_CENTER, 17, { duration: 1.5 });
        } catch {}
      }
    });
  }, [sosActive, sosZone]);

  return (
    <>
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <div ref={divRef} className="h-full w-full z-0" style={{ minHeight: '300px' }} />
    </>
  );
}
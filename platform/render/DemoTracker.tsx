'use client';
// Signal « maquette ouverte » d'une démo : une fois par session du navigateur (les robots sans JavaScript ne comptent
// pas). Le serveur retrouve la démo par le nom d'hôte ou l'adresse /s/<slug>, jamais par un identifiant envoyé ici.
import { useEffect } from 'react';

export function DemoTracker({ siteSlug }: { siteSlug?: string }) {
  useEffect(() => {
    const key = `piklo-vu:${siteSlug || location.host}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* navigation privée : on envoie quand même */ }
    const body = JSON.stringify({ siteSlug: siteSlug || '' });
    if (!navigator.sendBeacon?.('/api/platform/track', new Blob([body], { type: 'application/json' }))) {
      void fetch('/api/platform/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
    }
  }, [siteSlug]);
  return null;
}

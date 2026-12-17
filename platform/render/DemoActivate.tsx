'use client';
// « Mettre ce site en ligne » : bouton du bandeau d'une démo dont l'agence a ouvert le paiement en ligne. Le serveur
// prépare le transfert et renvoie la page où le prospect crée son compte, puis paie.
import React, { useState } from 'react';

export function DemoActivate({ siteSlug }: { siteSlug?: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'error'>('idle');
  const [error, setError] = useState('');
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
    <button type="button" data-activation="demo" disabled={state === 'sending'} onClick={async () => {
      setState('sending'); setError('');
      const res = await fetch('/api/platform/demo-activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ siteSlug: siteSlug || '' }) }).catch(() => null);
      // Réponses de l'API : { ok: true, data: { url } } ou { error }
      const body = res ? await res.json().catch(() => ({})) as { data?: { url?: string }; url?: string; error?: string } : {};
      const url = body.data?.url ?? body.url;
      if (res && res.ok && url) { window.location.assign(url); return; }
      const data = body;
      setState('error'); setError(data.error || 'Échec, réessayez.');
    }} style={{ background: '#16a34a', color: '#fff', border: 0, borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer' }}>
      {state === 'sending' ? 'Préparation…' : 'Mettre ce site en ligne →'}
    </button>
    {state === 'error' && <span role="alert">{error}</span>}
  </span>;
}

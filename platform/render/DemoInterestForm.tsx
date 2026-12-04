'use client';
// « Je veux ce site » : seul formulaire actif d'une démo. Le serveur retrouve la démo par le nom d'hôte ou par /s/<slug>.
import React, { useState } from 'react';

export function DemoInterestForm({ siteSlug }: { siteSlug?: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  if (state === 'done') return <span data-interet="envoye">Merci, nous revenons vers vous.</span>;
  if (!open) return <button type="button" onClick={() => setOpen(true)} style={{ background: '#fff', color: '#111', border: 0, borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer' }}>Je veux ce site</button>;
  return <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} onSubmit={async (e) => {
    e.preventDefault();
    setState('sending');
    const res = await fetch('/api/platform/interest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, siteSlug: siteSlug || '' }) }).catch(() => null);
    setState(res && res.ok ? 'done' : 'error');
  }}>
    <input required placeholder="Nom" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ padding: 6, borderRadius: 6, border: 0 }} />
    <input required type="email" placeholder="E-mail" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ padding: 6, borderRadius: 6, border: 0 }} />
    <button type="submit" disabled={state === 'sending'} style={{ background: '#fff', color: '#111', border: 0, borderRadius: 8, padding: '6px 12px', fontWeight: 700 }}>Envoyer</button>
    {state === 'error' && <span>Échec, réessayez.</span>}
  </form>;
}

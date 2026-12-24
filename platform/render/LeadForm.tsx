'use client';
// Formulaires publics d'un site actif (contact, newsletter, demande sur un bien). Le serveur retrouve le site par le
// nom d'hôte (ou par l'adresse /s/<slug> de l'application) : aucun identifiant interne n'est envoyé ni affiché.
import React, { useState } from 'react';

export interface LeadFormProps {
  kind: 'contact' | 'newsletter' | 'property';
  /** Adresse du site sur l'application (/s/<slug>) : sinon le site est celui du nom d'hôte. */
  siteSlug?: string;
  propertyId?: string;
  withPhone?: boolean;
  buttonLabel?: string;
  /** Détail ajouté au message (ex. estimation du simulateur de prix). */
  details?: string;
}

function utm(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const p = new URLSearchParams(window.location.search);
  return Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].map((k) => [k, p.get(k) || '']).filter(([, v]) => v));
}

export function LeadForm({ kind, siteSlug, propertyId, withPhone = true, buttonLabel, details }: LeadFormProps) {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '', website: '' });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  if (state === 'done') {
    return <p className="pk-form-done" role="status" data-envoye={kind}>
      {kind === 'newsletter' ? 'Merci, votre inscription est bien prise en compte.' : 'Merci, votre message est bien envoyé. Nous revenons vers vous rapidement.'}
    </p>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending'); setError('');
    const body = {
      kind, propertyId, siteSlug,
      name: kind === 'newsletter' ? (form.name || form.email.split('@')[0]) : form.name,
      email: form.email, phone: form.phone, message: details ? `${details}\n\n${form.message}`.trim() : form.message, website: form.website,
      // Chemin de la page sur le site lui-même (sans le préfixe /s/<slug> de l'application)
      page: (siteSlug ? window.location.pathname.replace(new RegExp(`^/s/${siteSlug}(?=/|$)`), '') : window.location.pathname) || '/', utm: utm(),
    };
    const res = await fetch('/api/platform/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    if (res && res.ok) return setState('done');
    const data = res ? await res.json().catch(() => null) : null;
    setError(data?.error || data?.data?.error || 'Envoi impossible pour le moment. Réessayez dans un instant.');
    setState('error');
  }

  // Champ piège invisible : rempli par les robots, ignoré par le serveur.
  const trap = <input className="pk-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={set('website')} name="website" />;

  if (kind === 'newsletter') {
    return <form className="pk-newsletter-form" onSubmit={submit}>
      {trap}
      <input className="pk-input" type="email" required placeholder="Votre e-mail" aria-label="Votre e-mail" value={form.email} onChange={set('email')} />
      <button className="pk-btn" disabled={state === 'sending'}>{state === 'sending' ? 'Envoi…' : (buttonLabel || 'Je m\'inscris')}</button>
      {error && <p className="pk-form-error" role="alert">{error}</p>}
    </form>;
  }

  return <form className="pk-form" onSubmit={submit}>
    {trap}
    <div className="pk-form-row">
      <label className="pk-field"><span>Nom</span><input className="pk-input" required value={form.name} onChange={set('name')} autoComplete="name" /></label>
      <label className="pk-field"><span>E-mail</span><input className="pk-input" type="email" required={!withPhone} value={form.email} onChange={set('email')} autoComplete="email" /></label>
    </div>
    {withPhone && <label className="pk-field"><span>Téléphone</span><input className="pk-input" type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" /></label>}
    <label className="pk-field"><span>Message</span><textarea className="pk-input" rows={5} value={form.message} onChange={set('message')} /></label>
    {error && <p className="pk-form-error" role="alert">{error}</p>}
    <button className="pk-btn" disabled={state === 'sending'}>{state === 'sending' ? 'Envoi…' : (buttonLabel || 'Envoyer')}</button>
  </form>;
}

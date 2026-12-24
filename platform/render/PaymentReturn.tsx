'use client';
// Retour de la page de paiement Stripe (`?payment=…&session_id=…`) : le site demande au serveur si le rendez-vous est
// confirmé. L'adresse seule ne prouve rien : sans confirmation du serveur, le message reste « en cours de vérification ».
import React, { useEffect, useState } from 'react';

type View = { state: 'confirmed' | 'pending' | 'cancelled'; service: string; date: string; time: string; paid?: string; balance?: string };

export function PaymentReturn({ siteSlug }: { siteSlug?: string }) {
  const [msg, setMsg] = useState<React.ReactNode>(null);
  useEffect(() => {
    const url = new URL(window.location.href), result = url.searchParams.get('payment'), session = url.searchParams.get('session_id');
    if (!result || !['success', 'cancelled'].includes(result)) return;
    const clean = () => { url.searchParams.delete('payment'); url.searchParams.delete('session_id'); window.history.replaceState(null, '', url.toString()); };
    if (result === 'cancelled') { setMsg('Paiement abandonné : le rendez-vous n\'est pas réservé. Vous pouvez choisir un autre créneau.'); clean(); return; }
    if (!session) return;
    let stop = false, tries = 0;
    const check = async (): Promise<void> => {
      const q = new URLSearchParams({ session, ...(siteSlug ? { siteSlug } : {}) });
      const r = await fetch(`/api/platform/booking?${q}`).then((x) => x.json()).catch(() => null) as { ok?: boolean; data?: View } | null;
      if (stop) return;
      const v = r?.ok ? r.data : undefined;
      if (v?.state === 'confirmed') {
        const day = new Date(`${v.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
        setMsg(<><strong>✓ Rendez-vous confirmé</strong><br />{v.service}, le {day} à {v.time.replace(':', ' h ')}.{v.paid && <> {v.balance ? 'Acompte payé' : 'Payé'} : {v.paid}.</>}{v.balance && <> Reste sur place : {v.balance}.</>} Un e-mail de confirmation vous est envoyé.</>);
        return clean();
      }
      if (v?.state === 'cancelled') { setMsg('Ce créneau n\'est plus réservé. Si vous avez payé, contactez-nous avec votre reçu.'); return clean(); }
      if (++tries < 6) { setMsg('Vérification de votre paiement…'); await new Promise((ok) => setTimeout(ok, 2500)); return stop ? undefined : check(); }
      setMsg('Votre paiement est en cours de vérification. Vous recevrez un e-mail dès que le rendez-vous est confirmé.');
    };
    void check();
    return () => { stop = true; };
  }, [siteSlug]);
  if (!msg) return null;
  return <div className="pk-return" role="status" data-retour-paiement><p>{msg}</p><button type="button" onClick={() => setMsg(null)}>Fermer</button></div>;
}

'use client';
// Bouton « Réserver » d'une prestation ou d'un membre de l'équipe : ouvre l'agenda SimplyMeet dans la page, sans quitter
// le site. L'agenda n'est chargé qu'à l'ouverture.
import React, { useRef, useState } from 'react';
import { SimplyMeetBooking } from '../SimplyMeetBooking';

export interface BookProps { serviceId: string; title: string; label: string; siteSlug?: string; demo?: boolean; fallbackHref?: string; className?: string; /** Heure déjà choisie. */ preset?: { date: string; slotId: string } }

export function BookButton({ serviceId, title, label, siteSlug, demo, fallbackHref, className, preset }: BookProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const show = () => { setOpen(true); ref.current?.showModal(); };
  return <>
    <button type="button" className={className || 'pk-btn'} onClick={show} aria-label={`${label} : ${title}`}>{label}</button>
    <dialog ref={ref} className="pk-dialog" aria-label={`Réserver : ${title}`} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="pk-dialog-in">
        <div className="pk-dialog-top"><h3>{title}</h3><button type="button" aria-label="Fermer" onClick={() => ref.current?.close()}>✕</button></div>
        {open && <SimplyMeetBooking serviceId={serviceId} siteSlug={siteSlug} demo={demo} preset={preset} fallback={<p className="pk-note">Aucun créneau en ligne pour le moment.{fallbackHref && <> <a href={fallbackHref}>Contactez-nous</a> pour fixer un rendez-vous.</>}</p>} />}
      </div>
    </dialog>
  </>;
}

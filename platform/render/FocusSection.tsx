'use client';
// Aperçu de l'éditeur : fait défiler jusqu'à la section indiquée dans l'adresse (#s=<id>) et la souligne.
import { useEffect } from 'react';

export function FocusSection() {
  useEffect(() => {
    const id = decodeURIComponent((window.location.hash.match(/s=([\w-]+)/) || [])[1] || '');
    const el = id ? document.querySelector(`[data-sid="${CSS.escape(id)}"]`) as HTMLElement | null : null;
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    el.style.outline = '3px solid #2563eb'; el.style.outlineOffset = '-3px';
    const t = setTimeout(() => { el.style.outline = ''; }, 1600);
    return () => clearTimeout(t);
  }, []);
  return null;
}

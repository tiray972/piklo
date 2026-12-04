// Identité UGM Communication pour l'interface de l'application (accueil, back-office). Ne s'applique PAS aux sites
// des clients, qui gardent leur propre thème. Logo « ugm » : u violet, g vert, m cyan, sur bleu nuit ou blanc.
import React from 'react';
import { Nunito } from 'next/font/google';

export const marque = Nunito({ subsets: ['latin'], weight: ['700', '800', '900'], display: 'swap' });

export const UGM = { violet: '#A449DC', vert: '#96D900', cyan: '#00C5E6', nuit: '#182139' } as const;

/** Logo texte « ugm » aux trois couleurs de la marque. */
export function UgmLogo({ className = 'text-3xl' }: { className?: string }) {
  return <span className={`${marque.className} inline-flex font-black leading-none tracking-tight ${className}`} aria-label="ugm">
    <span aria-hidden style={{ color: UGM.violet }}>u</span>
    <span aria-hidden style={{ color: UGM.vert }}>g</span>
    <span aria-hidden style={{ color: UGM.cyan }}>m</span>
  </span>;
}

/** Signature « ugm · Piklo » : le produit Piklo, par UGM Communication. */
export function PikloSignature({ sombre = false, href = '/admin' }: { sombre?: boolean; href?: string }) {
  return <a href={href} className="inline-flex items-center gap-2.5" aria-label="Piklo par UGM Communication">
    <UgmLogo className="text-[28px]" />
    <span className={`h-6 w-px ${sombre ? 'bg-white/25' : 'bg-neutral-300'}`} aria-hidden />
    <span className="leading-tight">
      <span className={`${marque.className} block text-[17px] font-extrabold ${sombre ? 'text-white' : 'text-ugm-nuit'}`}>Piklo</span>
      <span className={`block text-[10px] font-semibold uppercase tracking-[0.14em] ${sombre ? 'text-white/60' : 'text-neutral-500'}`}>UGM Communication</span>
    </span>
  </a>;
}

/** Bande aux trois couleurs du logo (fin liseré décoratif). */
export function UgmBande({ className = 'h-1' }: { className?: string }) {
  return <div aria-hidden className={className} style={{ background: `linear-gradient(90deg, ${UGM.violet} 0 33.3%, ${UGM.vert} 33.3% 66.6%, ${UGM.cyan} 66.6% 100%)` }} />;
}

/** En-tête des pages du back-office (hors aperçus de site). */
export function AdminBar({ children }: { children?: React.ReactNode }) {
  return <header className="bg-ugm-nuit text-white">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
      <PikloSignature sombre />
      {children && <div className="flex flex-wrap items-center gap-2 text-sm">{children}</div>}
    </div>
    <UgmBande />
  </header>;
}

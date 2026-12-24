// Identité UGM Communication et en-tête du back-office. UGM ne s'affiche que pour UGM et ses clients (./who.ts), jamais sur les sites
// des clients, qui gardent leur propre thème. Logo « ugm » : u violet, g vert, m cyan, sur bleu nuit ou blanc.
import React from 'react';
import { Nunito } from 'next/font/google';
import { serif } from './serif';
import { brandOf } from './who';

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

/** Logo Piklo seul, comme sur l'accueil. */
function PikloLogo({ agencyName }: { agencyName: string | null }) {
  return <a href="/admin" className="inline-flex items-center gap-2.5" aria-label="Piklo, tableau de bord">
    <span className={`${serif.className} text-2xl font-bold tracking-tight text-white`}>Piklo<span className="text-piklo-rose">.</span></span>
    {agencyName && <span className="border-l border-white/25 pl-2.5 text-xs text-white/70">avec {agencyName}</span>}
  </a>;
}

/**
 * En-tête des pages du back-office (hors aperçus de site). Il décide aussi des couleurs de la page : `data-marque="ugm"`
 * remet la palette d'UGM (globals.css), sinon les classes `ugm-*` prennent les couleurs de Piklo.
 */
export async function AdminBar({ children, agency }: { children?: React.ReactNode; agency?: string | null }) {
  const brand = await brandOf(agency);
  return <header className="bg-ugm-nuit text-white" data-marque={brand.ugm ? 'ugm' : 'piklo'}>
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
      {brand.ugm ? <PikloSignature sombre /> : <PikloLogo agencyName={brand.agencyName} />}
      {children && <div className="flex flex-wrap items-center gap-2 text-sm">{children}</div>}
    </div>
    {brand.ugm ? <UgmBande /> : <div aria-hidden className="h-1 bg-piklo-rose" />}
  </header>;
}

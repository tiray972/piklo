'use client';

import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { ShowcaseSettings } from '../../core/scenes';
import type { GalleryLayout } from '../../core/gallery';
import { Showcase } from './Showcase';
import { ProjectStage } from './ProjectStage';
import './gallery.css';

type Photo = { image: string; caption?: string; description?: string; eyebrow?: string; ctaLabel?: string; ctaHref?: string };
type Props = { items: Photo[]; layout: Exclude<GalleryLayout,'grid'>; edit?: boolean; title?: string;
  showcase?: ShowcaseSettings; stageSize?: string; showCaptions?: boolean };

export function MotionGallery({items, layout, edit, title, showcase, stageSize, showCaptions=true}: Props) {
  const [selected, select] = useState(0);
  const [expanded,setExpanded] = useState(false);
  const viewer = useRef<HTMLDialogElement>(null);
  const slides = useMemo(() => items.map((item, index) => ({
    id: String(index), image: item.image, description: item.description, category: item.eyebrow || title,
    href: item.ctaHref, action: item.ctaHref ? item.ctaLabel || 'Voir le projet' : undefined,
    title: item.caption || 'Photo ' + (index + 1),
  })), [items]);
  const index = Math.min(selected, slides.length - 1);
  if (!slides.length) return null;
  const active = slides[index];
  const go = (step: number) => select((index + step + slides.length) % slides.length);
  const controls = (inViewer: boolean) => <div className="pk-motion-controls">
    <button type="button" aria-label="Image précédente" onClick={()=>go(-1)}><ArrowLeft size={20}/></button>
    <div aria-live="polite" aria-atomic="true">
      {(showCaptions || inViewer) && <strong data-edit={edit && !inViewer ? 'items.'+index+'.caption' : undefined}>
        {items[index].caption || (edit ? 'Ajouter une légende' : '')}
      </strong>}
      <span>{index + 1} / {slides.length}</span>
    </div>
    <button type="button" aria-label="Image suivante" onClick={()=>go(1)}><ArrowRight size={20}/></button>
  </div>;
  return <div className="pk-motion-gallery" data-size={stageSize}>
    {layout === 'showcase' ? <Showcase slides={slides} active={index} edit={edit} onSelect={select}
      scrollTrigger={showcase?.scrollTrigger} backdrop={showcase?.backdrop}
      autoPlayMs={showcase?.autoplay ? (showcase.delay ?? 8)*1000 : 0}
      orbitMotion={showcase?.orbitMotion} suspended={expanded}
      glowColors={[showcase?.glowOne || 'var(--c-accent)',showcase?.glowTwo || 'var(--c-primary)']}
      more={!edit && showcase?.moreHref && <a className="story-more" href={showcase.moreHref}>{showcase.moreLabel || 'Tout voir'} ↗</a>}
      onOpen={()=>{
        if (edit) return;
        if (active.href) window.location.assign(active.href);
        else { viewer.current?.showModal(); setExpanded(true); }
      }}
      colors={[showcase?.glowOne || 'var(--c-accent)',showcase?.glowTwo || 'var(--c-primary)','var(--c-text)']}/>
    : <><div className="pk-motion-stage">
      <ProjectStage
        slides={slides} variant={layout} active={index} label={title || 'Galerie photos'}
        colors={['var(--c-primary)','var(--c-accent)','var(--c-primary)']}
        onSelect={select} onOpen={()=>{if (!edit) viewer.current?.showModal()}}
      />
    </div>
    {controls(false)}</>}
    {!edit && <dialog ref={viewer} onClose={()=>setExpanded(false)} aria-label={active.title} onKeyDown={event=>{
      if(event.key==='ArrowRight')go(1);
      if(event.key==='ArrowLeft')go(-1);
    }} onClick={event=>{if(event.target===event.currentTarget) viewer.current?.close()}}>
      <div>
        <button type="button" className="pk-motion-close" aria-label="Fermer" onClick={()=>viewer.current?.close()}><X size={20}/></button>
        <img src={active.image} alt={active.title} />
        {controls(true)}
      </div>
    </dialog>}
  </div>;
}

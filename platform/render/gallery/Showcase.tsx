'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { bindGalleryNavigation } from './navigation';
import type { StageSlide } from './ProjectStage';
import './showcase.css';

type Story = StageSlide & { description?: string; category?: string; href?: string; action?: string };
type Props = {
  slides: readonly Story[];
  active: number;
  onSelect: (index: number) => void;
  onOpen: (index: number) => void;
  action?: string;
  lang?: 'fr'|'en';
  edit?: boolean;
  fullScreen?: boolean;
  wheelWhenCentered?: boolean;
  colors?: [string, string, string];
};

/** One controlled story at a time. Leave vertical scrolling to the host page when embedded. */
export function Showcase({ slides, active, onOpen, onSelect, lang='fr', edit=false,
  action, fullScreen=false, wheelWhenCentered=false, colors=['#06b6d4','#a855f7','#84cc16'] }: Props) {
  const section = useRef<HTMLElement>(null);
  const position = useRef(active);
  const count = slides.length;
  const index = count ? (active%count+count)%count : 0;
  const next = (delta:number) => onSelect((position.current+delta+count)%count);
  useEffect(()=>{position.current=index},[index]);
  useEffect(()=>{
    const host=section.current;
    if (!host || count < 2) return;
    return bindGalleryNavigation(host,delta=>onSelect((position.current+delta+count)%count),{
      wheel:fullScreen || wheelWhenCentered, verticalTouch:fullScreen,
      allowWheel: direction=>{
        if(!wheelWhenCentered) return true;
        const bounds=host.getBoundingClientRect();
        // Keep wheel navigation local to the visible section, and release at either end.
        return !matchMedia('(prefers-reduced-motion: reduce)').matches &&
          bounds.top>=-32 && bounds.bottom<=innerHeight+32 &&
          (direction>0?position.current<count-1:position.current>0);
      },
      enabled:()=> (!fullScreen || document.documentElement.scrollHeight<=innerHeight+2) && !document.querySelector('dialog[open]'),
    });
  },[count,fullScreen,wheelWhenCentered,onSelect]);
  if(!count)return null;
  const current = slides[index];
  const fr=lang==='fr';
  const view=current.action || action || (fr?'Agrandir':'Enlarge');
  return <section ref={section} className="story-stage" data-full={fullScreen}
    style={{'--sky':colors[0],'--iris':colors[1],'--lime':colors[2]} as CSSProperties}
    onKeyDown={e=>{
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();next(e.key==='ArrowRight'?1:-1)}
    }}>
    <div className="story-inner">
      <div className="story-copy" aria-live="polite">
        <div className="story-label">{current.category || (fr?'Sélection':'Selected work')}</div>
        <div key={current.id} className="story-text" data-long={current.title.length>15}>
          <h3 data-edit={edit?'items.'+index+'.caption':undefined}>{current.title}</h3>
          {(current.description||edit)&&<p data-edit={edit?'items.'+index+'.description':undefined}>{current.description || 'Ajouter une description'}</p>}
        </div>
        {!edit && (current.href
          ? <a className="story-open" href={current.href}>{view}<span aria-hidden="true">↗</span></a>
          : <button type="button" className="story-open" onClick={()=>onOpen(index)}>{view}<span aria-hidden="true">↗</span></button>)}
      </div>
      <div className="story-window" onPointerMove={event=>{
        if(event.pointerType!=='mouse'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
        const el=event.currentTarget,r=el.getBoundingClientRect();
        el.style.setProperty('--pitch',(4-(event.clientY-r.top)/r.height*8)+'deg');
        el.style.setProperty('--yaw',((event.clientX-r.left)/r.width*12-6)+'deg');
      }} onPointerLeave={e=>{e.currentTarget.style.removeProperty('--pitch');e.currentTarget.style.removeProperty('--yaw')}}>
        <div className="story-orbits" aria-hidden="true"><i/><i/><i/></div>
        <div className="story-pile">
          {slides.map((slide,i)=>{
            const d=(i-index+count)%count;
            return <button type="button" key={slide.id} data-layer={Math.min(3,d)} aria-label={slide.title}
              aria-hidden={d>2} tabIndex={d?-1:0} onClick={()=>d?onSelect(i):onOpen(index)}>
              <div aria-hidden="true"><b/><b/><b/></div>
              <img src={slide.image} alt="" draggable={false} loading={fullScreen && d<3?'eager':'lazy'}/>
            </button>
          })}
        </div>
      </div>
      <div className="story-controls">
        <button type="button" onClick={()=>next(-1)} aria-label={fr?'Précédent':'Previous'}>←</button>
        <button type="button" onClick={()=>next(1)} aria-label={fr?'Suivant':'Next'}>→</button>
        <span>{String(index+1).padStart(2,'0')}</span>
        <div><i style={{transform:'scaleX('+((index+1)/count)+')'}}/></div>
        <span>{String(count).padStart(2,'0')}</span>
      </div>
    </div>
  </section>;
}

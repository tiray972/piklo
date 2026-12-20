'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { createRibbon } from './ribbon';
import './stage.css';
import { bindGalleryNavigation } from './navigation';

export type Variant = 'ribbon' | 'carousel' | 'deck';
export type StageSlide = { id: string; image: string; title: string };
export type StageProps = {
  slides: readonly StageSlide[];
  active: number;
  onSelect: (index: number) => void;
  onOpen: (index: number) => void;
  variant?: Variant;
  colors?: [string, string, string];
  label?: string;
  navigation?: 'swipe' | 'fullscreen' | 'external';
};
const mod = (x: number,n: number) => ((x%n)+n)%n;

export function ProjectStage({ slides, active, onSelect, onOpen, variant = 'ribbon',
  colors = ['#a855f7','#06b6d4','#84cc16'], label = 'Réalisations', navigation = 'swipe' }: StageProps) {
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const move = useRef<((value:number)=>void) | null>(null);
  const hit = useRef<((x:number,y:number)=>number|null) | null>(null);
  const count=slides.length;
  const mode=count<3?'carousel':variant;
  const index=count?mod(active,count):0;

  useEffect(()=>{
    const canvas=surface.current;
    const host=root.current;
    if(!canvas||!host||mode!=='ribbon')return;
    const fallback=()=>host.removeAttribute('data-curved');
    // CORS-enabled copies for WebGL. Keep ordinary images available for CSS
    // when an external CDN refuses texture use.
    const images=Array.from(host.querySelectorAll('img'), img=>{
      if(!/^https?:/.test(img.src) || new URL(img.src).origin===location.origin) return img;
      const texture = new Image();
      texture.crossOrigin = 'anonymous';
      texture.src = img.src;
      return texture;
    });
    const renderer=createRibbon(canvas,images,fallback);
    if(!renderer)return;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    let pos=Number(host.dataset.index),target=pos,from=pos,frame=0,start=0;
    function paint(time:number) {
      const t=reduced.matches||target===from?1:Math.min(1,Math.max(0,(time-start)/900));
      const curve=t*t*(3-2*t);
      pos=from+(target-from)*curve;
      const speed=(t===1?0:Math.sin(t*Math.PI))*Math.sign(target-from);
      if(renderer?.draw(pos,speed))host?.setAttribute('data-curved','');
      else fallback();
      frame=t<1?requestAnimationFrame(paint):0;
    }
    const refresh=()=>{if(!frame)frame=requestAnimationFrame(paint)};
    move.current=(to)=>{
      from=pos;
      target+=mod(to-target+count/2,count)-count/2;
      start=performance.now();
      refresh();
    };
    hit.current=renderer.hit;
    const observer=new ResizeObserver(refresh);
    observer.observe(host);
    images.forEach(img=>img.addEventListener('load',refresh));
    reduced.addEventListener('change',refresh);
    refresh();
    return ()=>{
      cancelAnimationFrame(frame);observer.disconnect();
      reduced.removeEventListener('change',refresh);
      images.forEach(img=>img.removeEventListener('load',refresh));
      renderer.dispose();fallback();move.current=null;hit.current=null;
    };
  },[mode,slides,count]);
  useEffect(()=>{move.current?.(index)},[index]);

  useEffect(()=>{
    if(!root.current || count<2 || navigation==='external') return;
    return bindGalleryNavigation(root.current, step=>onSelect(mod(index+step,count)), {
      wheel:navigation==='fullscreen',
    });
  },[count,navigation,index,onSelect]);
  if(!count)return null;
  const pick=(i:number)=>i===index?onOpen(i):onSelect(i);
  return <div ref={root} role="group" aria-label={label} data-index={index} data-mode={mode}
    onKeyDown={event=>{
      if(navigation==='external'||event.altKey||event.metaKey||event.ctrlKey)return;
      if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
        event.preventDefault();
        const next=mod(index+(event.key==='ArrowRight'?1:-1),count);
        onSelect(next);
        root.current?.querySelectorAll('button')[next]?.focus({preventScroll:true});
      }
    }}
    className="ugm-stage" style={{'--hue-a':colors[0],'--hue-b':colors[1],'--hue-c':colors[2]} as CSSProperties}>
    <div className="ugm-aura" aria-hidden="true" style={{transform:'translateX('+Math.sin(index*2)*9+'%)'}} />
    {slides.map((slide,i)=>{
      const delta=mod(i-index+count/2,count)-count/2;
      const d=Math.abs(delta),side=Math.sign(delta);
      const deck=mode==='deck';
      const x=deck?side*(d===1?43:68):side*(d===1?97:164);
      const z=deck?-.28*d:d===0?0:d===1?-.66:-1.55;
      const transform='translate(-50%,-50%) translate3d('+x+'%,0,calc(var(--card) * '+z+')) '+
        (deck?'rotateZ('+side*(d===1?12:21)+'deg) rotateY('+side* -13+'deg)':'rotateY('+side*(d===1?48:76)+'deg)');
      return <button type="button" key={slide.id} className="ugm-shot" aria-label={slide.title}
        aria-hidden={d>1} tabIndex={d? -1:0} onClick={()=>pick(i)}
        style={{transform,zIndex:10-d,opacity:d<=1?1:0,pointerEvents:d>1?'none':'auto',
          '--brightness':d?.68:1} as CSSProperties}>
        <img src={slide.image} alt="" draggable={false} />
      </button>
    })}
    {mode==='ribbon'&&<canvas ref={surface} aria-hidden="true" onClick={e=>{
      const rect=e.currentTarget.getBoundingClientRect();
      const direction=hit.current?.(e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);
      if(direction!=null)pick(mod(index+direction,count));
    }}/>}
  </div>
}

type FixedProps=Omit<StageProps,'variant'>;
export const ProjectRibbon=(props:FixedProps)=><ProjectStage {...props} variant="ribbon"/>;
export const ProjectCarousel=(props:FixedProps)=><ProjectStage {...props} variant="carousel"/>;
export const ProjectDeck=(props:FixedProps)=><ProjectStage {...props} variant="deck"/>;

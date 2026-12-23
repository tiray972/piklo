'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import type { Scene, SceneType } from '../../core/scenes';
import { ObjectViewer } from './ObjectViewer';
import { bindGalleryNavigation } from './navigation';
import './scenes.css';

type Props<K extends SceneType> = { config: Scene<K>; edit?: boolean };
const num = (i:number) => String(i+1).padStart(2,'0');
const field = (edit:boolean|undefined, path:string) => edit ? { 'data-edit':path } : {};

function useMotion(enabled:boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible,setVisible] = useState(false);
  const [paused,setPaused] = useState(false);
  const [reduce,setReduce] = useState(true);
  useEffect(()=>{
    const node=ref.current;
    if (!node || !enabled) return;
    const mq=matchMedia('(prefers-reduced-motion: reduce)');
    let inside=false;
    const sync=()=>{ setVisible(inside && !document.hidden); setReduce(mq.matches); };
    const observer=new IntersectionObserver(([entry])=>{inside=entry.isIntersecting; sync()});
    observer.observe(node);
    sync();
    mq.addEventListener('change',sync);
    document.addEventListener('visibilitychange',sync);
    return ()=>{ observer.disconnect(); mq.removeEventListener('change',sync); document.removeEventListener('visibilitychange',sync); };
  },[enabled]);
  const control=enabled && !reduce && <button className="sc-toggle" type="button" aria-label={paused?'Reprendre l’animation':'Suspendre l’animation'}
    onClick={()=>setPaused(v=>!v)}>{paused?<Play size={17}/>:<Pause size={17}/>}</button>;
  return {ref, control, running:enabled && visible && !paused && !reduce, stop:()=>setPaused(true)};
}

function Copy({config:c, edit}:Props<'text-object'|'text-carousel'>) {
  return <div className="sc-copy"><h2 {...field(edit,'title')}>{c.title}</h2><p {...field(edit,'text')}>{c.text}</p>
    {c.ctaHref && c.ctaLabel && <a className="pk-btn" href={c.ctaHref} {...field(edit,'ctaLabel')}>{c.ctaLabel} ↗</a>}</div>;
}

export function TextObject({config:c, edit}:Props<'text-object'>) {
  const motion=useMotion(c.spin && !edit && c.shape==='cube');
  if(c.shape && c.shape!=='cube')return <div className="sc-grid" data-side={c.imageSide}>
    <Copy config={c} edit={edit}/>
    <div className="sc-media"><ObjectViewer key={c.shape} shape={c.shape} src={c.modelUrl} color={c.objectColor||'#9762ed'}
      spin={c.spin && !edit} duration={c.duration} poster={c.image} label={c.title}/></div>
  </div>;
  return <div className="sc-grid" data-side={c.imageSide}>
    <Copy config={c} edit={edit}/>
    <div ref={motion.ref} className="sc-space sc-media" style={{'--solid':c.objectColor||'var(--c-accent)'} as React.CSSProperties}>
      <div className="sc-cube" aria-hidden="true" style={{animationDuration:c.duration+'s',animationPlayState:motion.running?'running':'paused'}}>
        {['Y(0','Y(90','Y(180','Y(270','X(90','X(-90'].map((angle,i)=><div key={angle}
          style={{transform:'rotate'+angle+'deg) translateZ(19cqw)'}}>
          {c.image?<img src={c.image} alt="" loading="lazy"/>:<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2">
          {Array.from({length:10},(_,j)=><rect key={j} x="22" y="22" width="56" height="56" rx={i%2?26-j:6} transform={'rotate('+j*9+' 50 50)'}/>)}</svg>}
        </div>)}
      </div>
      {motion.control}
    </div>
  </div>;
}

export function TextCarousel({config:c, edit}:Props<'text-carousel'>) {
  const [current,select]=useState(0);
  const n=c.items.length, index=current%n, item=c.items[index];
  const {ref,control,running,stop}=useMotion(!!c.autoplay && !edit);
  useEffect(()=>{
    if (!running) return;
    const timer=setTimeout(()=>select((index+1)%n),(c.delay??6)*1000);
    return ()=>clearTimeout(timer);
  },[running,index,n,c.delay]);
  useEffect(()=>{
    if (ref.current) return bindGalleryNavigation(ref.current,step=>select(i=>(i+step+n)%n),{wheel:false,verticalTouch:false,enabled:()=>!edit});
  },[ref,n,edit]);
  if(!item) return null;
  return <div className="sc-grid" data-side={c.imageSide}>
    <Copy config={c} edit={edit}/>
    <div className="sc-media sc-slider" ref={ref} role="group" aria-label={c.title}
      onFocusCapture={e=>{if(e.target.matches(':focus-visible') && !e.target.closest('.sc-toggle')) stop()}}
      onKeyDown={e=>{if(!edit && ['ArrowLeft','ArrowRight'].includes(e.key))select((index+n+(e.key==='ArrowRight'?1:-1))%n)}}>
      <img className="sc-photo" key={index} style={{objectFit:c.fit}} src={item.image} alt={item.caption||''} loading="lazy"/>
      <div className="sc-bar">
        <span aria-live={running?'off':'polite'}>{num(index)} / {num(n-1)} <b {...field(edit,'items.'+index+'.caption')}>{item.caption}</b></span>
        <button type="button" aria-label="Photo précédente" onClick={()=>select((index+n-1)%n)}><ArrowLeft size={18}/></button>
        {control}
        <button type="button" aria-label="Photo suivante" onClick={()=>select((index+1)%n)}><ArrowRight size={18}/></button>
      </div>
    </div>
  </div>;
}

export function ImagePoints({config:c, edit}:Props<'image-points'>) {
  const [current,select]=useState(0);
  const index=Math.min(current,c.items.length-1);
  return <div className="sc-grid" data-side={c.imageSide}>
    <div className="sc-copy"><h2 {...field(edit,'title')}>{c.title}</h2>
      <div className="sc-list">{c.items.map((it,i)=><div key={i}>
        <button type="button" aria-expanded={index===i} onClick={()=>select(i)}><small>{num(i)}</small>{it.caption}</button>
        {index===i && <p {...field(edit,'items.'+i+'.text')}>{it.text}</p>}
      </div>)}</div>
    </div>
    <div className="sc-media sc-map" style={{'--pin':c.pointColor||'var(--c-accent)'} as React.CSSProperties}>
      <img src={c.image} alt={c.alt} loading="lazy"/>
      {c.items.map((it,i)=><button type="button" key={i} style={{left:'clamp(21px,'+it.x+'%,100% - 21px)',top:'clamp(21px,'+it.y+'%,100% - 21px)'}}
        aria-label={it.caption} aria-pressed={i===index} onClick={()=>select(i)}>{i+1}</button>)}
    </div>
  </div>;
}

export function ImageAccordion({config:c, edit}:Props<'image-accordion'>) {
  const [current,select]=useState(0);
  const index=Math.min(current,c.items.length-1);
  return <div className="sc-grid" data-side={c.imageSide}>
    <div className="sc-copy"><h2 {...field(edit,'title')}>{c.title}</h2><div className="sc-list">
      {c.items.map((it,i)=><div key={i}>
        <button type="button" onClick={()=>select(i)} aria-expanded={index===i} aria-disabled={index===i}>
          {c.numbered && <small>{num(i)}</small>}{it.caption}<span aria-hidden="true">{i===index?'−':'+'}</span>
        </button>
        {index===i && <p {...field(edit,'items.'+i+'.text')}>{it.text}</p>}
      </div>)}
    </div></div>
    {c.items[index] && <div className="sc-media"><img className="sc-photo" key={index} src={c.items[index].image} alt={c.items[index].caption} loading="lazy"/></div>}
  </div>;
}

export function ScrollStory({config:c, edit}:Props<'scroll-story'>) {
  const rail=useRef<HTMLDivElement>(null);
  const [index,select]=useState(0);
  useEffect(()=>{
    if(!rail.current)return;
    const nodes=Array.from(rail.current.children);
    let observer:IntersectionObserver;
    function observe(){
      observer?.disconnect();
      const edge=Math.floor(window.innerHeight/2)-1;
      observer=new IntersectionObserver(entries=>{
        for(const row of entries) if(row.isIntersecting)select(Number((row.target as HTMLElement).dataset.step));
      },{rootMargin:'-'+edge+'px 0px'});
      nodes.forEach(node=>observer.observe(node));
    }
    observe();
    window.addEventListener('resize',observe);
    return ()=>{observer.disconnect(); window.removeEventListener('resize',observe)};
  },[c.items.length]);
  return <div className="sc-tour" data-height={c.height}>
    <h2 {...field(edit,'title')}>{c.title}</h2>
    <div className="sc-grid" data-side={c.imageSide}>
      <div ref={rail}>{c.items.map((it,i)=><div className="sc-step" key={i} data-step={i}>
        <img className="sc-photo" src={it.image} alt={it.caption} loading="lazy"/>
        <small>{num(i)} / {num(c.items.length-1)}</small><h3 {...field(edit,'items.'+i+'.caption')}>{it.caption}</h3>
        <p {...field(edit,'items.'+i+'.text')}>{it.text}</p>
      </div>)}</div>
      <div className="sc-media" aria-hidden="true">{c.items.map((it,i)=><img key={i} src={it.image} alt="" loading="lazy" data-active={i===Math.min(index,c.items.length-1)}/>)}</div>
    </div>
  </div>;
}

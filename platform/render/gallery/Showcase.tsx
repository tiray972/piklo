'use client';

import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { useStoryScroll } from './useStoryScroll';
import { bindGalleryNavigation } from './navigation';
import type { StageSlide } from './ProjectStage';
import { OrbitBackdrop } from './OrbitBackdrop';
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
  scrollTrigger?: boolean;
  more?: ReactNode;
  orbitMotion?: boolean;
  suspended?: boolean;
  autoPlayMs?: number;
  backdrop?: 'orbits' | 'glow' | 'plain';
  glowColors?: [string, string];
  colors?: [string, string, string];
};

/** One controlled story at a time. Leave vertical scrolling to the host page when embedded. */
export function Showcase({ slides, active, onOpen, onSelect, lang='fr', edit=false,
  more, orbitMotion=false, suspended=false, autoPlayMs=0, backdrop='orbits', glowColors,
  action, fullScreen=false, scrollTrigger=false, colors=['#06b6d4','#a855f7','#84cc16'] }: Props) {
  const section = useRef<HTMLElement>(null);
  const position = useRef(active);
  const count = slides.length;
  const index = count ? (active%count+count)%count : 0;
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduce, setReduce] = useState(true);
  const pinned = scrollTrigger && !reduce && !edit && !fullScreen && count>1;
  const choose = useStoryScroll(section,pinned,count,onSelect);
  const automatic = !pinned && autoPlayMs>0 && count>1 && !edit;
  const moving = visible && !suspended && !paused && !reduce && !edit;
  const cycling = automatic && moving;
  const next = (delta:number) => choose((position.current+delta+count)%count);
  useEffect(()=>{
    const el = section.current;
    if (!el || !count) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let inView = false;
    const sync = () => {
      setVisible(inView && !document.hidden);
      setReduce(motion.matches);
    };
    const observer = new IntersectionObserver(([entry])=>{
      inView = entry.intersectionRatio >= .55;
      sync();
    }, { threshold: [0, .55] });
    observer.observe(el);
    sync();
    document.addEventListener('visibilitychange',sync);
    motion.addEventListener('change',sync);
    return ()=>{
      observer.disconnect();
      document.removeEventListener('visibilitychange',sync);
      motion.removeEventListener('change',sync);
    };
  },[count]);

  useEffect(()=>{
    if (!cycling) return;
    const timer = window.setTimeout(()=>onSelect((index+1)%count), autoPlayMs);
    return ()=>window.clearTimeout(timer);
  },[autoPlayMs, cycling, count, index, onSelect]);

  useEffect(()=>{position.current=index},[index]);
  useEffect(()=>{
    const host=section.current;
    if (!host || count < 2) return;
    return bindGalleryNavigation(host,delta=>choose((position.current+delta+count)%count),{
      wheel:fullScreen, verticalTouch:fullScreen,
      enabled:()=> (!fullScreen || document.documentElement.scrollHeight<=innerHeight+2) && !document.querySelector('dialog[open]'),
    });
  },[count,fullScreen,choose]);
  if(!count)return null;
  const current = slides[index];
  const fr=lang==='fr';
  const view=current.action || action || (fr?'Agrandir':'Enlarge');
  return <div className="story-track" data-pinned={pinned} style={{'--story-steps':count-1} as CSSProperties}>
    <section ref={section} className="story-stage" data-full={fullScreen} data-backdrop={backdrop} data-moving={moving && orbitMotion}
    onFocusCapture={e=>{
      if ((automatic || orbitMotion) && e.target.matches(':focus-visible') && !e.target.closest('.story-play')) setPaused(true);
    }}
    style={{'--glow-a':glowColors?.[0] ?? colors[0],'--glow-b':glowColors?.[1] ?? colors[1],'--sky':colors[0],'--iris':colors[1],'--lime':colors[2]} as CSSProperties}
    onKeyDown={e=>{
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();next(e.key==='ArrowRight'?1:-1)}
    }}>
    <div className="story-inner">
      <div className="story-copy" aria-live={cycling?'off':'polite'}>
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
        {backdrop==='orbits' && <OrbitBackdrop moving={moving && orbitMotion}/>}
        <div className="story-pile">
          {slides.map((slide,i)=>{
            const d=(i-index+count)%count;
            return <button type="button" key={slide.id} data-layer={Math.min(3,d)} aria-label={slide.title}
              aria-hidden={d>2} tabIndex={d?-1:0} onClick={()=>d?choose(i):onOpen(index)}>
              <div aria-hidden="true"><b/><b/><b/></div>
              <img src={slide.image} alt="" draggable={false} loading={fullScreen && d<3?'eager':'lazy'}/>
            </button>
          })}
        </div>
      </div>
      <div className="story-controls">
        <button type="button" onClick={()=>next(-1)} aria-label={fr?'Précédent':'Previous'}>←</button>
        {(automatic || (orbitMotion && backdrop==='orbits')) && !edit && !reduce && (
          <button type="button" className="story-play" onClick={()=>setPaused(v=>!v)}
            aria-label={paused?(fr?'Reprendre le défilement':'Play slideshow'):(fr?'Mettre en pause':'Pause slideshow')}>
            <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true" fill="currentColor">
              {cycling && <circle key={index} cx="22" cy="22" r="21" fill="none" stroke="var(--lime)" strokeWidth="1.8"
                pathLength="1" strokeDasharray="1" transform="rotate(-90 22 22)" style={{animationDuration:autoPlayMs+'ms'}}/>}
              <path d={paused?'M17 14L30 22 17 30Z':'M16 15h4v14h-4zM24 15h4v14h-4z'}/>
            </svg>
          </button>
        )}
        <button type="button" onClick={()=>next(1)} aria-label={fr?'Suivant':'Next'}>→</button>
        <span>{String(index+1).padStart(2,'0')}</span>
        <div><i style={{transform:'scaleX('+((index+1)/count)+')'}}/></div>
        <span>{String(count).padStart(2,'0')}</span>
        {more}
      </div>
    </div>
  </section></div>;
}

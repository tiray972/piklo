'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';

/** The page owns scrolling, including inertia, reverse scrolling and keyboard navigation. */
export function useStoryScroll(section:RefObject<HTMLElement|null>, enabled:boolean, count:number, onSelect:(i:number)=>void) {
  const jump = useRef<((i:number)=>void) | null>(null);
  useEffect(()=>{
    const stage = section.current;
    const track = stage?.parentElement;
    if (!enabled || !stage || !track || count < 2) return;
    let previous = -1;
    let frame = 0;
    let step = 0;
    let top = 0;
    const update = () => {
      frame = 0;
      const distance = top - track.getBoundingClientRect().top;
      const next = Math.max(0, Math.min(count-1, Math.round(distance/step)));
      if (previous !== next) {
        previous = next;
        onSelect(next);
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const measure = () => {
      step = (track.offsetHeight - stage.offsetHeight)/(count-1);
      top = parseFloat(getComputedStyle(stage).top) || 0;
      if (step > 0) schedule();
    };
    jump.current = i => {
      if (!step) return;
      const delta = track.getBoundingClientRect().top - top;
      // Do not yank a partially visible section into view when using its buttons.
      if (delta > 2 || delta < -step*(count-1)-2) return;
      window.scrollBy({top:delta + i*step, behavior:'instant'});
    };
    const resize = new ResizeObserver(measure);
    resize.observe(track);
    resize.observe(stage);
    measure();
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',measure);
    return ()=>{
      jump.current=null;
      resize.disconnect();
      window.removeEventListener('scroll',schedule);
      window.removeEventListener('resize',measure);
      cancelAnimationFrame(frame);
    };
  },[section,enabled,count,onSelect]);
  return useCallback((i:number)=>{
    jump.current?.(i);
    onSelect(i);
  },[onSelect]);
}

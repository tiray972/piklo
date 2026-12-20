/**
 * Bind to the gallery section, never the full document. Embedded galleries can
 * leave wheel off so normal vertical page scrolling keeps working.
 */
export function bindGalleryNavigation(
  area: HTMLElement,
  advance: (step: number) => void,
  { wheel = false, verticalTouch = wheel, allowWheel = () => true, enabled = () => true }: { wheel?: boolean; verticalTouch?: boolean; allowWheel?: (direction: number) => boolean; enabled?: () => boolean } = {},
) {
  const events = new AbortController();
  const { signal } = events;
  let last = 0, lock = 0, sum = 0, suppress = 0;
  let start: { x:number; y:number } | null = null;
  if (wheel) area.addEventListener('wheel', e => {
    if (!enabled() || e.ctrlKey || e.metaKey || e.altKey) return;
    const time = performance.now();
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (!delta || !allowWheel(Math.sign(delta))) return;
    e.preventDefault();
    const gap = time-last;
    last = time;
    if (time < lock || (gap < 110 && sum === Infinity)) return;
    if (gap >= 110 || sum === Infinity || Math.sign(sum) !== Math.sign(delta)) sum = 0;
    sum += delta * (e.deltaMode ? 35 : 1);
    if (Math.abs(sum) < 24) return;
    advance(Math.sign(sum));
    lock = time + 580;
    sum = Infinity;
  }, {passive:false, signal});
  area.addEventListener('pointerdown', e => {
    if (enabled() && e.isPrimary && e.button===0) start={x:e.clientX,y:e.clientY};
  }, {signal});
  window.addEventListener('pointerup', e => {
    const origin=start;
    start=null;
    if (!origin || !enabled()) return;
    const dx=origin.x-e.clientX, dy=origin.y-e.clientY;
    if (Math.abs(dx)>44 && Math.abs(dx)>Math.abs(dy)) {
      suppress=performance.now()+320;
      advance(Math.sign(dx));
    }
  }, {signal});
  window.addEventListener('pointercancel',()=>{start=null}, {signal});
  area.addEventListener('click', e => {
    if (performance.now()<suppress && e.detail) { e.preventDefault(); e.stopPropagation(); }
  }, {capture:true,signal});
  if (verticalTouch) {
    let touch:Touch|null=null;
    area.addEventListener('touchstart', e => { touch=e.touches.length===1 ? e.touches[0] : null }, {passive:true,signal});
    area.addEventListener('touchend', e => {
      if (!touch || !enabled()) return;
      const dy=touch.clientY-e.changedTouches[0].clientY;
      if (allowWheel(Math.sign(dy)) && Math.abs(dy)>44 && Math.abs(dy)>Math.abs(touch.clientX-e.changedTouches[0].clientX)) advance(Math.sign(dy));
      touch=null;
    }, {passive:true,signal});
  }
  return () => events.abort();
}

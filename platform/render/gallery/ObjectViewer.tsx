'use client';
import React,{useEffect,useRef,useState} from 'react';
import { Pause, Play, RotateCcw, RotateCw } from 'lucide-react';
import './object.css';

type Props={shape:'lampe'|'sculpture'|'glb';src?:string;poster?:string;color:string;spin:boolean;duration:number;label:string;interactive?:boolean};
type Mounted=Awaited<ReturnType<typeof import('./modelScene').mountObject>>;

export function ObjectViewer({shape,src='',poster,color,spin,duration,label,interactive=true}:Props){
  const canvas=useRef<HTMLCanvasElement>(null),scene=useRef<Mounted|null>(null);
  const [visible,show]=useState(false),[requested,request]=useState(false),[reduced,reduce]=useState(true);
  const [phase,status]=useState<'wait'|'ready'|'error'>('wait');
  const [running,play]=useState(spin);
  const [angle,turn]=useState(.45);
  const position=useRef(.45),pointer=useRef<{x:number;angle:number}|null>(null);
  useEffect(()=>{
    const node=canvas.current!;
    const mq=matchMedia('(prefers-reduced-motion: reduce)');
    let inside=false;
    const sync=()=>{show(inside&&!document.hidden);reduce(mq.matches);if(mq.matches)play(false)};
    const observer=new IntersectionObserver(([entry])=>{inside=entry.isIntersecting;sync();if(inside)request(true)});
    observer.observe(node);sync();mq.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);
    return ()=>{observer.disconnect();mq.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync)};
  },[]);
  useEffect(()=>play(spin&&!reduced),[spin,reduced]);
  useEffect(()=>{
    if(!requested)return;
    const controller=new AbortController(),node=canvas.current!;
    status('wait');
    import('./modelScene').then(m=>m.mountObject(node,shape,src,controller.signal)).then(result=>{
      if(controller.signal.aborted){result.dispose();return}
      scene.current=result;status('ready');
    }).catch(()=>{if(!controller.signal.aborted)status('error')});
    return ()=>{controller.abort();scene.current?.dispose();scene.current=null};
  },[shape,src,requested]);
  useEffect(()=>{
    const current=scene.current;
    if(!current || phase!=='ready' || !visible)return;
    let frame=0,last=0;
    const draw=()=>current.draw(position.current,color);
    const resize=new ResizeObserver(()=>{current.resize();draw()});
    resize.observe(canvas.current!);
    const tick=(now:number)=>{
      if(last)position.current+=Math.min(80,now-last)*Math.PI*2/(duration*1000);
      last=now;draw();frame=requestAnimationFrame(tick);
    };
    current.resize();draw();
    if(running)frame=requestAnimationFrame(tick);
    return ()=>{cancelAnimationFrame(frame);resize.disconnect()};
  },[phase,visible,color,running,duration,angle]);
  function rotate(value:number){play(false);position.current=value;turn(value)}
  return <div className="pk-object">
    <canvas ref={canvas} role="img" aria-label={label} data-state={phase}
      onPointerDown={e=>{if(!interactive)return;pointer.current={x:e.clientX,angle:position.current};e.currentTarget.setPointerCapture(e.pointerId)}}
      onPointerMove={e=>{const start=pointer.current;if(start && interactive)rotate(start.angle+(e.clientX-start.x)*.016)}}
      onLostPointerCapture={()=>{pointer.current=null}}/>
    {phase!=='ready' && <div className="pk-object-poster" role="status">{poster?<img src={poster} alt={label}/>:phase==='wait'?'Préparation de la vue 3D…':'Vue 3D indisponible. '+label}</div>}
    {phase==='ready' && interactive && <div className="pk-object-bar">
      <button type="button" aria-label="Tourner à gauche" onClick={()=>rotate(position.current-Math.PI/4)}><RotateCcw size={17}/></button>
      <button type="button" aria-label={running?'Pause':'Lecture'} onClick={()=>play(v=>!v)}>{running?<Pause size={17}/>:<Play size={17}/>}</button>
      <button type="button" aria-label="Tourner à droite" onClick={()=>rotate(position.current+Math.PI/4)}><RotateCw size={17}/></button>
      {shape==='lampe' && <button type="button" onClick={()=>rotate(Math.PI)}>Voir le dos</button>}
    </div>}
  </div>;
}

export function PikloLab({initial='lampe',src}:{initial?:Props['shape'];src?:string}){
  const [shape,pick]=useState(initial),[color,tint]=useState('#9164fd'),[duration,speed]=useState(24);
  return <div className="pk-lab" style={{'--tone':color} as React.CSSProperties}>
    <div className="pk-lab-top"><strong>Studio 3D <span>par Piklo</span></strong>
      <select aria-label="Objet à explorer" value={shape} onChange={e=>pick(e.target.value as Props['shape'])}>
        <option value="lampe">Lampe</option><option value="sculpture">Sculpture</option>{src&&<option value="glb">Modèle importé</option>}
      </select>
    </div>
    <ObjectViewer key={shape} shape={shape} src={src} label={shape==='lampe'?'Lampe de table avec prise à l’arrière du socle':shape==='glb'?'Modèle 3D importé':'Sculpture en métal entrelacé'} color={color} duration={duration} spin={false}/>
    <div className="pk-lab-bottom">
      {shape!=='glb' && <div>{[['#9164fd','Violet'],['#1abcda','Bleu'],['#b5df39','Vert'],['#ef744c','Orange']].map(([value,name])=>
        <button type="button" key={value} aria-label={name} aria-pressed={value===color} style={{background:value}} onClick={()=>tint(value)}/>)}</div>}
      <label>Un tour en {duration} s<input aria-label="Durée d’un tour" type="range" min="6" max="48" step="3" value={duration} onChange={e=>speed(Number(e.target.value))}/></label>
    </div>
  </div>;
}

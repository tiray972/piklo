import React from 'react';
import { modelPath } from '../../core/glb';
import { PikloLab } from './ObjectViewer';

/** Only entire blocks can become interactive. All other content keeps the plain text renderer. */
export function ArticleBody({body,renderText}:{body:string;renderText:(text:string)=>React.ReactNode}){
  let count=0;
  return <>{body.replace(/\r\n/g,'\n').split(/\n\s*\n/).map((text,index)=>{
    const key=text.trim().match(/^\[\[PIKLO:([^\]\s]{1,500})\]\]$/)?.[1];
    if(key && (key==='lampe'||key==='sculpture'||modelPath.test(key)) && ++count<=2){
      return <div key={index} style={{marginBlock:'2em'}}>
        {key==='lampe'||key==='sculpture'?<PikloLab initial={key}/>:<PikloLab initial="glb" src={key}/>}
      </div>;
    }
    return <React.Fragment key={index}>{renderText(text)}</React.Fragment>;
  })}</>;
}

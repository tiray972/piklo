'use client';
import React,{useState} from 'react';
import {api,input,Erreur} from './client';
import {useEditedSite} from './ImageField';
import {isEmbeddedModel} from '../core/glb';

export function ModelField({value,onChange}:{value:string;onChange:(value:string)=>void}){
  const site=useEditedSite();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function upload(file?:File){
    if(!file || !site)return;
    setBusy(true);setError('');
    try{
      if(file.size>650*1024)throw Error('Au-delà de 650 Ko, utilisez une adresse HTTPS.');
      if(!isEmbeddedModel(new Uint8Array(await file.arrayBuffer())))throw Error('Choisissez un GLB 2.0 autonome sans compression Draco ou Meshopt.');
      const data=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('Lecture impossible'));reader.readAsDataURL(file);
      });
      const res=await api<{url:string}>('/api/platform/sites/'+site+'/media',{method:'POST',body:{data,name:file.name}});
      if(!res.ok)throw Error(res.error);
      onChange(res.data.url);
    }catch(e){setError(e instanceof Error?e.message:'Import impossible')}
    finally{setBusy(false)}
  }
  return <div className="space-y-2">
    <label className="block text-sm">Modèle 3D
      <input className={input} value={value} disabled={busy} placeholder="https://…/objet.glb" onChange={e=>onChange(e.target.value)}/>
    </label>
    {site&&<input aria-label="Importer un GLB" className="w-full text-xs" type="file" accept=".glb,model/gltf-binary" disabled={busy}
      onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/>}
    <p className="text-xs text-neutral-500">{busy?'Import en cours…':'GLB 2.0 autonome. Import dans Piklo jusqu’à 650 Ko ou lien HTTPS jusqu’à 8 Mo, avec accès CORS. Les fichiers importés sont accessibles par leur lien.'}</p>
    <Erreur>{error}</Erreur>
  </div>;
}

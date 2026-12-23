/** A single GLB 2.0 with embedded geometry and textures. No sidecar downloads. */
export const maxModelBytes = 8 * 1024 * 1024;
export const modelPath = /^(?:\/m\/[a-zA-Z0-9_-]{3,64}\/med_[a-z0-9]{16}\.glb|https:\/\/[^\s\\/?#@]+\/[^\s\\?#]+\.glb(?:\?[^\s#]*)?)$/i;
export function isEmbeddedModel(bytes:Uint8Array) {
  if(bytes.length<32 || bytes.length>maxModelBytes) return false;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u32=(i:number)=>view.getUint32(i,true);
  if(u32(0)!==0x46546c67 || u32(4)!==2 || u32(8)!==bytes.length || u32(16)!==0x4e4f534a) return false;
  const end=20+u32(12);
  if(end%4 || end+8>=bytes.length || u32(end+4)!==0x004e4942 || end+8+u32(end)!==bytes.length) return false;
  try {
    const data=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
    return data.asset?.version==='2.0' && Array.isArray(data.meshes) && data.meshes.length>0 &&
      data.buffers?.length===1 && data.buffers[0].uri===undefined && data.buffers[0].byteLength<=u32(end) &&
      (data.images ?? []).every((image:{uri?:string;bufferView?:number;mimeType?:string})=>
        image.uri===undefined && Number.isInteger(image.bufferView) && ['image/jpeg','image/png','image/webp'].includes(image.mimeType||'')) &&
      !(data.extensionsRequired??[]).some((name:string)=>['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(name));
  } catch {return false}
}

export async function fetchModel(url:string,signal:AbortSignal){
  if(!modelPath.test(url)) throw Error('Adresse GLB invalide');
  const response=await fetch(url,{signal,credentials:'omit'});
  if(!response.ok || !response.body || Number(response.headers.get('content-length'))>maxModelBytes) throw Error('Modèle indisponible');
  const reader=response.body.getReader();
  const parts:Uint8Array[]=[];
  let size=0;
  while(true){
    const chunk=await reader.read();
    if(chunk.done)break;
    size+=chunk.value.byteLength;
    if(size>maxModelBytes){await reader.cancel();throw Error('Modèle trop lourd')}
    parts.push(chunk.value);
  }
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const part of parts){bytes.set(part,offset);offset+=part.length}
  if(!isEmbeddedModel(bytes)) throw Error('Modèle GLB non pris en charge');
  return bytes.buffer;
}

import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {ArticleBody} from './ArticleBody';
import {isEmbeddedModel,modelPath} from '../../core/glb';
import {saveMedia,publicMedia} from '../../core/media';
import {memoryStore} from '../../core/store';
import {createSite} from '../../core/sites';
import {PRESETS} from '../../presets';
import {SECTION_DEFAULTS,validateSection} from '../../core/registry';

function glb(uri?:string){
  const metadata=JSON.stringify({asset:{version:'2.0'},meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:36,uri}],
    bufferViews:[{buffer:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'}]});
  const json=Buffer.from(metadata.padEnd(Math.ceil(metadata.length/4)*4));
  const file=Buffer.alloc(28+json.length+36);
  [0x46546c67,2,file.length,json.length,0x4e4f534a].forEach((value,i)=>file.writeUInt32LE(value,4*i));
  json.copy(file,20);
  file.writeUInt32LE(36,20+json.length);file.writeUInt32LE(0x004e4942,24+json.length);
  return file;
}
describe('Objets 3D et blog',()=>{
  it('refuse les GLB tronqués ou avec dépendance distante',()=>{
    expect(isEmbeddedModel(glb())).toBe(true);
    expect(isEmbeddedModel(glb().subarray(0,-2))).toBe(false);
    expect(isEmbeddedModel(glb('https://example.test/texture.bin'))).toBe(false);
  });
  it('range le fichier dans le site autorisé et conserve le type du fichier',async()=>{
    const store=memoryStore();
    const site=await createSite(store,{name:'Studio',workspaceId:'ws',createdBy:'u1',baseHost:'piklo.test',preset:PRESETS.agence,kind:'self'});
    const data=glb().toString('base64');
    await expect(saveMedia(store,'another',site.siteId,{data},'u1')).rejects.toThrow();
    const media=await saveMedia(store,'ws',site.siteId,{data},'u1');
    expect(modelPath.test(media.url)).toBe(true);
    const file=media.url.split('/').pop()!;
    expect((await publicMedia(store,site.siteId,file))?.type).toBe('model/gltf-binary');
    expect(await publicMedia(store,site.siteId,file.replace('.glb','.jpg'))).toBeNull();
  });
  it('préserve les cubes et contrôle les liens',()=>{
    const shape='text-object',base={...SECTION_DEFAULTS[shape],shape:undefined};
    expect(validateSection(shape,base)).toMatchObject({ok:true,settings:{shape:'cube'}});
    for(const modelUrl of ['javascript:x','//example.org/file.glb','https://example.org/a.obj','']){
      expect(validateSection(shape,{...base,shape:'glb',modelUrl}).ok).toBe(false);
    }
    expect(validateSection(shape,{...base,shape:'glb',modelUrl:'https://example.org/lamp.glb'}).ok).toBe(true);
  });
  it('ne traite que les blocs prévus et laisse le texte intact',()=>{
    const body=['Avant','[[PIKLO:lampe]]','[[PIKLO:javascript:alert(1)]]','[[PIKLO:sculpture]]','[[PIKLO:lampe]]','<script>test</script>'].join('\n\n');
    const html=renderToStaticMarkup(<ArticleBody body={body} renderText={v=><p>{v}</p>}/>);
    expect(html.match(/<canvas/g)).toHaveLength(2);
    expect(html).toContain('&lt;script&gt;');expect(html).not.toContain('<script>');
    expect(html).toContain('[[PIKLO:javascript:alert(1)]]');
  });
});

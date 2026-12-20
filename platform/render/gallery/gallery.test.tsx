import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SECTION_DEFAULTS, validateSection } from '../../core/registry';
import { buildFixtures } from '../../fixtures';
import { memoryStore } from '../../core/store';
import { resolveHost } from '../../core/sites';
import { SectionOnly } from '../SitePage';

const items = [1,2,3].map(i=>({ image:'/image-'+i+'.webp', caption:'Photo '+i }));
async function render(layout?: string, photos=items) {
  const now=new Date('2026-12-03T10:00:00Z');
  const res=await resolveHost(memoryStore(await buildFixtures(now)), 'vitrine.localhost:3000',{now});
  if(res.kind!=='site')throw Error(res.kind);
  return renderToStaticMarkup(<SectionOnly site={res.site} section={{id:'photos',type:'gallery',settings:{layout,items:photos}}}/>);
}
describe('Galerie Piklo',()=>{
  it('conserve les galeries historiques et les petites collections',async()=>{
    for(const html of [await render(),await render('grid'),await render('deck',items.slice(1))]){
      expect(html).toContain('class="pk-gallery"');
      expect(html).not.toContain('class="ugm-stage"');
    }
  });
  it.each(['deck','carousel','ribbon'])('valide et rend le mode %s',async layout=>{
    expect(validateSection('gallery',{items,layout})).toMatchObject({ok:true,settings:{layout}});
    const html=await render(layout);
    expect(html).toContain('data-mode="'+layout+'"');
    expect(html).toContain('Photo 1');
    expect(html).not.toContain('gustave-immo.jpg');
  });
  it('rend le texte de la scène et limite la taille de chaque description',async()=>{
    const stories=items.map(it=>({...it,description:'Une réalisation à découvrir'}));
    expect(await render('showcase',stories)).toContain('Une réalisation à découvrir');
    expect(validateSection('gallery',{items:stories,layout:'showcase'}).ok).toBe(true);
    expect(validateSection('gallery',{items:[{...stories[0],description:'a'.repeat(401)}]}).ok).toBe(false);
  });
  it('valide le modèle inséré et refuse un mode inconnu',()=>{
    expect(validateSection('gallery',SECTION_DEFAULTS.gallery)).toMatchObject({ok:true,settings:{layout:'deck'}});
    expect(validateSection('gallery',{items,layout:'unknown'}).ok).toBe(false);
  });
});

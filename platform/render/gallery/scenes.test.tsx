import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SECTION_CATEGORIES, SECTION_DEFAULTS, validateSection, type SectionType } from '../../core/registry';
import { createSite, siteOf, toPublicSite } from '../../core/sites';
import { memoryStore } from '../../core/store';
import { PRESETS } from '../../presets';
import { SectionOnly } from '../SitePage';

async function render(type:SectionType, settings=SECTION_DEFAULTS[type]){
  const store=memoryStore();
  const created=await createSite(store,{name:'Studio',workspaceId:'ws',createdBy:'u1',baseHost:'piklo.test',preset:PRESETS.agence,kind:'self'});
  const site=await siteOf(store,'ws',created.siteId);
  const parsed=validateSection(type,settings);
  if(!parsed.ok)throw Error(parsed.error);
  return renderToStaticMarkup(<SectionOnly site={toPublicSite(site,site.draft,1)} section={{id:'scene',type,settings:parsed.settings}}/>);
}

describe('Mouvement et 3D',()=>{
  it.each(SECTION_CATEGORIES['Mouvement et 3D'])('rend le modèle %s indépendamment',async type=>{
    expect(await render(type)).toContain('data-section="'+type+'"');
    expect(Object.values(SECTION_CATEGORIES).flat().filter(t=>t===type)).toHaveLength(1);
  });
  it('valide les réglages et distingue halos, orbites et fond uni',async()=>{
    const type='vitrine-3d';
    const settings={...SECTION_DEFAULTS[type],backgroundColor:'#010203',glowOne:'#112233',moreHref:'/projets',moreLabel:'Nos projets'};
    const glow=await render(type,{...settings,backdrop:'glow'});
    expect(glow).toContain('#010203');
    expect(glow).toContain('--glow-a:#112233');
    expect(glow).toContain('href="/projets"');
    expect(glow).not.toContain('animateMotion');
    expect(await render(type,{...settings,backdrop:'plain'})).toContain('data-backdrop="plain"');
    expect(await render(type,settings)).toContain('animateMotion');
    for(const bad of [{delay:1},{delay:31},{glowOne:'red'},{moreHref:'javascript:void(0)'},{backdrop:'invalid'}]){
      expect(validateSection(type,{...settings,...bad}).ok).toBe(false);
    }
    expect(validateSection(type,{...settings,scrollTrigger:true})).toMatchObject({ok:true,settings:{scrollTrigger:true}});
    expect(validateSection(type,{...settings,scrollTrigger:'false'}).ok).toBe(false);
    const legacy=validateSection(type,{items:settingsItems(type)});
    expect(legacy.ok && legacy.settings.autoplay).toBeUndefined();
  });
  it('refuse les points hors image, les liens actifs et les collections trop petites',()=>{
    const points='image-points';
    expect(validateSection(points,{...SECTION_DEFAULTS[points],items:[{...settingsItems(points)[0],x:101}]}).ok).toBe(false);
    for(const [type,invalid] of [['photo-ribbon',{items:[]}],['text-object',{duration:3}],['text-carousel',{ctaHref:'javascript:alert(1)'}]] as const)
      expect(validateSection(type,{...SECTION_DEFAULTS[type],...invalid}).ok).toBe(false);
  });
});
function settingsItems(type:SectionType){return SECTION_DEFAULTS[type].items as Record<string,unknown>[];}

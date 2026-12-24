import { describe, expect, it, vi } from 'vitest';
import { memoryStore } from './store';
import { PRESETS } from '../presets';
import { createSite, siteOf, editDraft } from './sites';
import { fillHome } from './editorial';

const answer={
  title:'Atelier vélo à Antibes',subtitle:'Nous réparons les vélos de ville.',description:'Entretien de vélos à Antibes.',
  presentation:'cube',introTitle:'Votre atelier',intro:'Roulez en ville avec un vélo bien entretenu.',
  offers:[{title:'Révision',text:'Faites vérifier les freins de votre vélo.'}],
  faq:[{q:'Où se trouve l’atelier ?',a:'À Antibes.'}], contactTitle:'Une question ?',contactText:'Décrivez votre vélo.',
  ctaHref:'https://example.test',html:'<script/>',
};
async function setup(preset=PRESETS.vitrine){
  const store=memoryStore();
  const created=await createSite(store,{name:'Vélo',workspaceId:'ws',createdBy:'u1',baseHost:'piklo.test',preset,kind:'self',brief:'Atelier vélo à Antibes, révisions et freins.',shop:true});
  const get=()=>siteOf(store,'ws',created.siteId);
  return {store,get,site:await get()};
}
describe('Accueil IA en libre-service',()=>{
  it.each(Object.keys(PRESETS))('compose uniquement l’accueil privé pour %s',async id=>{
    const {store,get,site}=await setup(PRESETS[id]);
    const writer=vi.fn(async()=>answer);
    await fillHome(store,site,writer);
    const updated=await get();
    expect(updated.published).toBeNull();
    expect(updated.shop).toBe(true);
    expect(updated.draft.pages.filter(p=>p.path)).toEqual(site.draft.pages.filter(p=>p.path));
    const page=updated.draft.pages.find(p=>!p.path)!;
    expect(page.description).toEqual(answer.description);
    expect(page.sections.map(s=>s.type)).toEqual(expect.arrayContaining([id==='salon'||id==='barbier'||id==='institut'||id==='ongles'?'hero-booking':'hero','text-object','services','faq']));
    expect(JSON.stringify(page)).not.toContain('example.test');
    expect(JSON.stringify(page)).not.toContain('<script');
    expect(writer).toHaveBeenCalledTimes(1);
    expect(JSON.parse((writer.mock.calls[0] as unknown as string[])[0])).toEqual({name:'Vélo',brief:site.brief,shop:true});
  });
  it('conserve le modèle si la sortie IA est invalide et ne remplace jamais une modification concurrente',async()=>{
    const {store,get,site}=await setup();
    await expect(fillHome(store,site,async()=>({...answer,title:'<script/>'}))).rejects.toThrow();
    expect((await get()).draft).toEqual(site.draft);
    await editDraft(store,'ws',site.siteId,draft=>({...draft,name:'Nouveau nom'}));
    await expect(fillHome(store,site,async()=>answer)).rejects.toThrow(/modifié ailleurs/);
    expect((await get()).draft.name).toBe('Nouveau nom');
  });
});

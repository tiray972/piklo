// Lien d'une démo à envoyer au prospect (17/12/2026) : code relisible par l'agence, changé, retiré, prolongé ;
// le code voyage dans le lien ; jamais servi au public.
import { describe, it, expect } from 'vitest';
import { memoryStore } from './store';
import { createSite, getSiteDetail, listSites, resolveHost, updateDemoLink } from './sites';
import { demoShareMessage, demoShareUrl, isLocalUrl, shareUrl } from './demo-link';
import { PRESETS } from '../presets';

const NOW = new Date('2026-12-17T10:00:00Z');
const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);

async function demo(accessCode: string | null = 'Plombier26') {
  const store = memoryStore();
  const out = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.immobilier, name: 'Agence Durand', kind: 'demo', baseHost: 'piklo.test', accessCode, expiresInDays: 14 }, NOW);
  return { store, out, host: `${out.slug}.piklo.test` };
}

describe('lien à copier', () => {
  const origin = 'https://sites.exemple.test';
  it("jamais une adresse localhost : /s/<slug> tant qu'aucun domaine n'est branché", () => {
    expect(isLocalUrl('http://salon.localhost:3000')).toBe(true);
    expect(isLocalUrl('http://localhost:3000/s/salon')).toBe(true);
    expect(isLocalUrl('https://localhost-coiffure.fr')).toBe(false);
    expect(shareUrl({ url: 'http://salon.localhost:3000', slug: 'salon' }, origin)).toBe(`${origin}/s/salon`);
    expect(shareUrl({ url: null, slug: 'salon' }, origin)).toBe(`${origin}/s/salon`);
  });
  it('domaine du client une fois actif ; code inclus pour une démo', () => {
    expect(shareUrl({ url: 'https://salon.fr', slug: 'salon' }, origin)).toBe('https://salon.fr');
    expect(shareUrl({ url: 'http://salon.localhost:3000', slug: 'salon', demo: { code: 'Rose-26' } }, origin)).toBe(`${origin}/s/salon?code=Rose-26`);
  });
});

describe('lien de démo', () => {
  it("l'agence relit le code ; le public ne l'a jamais", async () => {
    const { store, out, host } = await demo();
    const detail = await getSiteDetail(store, 'ws_ugm', out.siteId, NOW);
    expect(detail.demo).toMatchObject({ accessCode: true, code: 'Plombier26' });
    expect((await listSites(store, 'ws_ugm', NOW))[0].demo?.code).toBe('Plombier26');
    const locked = await resolveHost(store, host, { now: NOW });
    expect(locked).toMatchObject({ kind: 'locked', wrongCode: false });
    expect(JSON.stringify(locked)).not.toContain('Plombier26');
    expect(await resolveHost(store, host, { now: NOW, accessCode: 'faux' })).toMatchObject({ kind: 'locked', wrongCode: true });
    expect((await resolveHost(store, host, { now: NOW, accessCode: ' Plombier26 ' })).kind).toBe('site');
  });

  it('changer, retirer le code et prolonger', async () => {
    const { store, out, host } = await demo();
    await updateDemoLink(store, 'ws_ugm', out.siteId, { code: 'Nouveau-1' }, NOW);
    expect((await resolveHost(store, host, { now: NOW, accessCode: 'Plombier26' })).kind).toBe('locked');
    expect((await resolveHost(store, host, { now: NOW, accessCode: 'Nouveau-1' })).kind).toBe('site');
    const open = await updateDemoLink(store, 'ws_ugm', out.siteId, { code: null }, NOW);
    expect(open).toMatchObject({ accessCode: false, code: null });
    expect((await resolveHost(store, host, { now: NOW })).kind).toBe('site');
    // Expirée au jour 15, prolongée de 14 jours depuis maintenant : de nouveau visible
    expect((await resolveHost(store, host, { now: later(15) })).kind).toBe('expired');
    const ext = await updateDemoLink(store, 'ws_ugm', out.siteId, { extendDays: 14 }, later(15));
    expect(Date.parse(ext.expiresAt)).toBe(later(29).getTime());
    expect((await resolveHost(store, host, { now: later(20) })).kind).toBe('site');
    // Jamais plus de 90 jours devant soi
    const max = await updateDemoLink(store, 'ws_ugm', out.siteId, { extendDays: 90 }, later(15));
    expect(Date.parse(max.expiresAt)).toBe(later(105).getTime());
  });

  it('refuse un autre workspace, un code trop court et un site qui n\'est pas une démo', async () => {
    const { store, out } = await demo();
    await expect(updateDemoLink(store, 'ws_autre', out.siteId, { code: 'abcd' }, NOW)).rejects.toThrow();
    await expect(updateDemoLink(store, 'ws_ugm', out.siteId, { code: 'ab' }, NOW)).rejects.toThrow(/3 à 64/);
    const site = await createSite(store, { workspaceId: 'ws_ugm', createdBy: 'u1', preset: PRESETS.immobilier, name: 'Vrai site', kind: 'site', baseHost: 'piklo.test' }, NOW);
    await expect(updateDemoLink(store, 'ws_ugm', site.siteId, { extendDays: 14 }, NOW)).rejects.toThrow(/démo/);
  });

  it('lien direct et message prêt à envoyer', () => {
    expect(demoShareUrl('https://piklo-nexus.vercel.app/s/agence-durand', 'A b&c')).toBe('https://piklo-nexus.vercel.app/s/agence-durand?code=A+b%26c');
    expect(demoShareUrl('https://piklo-nexus.vercel.app/s/agence-durand', null)).toBe('https://piklo-nexus.vercel.app/s/agence-durand');
    const msg = demoShareMessage({ name: 'Agence Durand', url: 'https://x.test/s/a', code: 'K9', expiresAt: '2026-12-31T10:00:00Z' });
    expect(msg).toContain('https://x.test/s/a?code=K9');
    expect(msg).toContain("code d'accès : K9");
    expect(msg).toContain('31/12/2026');
  });
});

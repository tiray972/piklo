import { describe, expect, it } from 'vitest';
import { billingCall } from './subscription';

describe('relais « Abonnement et modules »', () => {
  it('impose l\'espace de la session, dans l\'adresse comme dans le contenu', () => {
    expect(billingCall('ws_moi', 'POST', '/api/billing/quotes?workspaceId=ws_autre', { workspaceId: 'ws_autre', modules: ['booking'] }))
      .toEqual({ path: '/api/billing/quotes?workspaceId=ws_moi', method: 'POST', body: { workspaceId: 'ws_moi', modules: ['booking'] } });
    expect(billingCall('ws_moi', 'GET', '/api/billing/quotes?id=abc', undefined)).toEqual({ path: '/api/billing/quotes?workspaceId=ws_moi&id=abc', method: 'GET' });
  });
  it('refuse toute autre route, méthode ou adresse', () => {
    for (const [m, p] of [['GET', '/api/admin/billing'], ['POST', '/api/billing/rights'], ['GET', '//evil.example/api/billing/rights'], ['GET', 'https://evil.example/api/billing/rights'], ['GET', '/api/billing/../crm/contacts'], ['GET', '/constructor'], ['GET', null]] as const) {
      expect(() => billingCall('ws_moi', m, p, undefined)).toThrow('Demande invalide');
    }
  });
});

/**
 * Vente d'un site par une agence : formule que le client paiera et bouton de paiement de la démo. Réglé dès la création
 * (MCP, prospection en lot) pour qu'un client d'UGM ne tombe jamais sur la grille Piklo par oubli.
 */
import { PlatformError, type PlatformStore } from './store';
import { setSiteOffer, siteOf, updateDemoLink } from './sites';
import { siteAccess } from './access';
import { demoOffer, isUgm, offersOfAgency } from './partner';
import { isOffer, OFFERS, offerPrice, type Offer } from './offers';
import { enabled, live } from './studio';
import type { Operator } from '../auth/nexus';

export interface Sale { offer: Offer | null; label: string; price: string; onlinePayment: boolean; note?: string }
const describe = (offer: Offer | null) => ({ offer, label: offer ? OFFERS[offer].label : 'Au choix du client (formules Piklo)', price: offer ? offerPrice(offer) : '19, 39 ou 69 €/mois' });

function checkOffer(op: Pick<Operator, 'workspaceId' | 'tier'>, offer: unknown): Offer | null {
  if (op.tier !== 'agence') throw new PlatformError('FORBIDDEN', 'Formule du client : réservée aux agences.');
  if (offer === null) return null;
  if (!isOffer(offer) || !offersOfAgency(op.workspaceId).includes(offer)) throw new PlatformError('INVALID', 'Offre inconnue');
  return offer;
}

/**
 * Démo de l'agence. `offer` absent : l'offre UGM adaptée à la taille du site (UGM), sinon au choix du client.
 * `onlinePayment` absent : ouvert pour UGM dès que les vrais paiements sont branchés ; jamais un paiement de test montré
 * à un prospect sans demande explicite.
 */
export async function openSale(store: PlatformStore, op: Operator, siteId: string, input: { offer?: unknown; onlinePayment?: boolean; keepPayment?: boolean } = {}): Promise<Sale> {
  if (input.offer !== undefined) await setSiteOffer(store, op.workspaceId, siteId, checkOffer(op, input.offer));
  else if (op.tier !== 'agence') throw new PlatformError('FORBIDDEN', 'Formule du client : réservée aux agences.');
  const site = await siteOf(store, op.workspaceId, siteId);
  const ready = enabled() && live();
  const wanted = input.onlinePayment ?? (isUgm(op.workspaceId) && ready);
  let onlinePayment = false, note: string | undefined;
  if (site.status === 'demo' && !input.keepPayment && (wanted || input.onlinePayment === false)) {
    if (wanted && !enabled()) note = 'Paiement en ligne pas encore branché sur Piklo : le bouton « Mettre ce site en ligne » n\'est pas affiché.';
    else {
      const out = await updateDemoLink(store, op.workspaceId, siteId, { checkout: { enabled: wanted, by: op.userId, byName: op.workspaceName || op.name } });
      onlinePayment = out.checkout;
      if (wanted && !live()) note = 'Paiement en mode test : aucun vrai encaissement, ne pas envoyer ce lien à un client.';
    }
  }
  return { ...describe(demoOffer(site, op.workspaceId)), onlinePayment, ...(note ? { note } : {}) };
}

/** Formule d'une page déjà chez le client, tant qu'il n'a pas payé : il faut son accès « Modifier et publier ». */
export async function setClientOffer(store: PlatformStore, op: Operator, siteId: string, offer: unknown) {
  const chosen = checkOffer(op, offer);
  const access = await siteAccess(store, op, siteId, 'publish', 'offre');
  if (!access.ok) throw new PlatformError(access.status === 404 ? 'NOT_FOUND' : 'FORBIDDEN', access.error);
  if (!access.shared) throw new PlatformError('INVALID', 'Cette page n\'est pas chez un client.');
  await setSiteOffer(store, access.operator.workspaceId, siteId, chosen);
  return describe(chosen);
}

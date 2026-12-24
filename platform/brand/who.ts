// Quelle marque afficher dans le back-office ? UGM + Piklo pour l'équipe d'UGM et ses clients (venus par son lien ou sur
// son adresse) ; Piklo seul pour tous les autres, avec le nom de leur propre agence s'ils en ont une.
import { headers } from 'next/headers';
import { adminSession } from '../auth/session';
import { getStore } from '../server';
import { normalizeHost } from '../core/hosts';
import { agenciesOfClient } from '../core/spaces';
import { isUgm, isUgmHost } from '../core/partner';

export interface Brand { ugm: boolean; agencyName: string | null }

/** `agency` : agence du lien ouvert (invitation, « Payer et publier »), avant toute connexion. */
export async function brandOf(agency?: string | null): Promise<Brand> {
  const h = await headers();
  if (isUgm(agency) || isUgmHost(normalizeHost(h.get('x-forwarded-host') || h.get('host')))) return { ugm: true, agencyName: null };
  const op = (await adminSession()).operator;
  if (!op) return { ugm: false, agencyName: null };
  if (op.tier !== 'libre') return { ugm: isUgm(op.workspaceId), agencyName: null };
  const links = await agenciesOfClient(getStore(), op.workspaceId);
  return { ugm: links.some((l) => isUgm(l.agencyWorkspaceId)), agencyName: links[0]?.agencyName ?? null };
}

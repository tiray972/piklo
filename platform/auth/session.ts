// Session du back-office pour les composants serveur (cookies httpOnly posés par /api/platform/session).
import { cookies } from 'next/headers';
import { nexusConfigFromEnv, nexusOperator, nexusWorkspaces, type Operator } from './nexus';
import { SESSION_COOKIE, WORKSPACE_COOKIE } from './request';

export interface AdminSession {
  /** Connecté à Nexus (jeton présent). */
  token: string | null;
  /** Opérateur du workspace choisi, confirmé par Nexus ; null si aucun workspace valide n'est choisi. */
  operator: Operator | null;
  configured: boolean;
}

export async function adminSession(): Promise<AdminSession> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value || null;
  const workspaceId = jar.get(WORKSPACE_COOKIE)?.value || null;
  const nexus = nexusConfigFromEnv();
  if (!nexus) return { token: null, operator: null, configured: false };
  if (!token) return { token: null, operator: null, configured: true };
  const operator = workspaceId ? await nexusOperator(token, workspaceId, nexus) : null;
  return { token, operator, configured: true };
}

export async function workspacesOf(token: string) {
  const nexus = nexusConfigFromEnv();
  return nexus ? (await nexusWorkspaces(token, nexus)) ?? [] : [];
}

/** Adresse de retour après connexion : uniquement une page du back-office (pas de redirection ouverte). */
export const safeNext = (value: string | null | undefined) => (value && /^\/admin(\/|\?|$)/.test(value) && !value.startsWith('//') ? value : '/admin');

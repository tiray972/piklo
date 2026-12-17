// Lecture des demandes de création (API du back-office et MCP) : mêmes règles partout.
import { PRESETS } from './presets';
import { PlatformError } from './core/store';
import type { CreateSiteInput } from './core/sites';
import type { Operator } from './auth/nexus';

const COLOR = /^#[0-9a-fA-F]{6}$/;

export function createInputFrom(body: Record<string, unknown>, operator: Operator, baseHost: string): CreateSiteInput {
  const preset = PRESETS[String(body.preset || '')];
  if (!preset) throw new PlatformError('INVALID', `Preset inconnu (disponibles : ${Object.keys(PRESETS).join(', ')})`);
  const name = String(body.name || '').trim().slice(0, 80);
  if (!name) throw new PlatformError('INVALID', 'Nom obligatoire');
  // Client en libre-service : toujours une landing en brouillon privé, publiée après paiement (ni démo, ni site actif).
  const kind = operator.tier === 'libre' ? 'self' : body.kind === 'site' ? 'site' : body.kind === 'self' ? 'self' : 'demo';
  const theme: Record<string, string> = {};
  const colors = (body.colors && typeof body.colors === 'object' ? body.colors : body.theme && typeof body.theme === 'object' ? body.theme : {}) as Record<string, unknown>;
  for (const k of ['primary', 'accent', 'background', 'text']) {
    if (colors[k] === undefined || colors[k] === '') continue;
    if (!COLOR.test(String(colors[k]))) throw new PlatformError('INVALID', `Couleur ${k} au format #rrggbb`);
    theme[k] = String(colors[k]).toLowerCase();
  }
  return {
    workspaceId: operator.workspaceId, createdBy: operator.userId, shop:kind==="self" && body.shop===true, brief: String(body.brief||"").trim().slice(0,1200), preset, name, theme, kind, baseHost,
    prospectRef: kind === 'demo' && body.prospectRef ? String(body.prospectRef).slice(0, 120) : null,
    expiresInDays: Number(body.expiresInDays) || 14,
    accessCode: kind === 'demo' && body.accessCode ? String(body.accessCode).trim().slice(0, 64) || null : null,
  };
}

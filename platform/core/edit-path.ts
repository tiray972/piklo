/** Opérations pures de l'éditeur visuel (lot 9) : texte modifié dans le canevas, déplacement par glisser-déposer. */

/** Écrit une valeur à un chemin des réglages (`title`, `items.2.text`, `blocks.1.items.0.title`), sur une copie. */
export function setPath(settings: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> {
  const keys = path.split('.');
  if (keys.some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype')) return settings;
  const root = JSON.parse(JSON.stringify(settings)) as Record<string, unknown>;
  let cur: Record<string, unknown> | unknown[] = root;
  for (let i = 0; i < keys.length - 1; i++) {
    const next = (cur as Record<string, unknown>)[keys[i]];
    if (!next || typeof next !== 'object') return settings;
    cur = next as Record<string, unknown>;
  }
  const last = keys[keys.length - 1];
  if (Array.isArray(cur) ? !/^\d+$/.test(last) || Number(last) >= cur.length : false) return settings;
  (cur as Record<string, unknown>)[last] = value;
  return root;
}

/** Déplace un élément de `from` vers la position d'insertion `at` (indice AVANT retrait, comme le canevas le calcule). */
export function moveTo<T>(list: T[], from: number, at: number): T[] {
  if (from < 0 || from >= list.length) return list;
  const l = [...list];
  const [x] = l.splice(from, 1);
  l.splice(Math.max(0, Math.min(at > from ? at - 1 : at, l.length)), 0, x);
  return l;
}

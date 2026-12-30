// Lien d'une démo à envoyer au prospect : le code d'accès voyage dans l'adresse (?code=…). À la première visite, le
// middleware le garde dans un cookie propre à la démo : les pages suivantes s'ouvrent sans redemander le code.
export const DEMO_CODE_COOKIE = 'piklo_demo_code';
/** Nom du cookie : par démo sous l'adresse de l'application (/s/<slug>), unique sur l'hôte propre de la démo. */
export const demoCodeCookie = (slug?: string | null) => (slug ? `${DEMO_CODE_COOKIE}_${slug.replace(/[^a-z0-9-]/gi, '')}` : DEMO_CODE_COOKIE);
export const DEMO_CODE_MAX_AGE = 60 * 60 * 24 * 90; // 90 jours (durée maximale d'une démo)

export function demoShareUrl(publicUrl: string, code?: string | null): string {
  if (!code) return publicUrl;
  const url = new URL(publicUrl);
  url.searchParams.set('code', code);
  return url.toString();
}

/** Adresse enregistrée quand aucun domaine de sites n'est branché : elle ne s'ouvre que sur l'ordinateur qui développe Piklo. */
export const isLocalUrl = (url: string) => /^https?:\/\/(?:[^/]*\.)?localhost(?::\d+)?(?:\/|$)/i.test(url);

/** Lien d'un site à copier ou à ouvrir : son domaine s'il est joignable, sinon `/s/<slug>` ; code d'accès compris. */
export function shareUrl(site: { url: string | null; slug: string; demo?: { code?: string | null } | null }, origin: string): string {
  const base = site.url && !site.demo && !isLocalUrl(site.url) ? site.url : `${origin}/s/${site.slug}`;
  return demoShareUrl(base, site.demo?.code);
}

/** Message prêt à envoyer (e-mail, WhatsApp) : lien direct, code rappelé, échéance. */
export function demoShareMessage(input: { name: string; url: string; code?: string | null; expiresAt?: string | null }): string {
  const lines = [
    'Bonjour,',
    '',
    `J'ai préparé une maquette de site pour ${input.name} : ${demoShareUrl(input.url, input.code)}`,
  ];
  if (input.code) lines.push(`Si la page vous demande un code d'accès : ${input.code}`);
  if (input.expiresAt) lines.push(`La maquette reste visible jusqu'au ${new Date(input.expiresAt).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}.`);
  lines.push('', 'Bonne découverte !');
  return lines.join('\n');
}

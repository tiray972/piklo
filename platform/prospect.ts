/**
 * Landing pages de prospection : une démo personnalisée par prospect (nom, ville, accroche, services, coordonnées),
 * en ligne aussitôt sur /s/<slug>, prête à coller dans un e-mail. Utilisé par le MCP (create_prospect_landings) et
 * par le back-office (/admin/prospection). La fiche prospect (e-mail, référence CRM) reste côté serveur : jamais
 * affichée sur la page.
 */
import { demoShareUrl } from './core/demo-link';
import { can, type Operator } from './auth/nexus';
import { PlatformError, type PlatformStore } from './core/store';
import { createSite, editDraft, publish } from './core/sites';
import { addSection } from './core/editing';
import { setDemoProspect } from './core/tracking';
import type { SiteContent } from './core/types';
import { PRESETS } from './presets';
import { createInputFrom } from './input';

export interface ProspectInput {
  company: string;
  /** Preset (vitrine, salon…) ou métier en clair (« plombier », « coiffure »…). */
  preset?: string;
  city?: string;
  contactName?: string;
  email?: string;
  prospectRef?: string;
  headline?: string;
  subtitle?: string;
  services?: string[];
  phone?: string;
  address?: string;
  colors?: { primary?: string; accent?: string; background?: string; text?: string };
  /** Visuel d'accueil (https) : photo de l'agence, de la vitrine, d'un bien… fournie ou trouvée pour le prospect. */
  heroImage?: string;
  /** Présentation courte du prospect (page « L'agence » / « Notre histoire ») : faits connus, jamais inventés. */
  about?: string;
  accessCode?: string;
  expiresInDays?: number;
}

export interface ProspectResult {
  company: string;
  ok: boolean;
  error?: string;
  siteId?: string;
  slug?: string;
  preset?: string;
  /** Adresse à envoyer : /s/<slug> de l'application (fonctionne sans domaine des sites). */
  liveUrl?: string;
  /** Sous-domaine du site (actif quand le domaine des sites est branché). */
  url?: string;
  expiresAt?: string | null;
  published?: boolean;
  /** Phrase prête à coller dans l'e-mail. */
  emailLine?: string;
}

const KEYWORDS: Array<[string, RegExp]> = [
  ['immobilier', /immo|agence immobili|transaction|gestion locative/],
  ['salon', /coiff|esth[eé]ti|beaut|barb|ongl|onglerie|spa|institut|massage|maquill/],
  ['restaurant', /resto|restau|caf[eé]|bar\b|traiteur|boulang|p[aâ]tiss|pizz|brasserie|food|cuisine/],
  ['artisan', /plomb|[eé]lectric|btp|b[aâ]ti|r[eé]nov|menuis|peint|chauff|ma[cç]on|couvr|serrur|artisan|d[eé]pann|carrel|paysag|clim/],
  ['sante', /sant[eé]|m[eé]dec|kin[eé]|dent|ost[eé]o|infirm|psy|cabinet|v[eé]t[eé]rin|di[eé]t|sage-femme|orthophon|podo/],
  ['coach', /coach|consult|format|th[eé]rapeut|sophro|yoga|sport/],
  ['agence', /agence|studio|freelance|design|market|communication|photograph|vid[eé]o/],
];

/** Preset d'après un identifiant exact ou un métier écrit en clair ; « vitrine » par défaut. */
export function resolvePreset(raw?: string): string {
  const v = String(raw || '').trim().toLowerCase();
  if (PRESETS[v]) return v;
  const plain = v.normalize('NFD').replace(/[̀-ͯ]/g, '');
  for (const [id, re] of KEYWORDS) if (re.test(v) || re.test(plain)) return id;
  return 'vitrine';
}

const cut = (v: string | undefined, n: number) => (v ? String(v).trim().slice(0, n) : '');

/** Personnalise le contenu d'une démo pour un prospect (fonction pure : le résultat est validé à l'écriture). */
export function personalize(content: SiteContent, p: ProspectInput): SiteContent {
  const company = cut(p.company, 80);
  const city = cut(p.city, 60);
  const all = content.pages.flatMap((page) => page.sections);
  const home = content.pages.find((page) => page.path === '');

  const hero = home?.sections.find((s) => s.type === 'hero');
  const heroImage = cut(p.heroImage, 500);
  if (hero && heroImage && /^https:\/\/[^\s]+$/.test(heroImage)) {
    hero.settings.image = heroImage;
    if (hero.settings.variant !== 'image' && hero.settings.variant !== 'split') hero.settings.variant = 'image';
  }
  const about = cut(p.about, 600);
  if (about) {
    const story = all.find((s) => s.type === 'text-image' && /histoire|agence|propos/i.test(String(s.settings.title || '')))
      ?? all.find((s) => s.type === 'text-image');
    if (story) story.settings.text = about;
  }
  if (hero) {
    if (p.headline) hero.settings.title = cut(p.headline, 120);
    if (p.subtitle) hero.settings.subtitle = cut(p.subtitle, 300);
    if (city) hero.settings.eyebrow = cut(hero.settings.eyebrow ? `${hero.settings.eyebrow} · ${city}` : city, 60);
  }

  const services = (p.services || []).map((s) => cut(s, 80)).filter(Boolean).slice(0, 12);
  if (services.length) {
    const target = all.find((s) => s.type === 'services');
    if (target) {
      const old = (target.settings.items as Array<Record<string, unknown>>) || [];
      target.settings.items = services.map((title, i) => ({ ...(old[i % Math.max(1, old.length)]?.icon ? { icon: old[i % old.length].icon } : {}), title }));
    } else if (home) {
      const at = home.sections.findIndex((s) => s.type === 'hero') + 1;
      content = addSection(content, '', 'services', { title: 'Nos services', items: services.map((title) => ({ title })) }, at).content;
    }
  }

  const address = cut(p.address, 200) || city;
  const phone = cut(p.phone, 40);
  for (const s of content.pages.flatMap((page) => page.sections)) {
    if (s.type === 'location') { if (address) s.settings.address = address; if (phone) s.settings.phone = phone; }
    if (s.type === 'contact-cards' && phone) s.settings.phone = phone;
    if (s.type === 'whatsapp' && phone && /^\+?[\d\s.-]{6,}$/.test(phone)) s.settings.phone = phone;
  }
  content.footer = { ...content.footer, text: cut(city ? `${company} — ${city}` : content.footer?.text || company, 300), ...(phone ? { phone } : {}) };

  // Bandeau personnel en tête d'accueil (remplace le bandeau d'annonce du modèle s'il y en a un).
  const hello = cut(`Maquette préparée pour ${p.contactName ? `${cut(p.contactName, 60)}, ` : ''}${company}${city ? ` (${city})` : ''}`, 160);
  const homeNow = content.pages.find((page) => page.path === '');
  const first = homeNow?.sections[0];
  if (first?.type === 'banner') first.settings = { text: hello };
  else if (homeNow) content = addSection(content, '', 'banner', { text: hello, linkLabel: '', href: '' }, 0).content;
  return content;
}

export interface ProspectDeps { store: PlatformStore; operator: Operator; baseHost: string; appOrigin: string }

/** Crée, personnalise et (si l'opérateur peut publier) met en ligne une démo par prospect. Max 20 par appel. */
export async function createProspectLandings(deps: ProspectDeps, prospects: ProspectInput[], opts: { publish?: boolean } = {}): Promise<{ results: ProspectResult[]; note?: string }> {
  if (!Array.isArray(prospects) || prospects.length === 0) throw new PlatformError('INVALID', 'Aucun prospect');
  if (prospects.length > 20) throw new PlatformError('INVALID', '20 prospects au maximum par envoi');
  const wantPublish = opts.publish !== false;
  const canPublish = can(deps.operator, 'publish');
  const results: ProspectResult[] = [];
  for (const p of prospects) {
    const company = cut(p?.company, 80);
    if (!company) { results.push({ company: '', ok: false, error: 'Nom de l\'entreprise manquant' }); continue; }
    try {
      const preset = resolvePreset(p.preset);
      const input = createInputFrom({
        preset, name: company, kind: 'demo', colors: p.colors, expiresInDays: p.expiresInDays || 30,
        accessCode: p.accessCode, prospectRef: p.prospectRef || p.email,
      }, deps.operator, deps.baseHost);
      const created = await createSite(deps.store, input);
      await editDraft(deps.store, deps.operator.workspaceId, created.siteId, (d) => personalize(d, p));
      await setDemoProspect(deps.store, created.siteId, { company, contactName: cut(p.contactName, 80) || undefined, email: cut(p.email, 200) || undefined, phone: cut(p.phone, 40) || undefined, city: cut(p.city, 80) || undefined });
      const published = wantPublish && canPublish;
      if (published) await publish(deps.store, deps.operator.workspaceId, created.siteId);
      const liveUrl = `${deps.appOrigin.replace(/\/$/, '')}/s/${created.slug}`;
      results.push({
        company, ok: true, siteId: created.siteId, slug: created.slug, preset, liveUrl, url: created.url, expiresAt: created.expiresAt, published,
        // Lien direct : le code voyage dans l'adresse (?code=), le prospect n'a rien à saisir ; il reste rappelé au cas où.
        emailLine: `J'ai préparé une maquette de site pour ${company} : ${p.accessCode ? demoShareUrl(liveUrl, p.accessCode) : liveUrl}${p.accessCode ? ` (code d'accès si demandé : ${p.accessCode})` : ''}`,
      });
    } catch (error) {
      results.push({ company, ok: false, error: error instanceof PlatformError ? error.message : 'Erreur interne' });
      if (!(error instanceof PlatformError)) console.error('[piklo:prospects]', error);
    }
  }
  const note = wantPublish && !canPublish ? 'Personnalisation enregistrée en brouillon : votre rôle ne permet pas de publier (la page en ligne montre le modèle sans personnalisation).' : undefined;
  return { results, ...(note ? { note } : {}) };
}

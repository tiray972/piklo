/**
 * Landing pages de prospection : une démo personnalisée par prospect (nom, ville, accroche, services, coordonnées),
 * en ligne aussitôt sur /s/<slug>, prête à coller dans un e-mail. Utilisé par le MCP (create_prospect_landings) et
 * par le back-office (/admin/prospection). La fiche prospect (e-mail, référence CRM) reste côté serveur : jamais
 * affichée sur la page.
 */
import { demoShareUrl } from './core/demo-link';
import { can, type Operator } from './auth/nexus';
import { PlatformError, type PlatformStore } from './core/store';
import { createSite, editDraft, publish, validateContent } from './core/sites';
import { addSection } from './core/editing';
import { setDemoProspect } from './core/tracking';
import { DAYS, dayText, parseDay, type Day } from './core/hours';
import { validateSection } from './core/registry';
import type { SiteContent } from './core/types';
import { PRESETS } from './presets';
import { createInputFrom } from './input';
import { openSale, type Sale } from './core/sale';
import { linkOrigin } from './core/partner';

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
  /** Carte réelle du prospect : remplace les prestations d'exemple (catégories, durées, prix). */
  menu?: { category?: string; title: string; text?: string; duration?: string; price?: string }[];
  /** Horaires réels par jour : « 9:00-12:00, 14:00-19:00 » ou « fermé ». */
  hours?: Partial<Record<Day, string>>;
  whatsapp?: string;
  instagram?: string;
  /** Note publique réelle et lien vers la fiche : jamais inventés. */
  reviews?: { source?: string; rating?: number; count?: number; url: string };
  /** Photos du prospect (https), fournies ou autorisées par lui. */
  photos?: string[];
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
  /** Formule que le client paiera et bouton de paiement de la démo. */
  sale?: Sale;
  /** Phrase prête à coller dans l'e-mail. */
  emailLine?: string;
}

const KEYWORDS: Array<[string, RegExp]> = [
  ['immobilier', /immo|agence immobili|transaction|gestion locative/],
  ['barbier', /\bbarb(ier|er)/],
  ['salon', /coiff|\bhair|coloriste|tress(e|age)/],
  ['institut', /institut|esth[eé]ti|\bspa\b|massage|[eé]pil/],
  ['ongles', /ong(l|ul)|\bnails?\b|manucur|semi.?permanent/],
  ['institut', /beaut|maquill|\bcils?\b/],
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

const HTTPS = /^https:\/\/[^\s]+$/;
/** Un numéro fixe français ne reçoit pas de message WhatsApp : seul un mobile (ou un numéro étranger) sert de repli. */
const mobileOnly = (v: string) => (/^(\+33|0033|0)\s*[1-589]/.test(v.replace(/[.\s()-]/g, '')) ? '' : v);
/** Sections qui ne contiennent que des affirmations sur l'entreprise (avis, chiffres) : jamais d'exemple sous un vrai nom. */
const INVENTED = new Set(['testimonials', 'stats']);

/** Personnalise le contenu d'une démo pour un prospect (fonction pure : le résultat est validé à l'écriture). */
export function personalize(content: SiteContent, p: ProspectInput): SiteContent {
  const company = cut(p.company, 80);
  const city = cut(p.city, 60);
  const address = cut(p.address, 200) || city;
  const phone = cut(p.phone, 30);
  const whatsapp = cut(p.whatsapp, 30) || mobileOnly(phone);
  const photos = (Array.isArray(p.photos) ? p.photos : []).map((u) => cut(u, 500)).filter((u) => HTTPS.test(u)).slice(0, 40);
  const hours = p.hours && Object.keys(p.hours).length ? p.hours : null;

  // Le nom d'une vraie entreprise ne porte ni avis, ni chiffre, ni numéro, ni horaire d'exemple.
  const reviews = p.reviews && HTTPS.test(cut(p.reviews.url, 300)) ? { title: 'Ce que disent les clients', text: '', source: cut(p.reviews.source, 20).toLowerCase() || 'google', url: cut(p.reviews.url, 300),
    ...(p.reviews.rating ? { rating: p.reviews.rating } : {}), ...(p.reviews.count ? { count: p.reviews.count } : {}) } : null;
  let placed = false;
  for (const page of content.pages) {
    page.sections = page.sections.flatMap((s) => {
      if (reviews && !placed && !page.path && s.type === 'testimonials') { placed = true; return [{ ...s, type: 'reviews', settings: reviews }]; }
      if (INVENTED.has(s.type) || (s.type === 'whatsapp' && !whatsapp) || (s.type === 'opening-hours' && !hours) || (s.type === 'location' && !address)) return [];
      return [s];
    });
  }

  const home = content.pages.find((page) => page.path === '');
  const all = content.pages.flatMap((page) => page.sections);
  if (reviews && !placed && home) {
    const at = home.sections.findIndex((s) => ['service-menu', 'services', 'property-list'].includes(s.type));
    content = addSection(content, '', 'reviews', reviews, at < 0 ? home.sections.length : at + 1).content;
  }

  const hero = home?.sections.find((s) => ['hero', 'hero-booking', 'hero-video'].includes(s.type));
  const heroImage = cut(p.heroImage, 500) || photos[0] || '';
  if (hero && HTTPS.test(heroImage)) {
    hero.settings.image = heroImage;
    if (hero.type === 'hero' && hero.settings.variant !== 'image' && hero.settings.variant !== 'split') hero.settings.variant = 'image';
  }
  const about = cut(p.about, 600);
  if (about) {
    const story = all.find((s) => s.type === 'text-image' && /histoire|agence|propos/i.test(String(s.settings.title || '')))
      ?? all.find((s) => s.type === 'text-image');
    if (story) story.settings.text = about;
    else if (home) content = addSection(content, '', 'rich-text', { title: 'À propos', text: about }, home.sections.findIndex((s) => s === hero) + 2).content;
  }
  if (hero) {
    if (p.headline) hero.settings.title = cut(p.headline, 120);
    if (p.subtitle) hero.settings.subtitle = cut(p.subtitle, 300);
    if (city) hero.settings.eyebrow = cut(hero.settings.eyebrow ? `${hero.settings.eyebrow} · ${city}` : city, 60);
  }

  const menu = (Array.isArray(p.menu) ? p.menu : []).filter((m) => cut(m?.title, 80)).slice(0, 60).map((m) => ({
    title: cut(m.title, 80), ...(cut(m.category, 40) ? { category: cut(m.category, 40) } : {}), ...(cut(m.text, 240) ? { text: cut(m.text, 240) } : {}),
    ...(cut(m.duration, 30) ? { duration: cut(m.duration, 30) } : {}), ...(cut(m.price, 30) ? { price: cut(m.price, 30) } : {}),
  }));
  const services = (p.services || []).map((s) => cut(s, 80)).filter(Boolean).slice(0, 12);
  const card = all.find((s) => s.type === 'service-menu');
  if (menu.length || (card && services.length)) {
    const items = menu.length ? menu : services.map((title) => ({ title }));
    if (card) card.settings = { ...card.settings, subtitle: '', items };
    else if (home) {
      const old = home.sections.findIndex((s) => s.type === 'services');
      const at = old >= 0 ? old : home.sections.findIndex((s) => s === hero) + 1;
      if (old >= 0) home.sections.splice(old, 1);
      content = addSection(content, '', 'service-menu', { title: 'Prestations et tarifs', subtitle: '', layout: 'onglets', bookLabel: 'Réserver', href: content.pages.some((x) => x.path === 'contact') ? '/contact' : '', items }, at).content;
    }
  } else if (services.length) {
    const target = all.find((s) => s.type === 'services');
    if (target) {
      const old = (target.settings.items as Array<Record<string, unknown>>) || [];
      target.settings.items = services.map((title, i) => ({ ...(old[i % Math.max(1, old.length)]?.icon ? { icon: old[i % old.length].icon } : {}), title }));
    } else if (home) {
      const at = home.sections.findIndex((s) => s === hero) + 1;
      content = addSection(content, '', 'services', { title: 'Nos services', items: services.map((title) => ({ title })) }, at).content;
    }
  }
  const motifs = [...new Set(menu.length ? menu.map((m) => m.title) : services)].slice(0, 7);

  if (photos.length >= 2) {
    const album = all.find((s) => s.type === 'lookbook') ?? all.find((s) => s.type === 'gallery');
    const items = photos.slice(0, album?.type === 'gallery' ? 12 : 40).map((image) => ({ image }));
    if (album) album.settings.items = items;
    else if (home) content = addSection(content, '', 'lookbook', { title: 'En images', subtitle: '', items }, home.sections.length).content;
  }

  const week = hours ? DAYS.map((d) => `${d.slice(0, 3).replace(/^./, (c) => c.toUpperCase())} : ${dayText(parseDay(hours[d]) || [])}`).join('\n') : '';
  if (hours && home && !all.some((s) => s.type === 'opening-hours')) {
    const at = home.sections.findIndex((s) => ['location', 'cta', 'contact', 'whatsapp'].includes(s.type));
    content = addSection(content, '', 'opening-hours', { title: 'Horaires', ...hours, ctaLabel: '', ctaHref: '' }, at < 0 ? home.sections.length : at).content;
  }
  const instagram = cut(p.instagram, 300);
  for (const s of content.pages.flatMap((page) => page.sections)) {
    const st = s.settings;
    if (s.type === 'opening-hours' && hours) { for (const d of DAYS) st[d] = cut(hours[d], 80) || 'fermé'; if (phone) st.phone = phone; }
    if (s.type === 'location') { st.address = address; st.hours = week; if (phone) st.phone = phone; }
    if (s.type === 'contact-cards') { st.hours = week; if (phone) st.phone = phone; }
    if (s.type === 'whatsapp') st.phone = whatsapp;
    if (s.type === 'action-bar') { st.phone = phone; st.whatsapp = whatsapp; st.address = cut(p.address, 200); }
    if ((s.type === 'booking' || s.type === 'hero-booking') && motifs.length) st.motifs = [...motifs, 'Autre'];
    if (s.type === 'social' && HTTPS.test(instagram)) st.items = [{ network: 'instagram', url: instagram }];
  }
  if (HTTPS.test(instagram) && !content.pages.some((page) => page.sections.some((s) => s.type === 'social'))) {
    const now = content.pages.find((page) => page.path === '');
    if (now) content = addSection(content, '', 'social', { title: 'Suivez-nous sur Instagram', items: [{ network: 'instagram', url: instagram }] }, now.sections.length).content;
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

/** Erreur lisible si une donnée du prospect est refusée, AVANT de créer la démo (pas de site à moitié personnalisé). */
function checkProspect(preset: string, p: ProspectInput) {
  for (const [day, v] of Object.entries(p.hours || {})) {
    if (!(DAYS as readonly string[]).includes(day) || parseDay(v) === null) throw new PlatformError('INVALID', `Horaires illisibles (${day} : « ${cut(String(v), 40)} »). Écrire « 9:00-12:00, 14:00-19:00 » ou « fermé »`);
  }
  if (p.reviews?.url) {
    const r = validateSection('reviews', { source: 'google', ...p.reviews });
    if (!r.ok) throw new PlatformError('INVALID', `Avis : ${'error' in r ? r.error : 'données refusées'}`);
  }
  validateContent(personalize(PRESETS[preset].build(cut(p.company, 80)), p));
}

export interface ProspectDeps { store: PlatformStore; operator: Operator; baseHost: string; appOrigin: string }

/** Crée, personnalise et (si l'opérateur peut publier) met en ligne une démo par prospect. Max 20 par appel. */
export async function createProspectLandings(deps: ProspectDeps, prospects: ProspectInput[], opts: { publish?: boolean; offer?: unknown; onlinePayment?: boolean } = {}): Promise<{ results: ProspectResult[]; note?: string }> {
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
      checkProspect(preset, p);
      const input = createInputFrom({
        preset, name: company, kind: 'demo', colors: p.colors, expiresInDays: p.expiresInDays || 30,
        accessCode: p.accessCode, prospectRef: p.prospectRef || p.email,
      }, deps.operator, deps.baseHost);
      const created = await createSite(deps.store, input);
      await editDraft(deps.store, deps.operator.workspaceId, created.siteId, (d) => personalize(d, p));
      await setDemoProspect(deps.store, created.siteId, { company, contactName: cut(p.contactName, 80) || undefined, email: cut(p.email, 200) || undefined, phone: cut(p.phone, 40) || undefined, city: cut(p.city, 80) || undefined });
      const published = wantPublish && canPublish;
      if (published) await publish(deps.store, deps.operator.workspaceId, created.siteId);
      // Sans droit de publier, la formule reste celle par défaut (offre UGM pour UGM) et le paiement reste fermé.
      const sale = canPublish && deps.operator.tier === 'agence' ? await openSale(deps.store, deps.operator, created.siteId, { offer: opts.offer, onlinePayment: opts.onlinePayment }) : undefined;
      const liveUrl = `${linkOrigin(deps.operator.workspaceId, deps.appOrigin)}/s/${created.slug}`;
      results.push({
        company, ok: true, siteId: created.siteId, slug: created.slug, preset, liveUrl, url: created.url, expiresAt: created.expiresAt, published, ...(sale ? { sale } : {}),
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

/**
 * Réglages de présentation d'une section (style), communs à toutes les sections : une seule définition pour l'éditeur,
 * le rendu public et le MCP. Valeurs fermées (S/M/L, carré/arrondi…) : aucun CSS libre n'est accepté.
 *
 * Résolution : thème du site (theme.style) → variante de la section (VARIANT_STYLE) → réglages de l'instance.
 * Un champ absent à un niveau reprend la valeur du niveau précédent ; absent partout = rendu historique de la section.
 */
import { z } from 'zod';

const size3 = z.enum(['S', 'M', 'L']);

const mobileSchema = z.object({
  columns: z.union([z.literal(1), z.literal(2)]).optional(),
  align: z.enum(['gauche', 'centre']).optional(),
  spacing: z.enum(['aucun', 'S', 'M', 'L']).optional(),
}).strict();

export const STYLE_SCHEMA = z.object({
  // ─ Réglages rapides
  width: z.enum(['etroite', 'normale', 'large', 'pleine']).optional(),
  align: z.enum(['gauche', 'centre']).optional(),
  spacing: z.enum(['aucun', 'S', 'M', 'L']).optional(),
  palette: z.enum(['clair', 'doux', 'primaire', 'accent', 'sombre']).optional(),
  // ─ Réglages avancés
  columns: z.number().int().min(1).max(4).optional(),
  cardSize: size3.optional(),
  cardRatio: z.enum(['auto', 'carre', 'paysage', 'portrait']).optional(),
  corners: z.enum(['carre', 'leger', 'arrondi', 'pilule']).optional(),
  border: z.enum(['aucune', 'fine', 'marquee']).optional(),
  shadow: z.enum(['aucune', 'douce', 'marquee']).optional(),
  padding: size3.optional(),
  imageRatio: z.enum(['auto', 'carre', '4:3', '16:9', 'portrait']).optional(),
  button: z.enum(['plein', 'contour', 'lien']).optional(),
  /** Seulement ce qui change vraiment sur mobile ; le reste s'adapte seul. */
  mobile: mobileSchema.optional(),
}).strict();

export type SectionStyle = z.infer<typeof STYLE_SCHEMA>;
export type StyleKey = Exclude<keyof SectionStyle, 'mobile'>;

export const QUICK_KEYS: StyleKey[] = ['width', 'align', 'spacing', 'palette'];
export const ADVANCED_KEYS: StyleKey[] = ['columns', 'cardSize', 'cardRatio', 'corners', 'border', 'shadow', 'padding', 'imageRatio', 'button'];

/** Libellés et valeurs autorisées (éditeur et MCP). */
export const STYLE_DOCS: Record<StyleKey | 'mobile', { label: string; values: Record<string, string> }> = {
  width: { label: 'Largeur du contenu', values: { etroite: 'Étroite', normale: 'Normale', large: 'Large', pleine: 'Pleine largeur' } },
  align: { label: 'Alignement', values: { gauche: 'À gauche', centre: 'Centré' } },
  spacing: { label: 'Espacement vertical', values: { aucun: 'Aucun', S: 'S', M: 'M', L: 'L' } },
  palette: { label: 'Palette', values: { clair: 'Fond du site', doux: 'Teinte douce', primaire: 'Couleur principale', accent: 'Couleur d\'accent', sombre: 'Sombre' } },
  columns: { label: 'Colonnes (ordinateur)', values: { 1: '1', 2: '2', 3: '3', 4: '4' } },
  cardSize: { label: 'Taille des cartes', values: { S: 'S', M: 'M', L: 'L' } },
  cardRatio: { label: 'Format des cartes', values: { auto: 'Selon le contenu', carre: 'Carré', paysage: 'Paysage', portrait: 'Portrait' } },
  corners: { label: 'Coins', values: { carre: 'Carrés', leger: 'Légèrement arrondis', arrondi: 'Arrondis', pilule: 'Très arrondis' } },
  border: { label: 'Bordure', values: { aucune: 'Aucune', fine: 'Fine', marquee: 'Marquée' } },
  shadow: { label: 'Ombre', values: { aucune: 'Aucune', douce: 'Douce', marquee: 'Marquée' } },
  padding: { label: 'Marge intérieure des cartes', values: { S: 'S', M: 'M', L: 'L' } },
  imageRatio: { label: 'Format des images', values: { auto: 'Selon la section', carre: 'Carré', '4:3': '4:3', '16:9': '16:9', portrait: 'Portrait' } },
  button: { label: 'Style des boutons', values: { plein: 'Plein', contour: 'Contour', lien: 'Lien' } },
  mobile: { label: 'Sur mobile (facultatif)', values: { 'columns 1|2': 'Colonnes', 'align gauche|centre': 'Alignement', 'spacing aucun|S|M|L': 'Espacement' } },
};

/**
 * Variantes : le champ de réglage qui choisit la variante et le style qu'elle apporte (niveau intermédiaire).
 * Ex. cartes « vitrine » = images carrées, ombre douce, sans bordure.
 */
export const VARIANT_STYLE: Record<string, { field: string; values: Record<string, SectionStyle> }> = {
  cards: {
    field: 'layout',
    values: {
      grille: {},
      compacte: { cardSize: 'S', padding: 'S', shadow: 'aucune' },
      vitrine: { imageRatio: 'carre', shadow: 'douce', border: 'aucune', corners: 'arrondi' },
      liste: { columns: 1, width: 'etroite' },
    },
  },
};

/** Style effectif d'une instance (thème → variante → instance). Les sous-objets `mobile` sont fusionnés. */
export function resolveStyle(themeStyle: SectionStyle | undefined, type: string, settings: Record<string, unknown>, own: SectionStyle | undefined): SectionStyle {
  const v = VARIANT_STYLE[type];
  const variant = v ? v.values[String(settings[v.field] ?? '')] : undefined;
  const layers = [themeStyle, variant, own].filter(Boolean) as SectionStyle[];
  const out: SectionStyle = {};
  for (const l of layers) {
    const { mobile, ...rest } = l;
    Object.assign(out, rest);
    if (mobile) out.mobile = { ...out.mobile, ...mobile };
  }
  return out;
}

/** Valide un style (null/'' = retour au défaut : la clé est retirée). */
export function validateStyle(raw: unknown): { ok: true; style: SectionStyle | undefined } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, style: undefined };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'style : objet attendu' };
  const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== null && x !== '' && x !== undefined));
  const base = clean(raw as Record<string, unknown>);
  if (base.mobile && typeof base.mobile === 'object') {
    const m = clean(base.mobile as Record<string, unknown>);
    if (Object.keys(m).length) base.mobile = m; else delete base.mobile;
  }
  if (typeof base.columns === 'string') base.columns = Number(base.columns);
  if (base.mobile && typeof (base.mobile as Record<string, unknown>).columns === 'string') (base.mobile as Record<string, unknown>).columns = Number((base.mobile as Record<string, unknown>).columns);
  const parsed = STYLE_SCHEMA.safeParse(base);
  if (!parsed.success) return { ok: false, error: `style : ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join(' ; ')}` };
  return { ok: true, style: Object.keys(parsed.data).length ? parsed.data : undefined };
}

/**
 * Fusionne un correctif partiel dans un style (null = retour au défaut de cette clé) et liste ce qui a changé.
 * Les clés absentes du correctif ne bougent pas.
 */
export function patchStyle(current: SectionStyle | undefined, patch: Record<string, unknown>): { style: SectionStyle | undefined; changes: Array<{ key: string; before: unknown; after: unknown }> } {
  const next: Record<string, unknown> = { ...(current || {}) };
  const changes: Array<{ key: string; before: unknown; after: unknown }> = [];
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'mobile' && v && typeof v === 'object') {
      const m: Record<string, unknown> = { ...((current?.mobile as Record<string, unknown>) || {}) };
      for (const [mk, mv] of Object.entries(v as Record<string, unknown>)) {
        const before = m[mk];
        if (mv === null || mv === '') delete m[mk]; else m[mk] = mv;
        if (before !== m[mk]) changes.push({ key: `mobile.${mk}`, before: before ?? null, after: m[mk] ?? null });
      }
      if (Object.keys(m).length) next.mobile = m; else delete next.mobile;
      continue;
    }
    const before = next[k];
    if (v === null || v === '' || (k === 'mobile' && v === null)) delete next[k]; else next[k] = v;
    if (JSON.stringify(before) !== JSON.stringify(next[k])) changes.push({ key: k, before: before ?? null, after: next[k] ?? null });
  }
  const v = validateStyle(next);
  if (!v.ok) throw new Error(v.error);
  return { style: v.style, changes };
}

// ─── Rendu : classes et variables CSS (aucune valeur libre) ─────────────────

const WIDTH = { etroite: '780px', normale: '1120px', large: '1320px', pleine: '100%' };
const SPACING = { aucun: '0px', S: '44px', M: '84px', L: '128px' };
const SPACING_M = { aucun: '0px', S: '32px', M: '60px', L: '88px' };
const CARD_MIN = { S: '200px', M: '260px', L: '340px' };
const CARD_PAD = { S: '18px', M: '28px', L: '40px' };
const CORNERS = { carre: '0px', leger: 'calc(var(--radius) * .5)', arrondi: 'var(--radius)', pilule: 'calc(var(--radius) * 2 + 8px)' };
const BORDER = { aucune: '0 solid transparent', fine: '1px solid color-mix(in srgb,var(--c-text) 10%,transparent)', marquee: '2px solid color-mix(in srgb,var(--c-text) 28%,transparent)' };
const SHADOW = { aucune: 'none', douce: '0 10px 30px -18px rgba(0,0,0,.35)', marquee: '0 24px 48px -20px rgba(0,0,0,.45)' };
const RATIO = { carre: '1 / 1', '4:3': '4 / 3', '16:9': '16 / 9', portrait: '3 / 4' };
const CARD_RATIO = { carre: '1 / 1', paysage: '4 / 3', portrait: '3 / 4' };

/** Classes et variables CSS d'une section stylée ; {} si aucun réglage (rendu historique inchangé). */
export function styleAttributes(style: SectionStyle): { className: string; vars: Record<string, string> } {
  const vars: Record<string, string> = {};
  const cls: string[] = [];
  if (style.width) { vars['--wrap'] = WIDTH[style.width]; if (style.width === 'pleine') cls.push('pk-full'); }
  if (style.spacing) vars['--sp'] = SPACING[style.spacing];
  const spM = style.mobile?.spacing ?? style.spacing;
  if (spM) vars['--sp-m'] = SPACING_M[spM];
  if (style.align) cls.push(`pk-al-${style.align}`);
  if (style.mobile?.align) cls.push(`pk-alm-${style.mobile.align}`);
  if (style.palette) cls.push(`pk-pal-${style.palette}`);
  if (style.columns) {
    vars['--grid-cols'] = `repeat(${style.columns}, minmax(0, 1fr))`;
    vars['--grid-cols-t'] = `repeat(${Math.min(style.columns, 2)}, minmax(0, 1fr))`;
  }
  if (style.mobile?.columns) vars['--grid-cols-m'] = `repeat(${style.mobile.columns}, minmax(0, 1fr))`;
  if (style.cardSize) vars['--min'] = CARD_MIN[style.cardSize];
  if (style.cardRatio && style.cardRatio !== 'auto') vars['--card-ratio'] = CARD_RATIO[style.cardRatio];
  if (style.corners) vars['--card-r'] = CORNERS[style.corners];
  if (style.border) vars['--card-bd'] = BORDER[style.border];
  if (style.shadow) vars['--card-sh'] = SHADOW[style.shadow];
  if (style.padding) vars['--card-pad'] = CARD_PAD[style.padding];
  if (style.imageRatio && style.imageRatio !== 'auto') vars['--img-r'] = RATIO[style.imageRatio];
  if (style.button) cls.push(`pk-btn-${style.button}`);
  if (Object.keys(vars).length || cls.length) cls.unshift('pk-styled');
  return { className: cls.join(' '), vars };
}

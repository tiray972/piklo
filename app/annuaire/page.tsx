// Annuaire public des commerces : recherche par métier, ville ou prestation, puis réservation sur le site du commerce.
// Sites réels inscrits par leur propriétaire seulement (platform/core/directory.ts).
import type { Metadata } from 'next';
import { Fraunces } from 'next/font/google';
import { getStore, sitesBaseHost } from '@/platform/server';
import { cityKey, directoryCards, DIRECTORY_CATEGORIES, filterCards, type DirectoryCard } from '@/platform/core/directory';

const serif = Fraunces({ subsets: ['latin'], weight: ['600', '700'], display: 'swap' });
export const dynamic = 'force-dynamic';

type Query = { metier?: string; ville?: string; q?: string };
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Une lecture par minute et par processus au plus : la page est publique. */
let cache: { at: number; cards: Promise<DirectoryCard[]> } | null = null;
function cards() {
  if (!cache || Date.now() - cache.at > 60_000) {
    const next = { at: Date.now(), cards: directoryCards(getStore(), sitesBaseHost()) };
    next.cards.catch(() => { if (cache === next) cache = null; });
    cache = next;
  }
  return cache.cards;
}

const one = (v: string | string[] | undefined) => String((Array.isArray(v) ? v[0] : v) ?? '').slice(0, 60);
const read = async (props: Props): Promise<Query> => { const p = await props.searchParams; return { metier: one(p.metier), ville: one(p.ville), q: one(p.q) }; };
const jobOf = (m?: string) => (m && Object.hasOwn(DIRECTORY_CATEGORIES, m) ? DIRECTORY_CATEGORIES[m as keyof typeof DIRECTORY_CATEGORIES] : '');

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { metier, ville, q } = await read(props);
  const found = filterCards(await cards().catch(() => []), { category: metier, city: ville, text: q });
  const city = ville ? found[0]?.city ?? '' : '';
  return {
    title: `${jobOf(metier) || 'Commerces et professionnels'}${city ? ` à ${city}` : ''} : réservation en ligne | Piklo`,
    description: 'Trouvez un commerce ou un professionnel par métier et par ville, puis réservez directement sur son site.',
    // Une recherche libre ou une page vide n'a rien à faire dans Google.
    ...(q || found.length === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function Annuaire(props: Props) {
  const { metier, ville, q } = await read(props);
  const all = await cards();
  const list = filterCards(all, { category: metier, city: ville, text: q });
  const jobs = Object.entries(DIRECTORY_CATEGORIES).filter(([k]) => all.some((c) => c.category === k));
  const cities = [...new Map(all.map((c) => [cityKey(c.city), c.city])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  const field = 'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base';
  return <div className="min-h-screen bg-white text-piklo-encre">
    <header className="border-b border-neutral-100"><div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
      <a href="/" className={`${serif.className} text-2xl font-bold`} aria-label="Piklo, accueil">Piklo<span className="text-piklo-rose">.</span></a>
      <a href="/admin" className="text-sm font-semibold text-piklo-rose-fonce hover:underline">Vous êtes un professionnel ?</a></div></header>
    <main className="mx-auto max-w-6xl px-4 py-12">
      <h1 className={`${serif.className} max-w-3xl text-4xl font-bold leading-tight sm:text-5xl`}>{jobOf(metier) || 'Trouvez votre prochain rendez-vous'}{ville && list[0] ? ` à ${list[0].city}` : ''}</h1>
      <p className="mt-3 max-w-2xl text-lg text-neutral-600">Vous réservez directement sur le site du commerce.</p>
      <form action="/annuaire" className="mt-8 grid gap-3 rounded-2xl bg-piklo-rose-pale p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
        <label className="text-sm font-semibold">Nom ou prestation<input name="q" defaultValue={q} className={`${field} mt-1 font-normal`} /></label>
        <label className="text-sm font-semibold">Métier<select name="metier" defaultValue={metier} className={`${field} mt-1 font-normal`}><option value="">Tous</option>{jobs.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="text-sm font-semibold">Ville<select name="ville" defaultValue={cityKey(ville || '')} className={`${field} mt-1 font-normal`}><option value="">Toutes</option>{cities.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <button className="rounded-full bg-piklo-rose px-6 py-3 font-semibold text-white hover:bg-piklo-rose-fonce">Chercher</button>
      </form>
      {list.length === 0 ? <p className="mt-12 text-neutral-600">{all.length === 0 ? 'L\'annuaire ouvre bientôt : aucun commerce n\'y est encore inscrit.' : <>Aucun commerce ne correspond. <a className="font-semibold text-piklo-rose-fonce underline" href="/annuaire">Voir tout l&apos;annuaire</a></>}</p>
        : <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{list.map((c) => <li key={c.siteId} className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.image ? <img src={c.image} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" /> : <div className="aspect-[16/10] bg-piklo-rose-pale" aria-hidden />}
          <div className="flex flex-1 flex-col p-5">
            <h2 className="text-xl font-bold">{c.name}</h2>
            <p className="text-sm text-neutral-600">{DIRECTORY_CATEGORIES[c.category]}, {c.city}</p>
            {c.text && <p className="mt-3 line-clamp-3 text-sm text-neutral-700">{c.text}</p>}
            {c.services.length > 0 && <ul className="mt-3 space-y-1 text-sm">{c.services.map((s, i) => <li key={i} className="flex justify-between gap-3"><span>{s.title}</span><span className="whitespace-nowrap font-semibold">{s.price || s.duration}</span></li>)}</ul>}
            <a href={c.url} className="mt-5 inline-flex justify-center self-start rounded-full bg-piklo-rose px-5 py-2.5 font-semibold text-white hover:bg-piklo-rose-fonce" aria-label={`${c.bookable ? 'Réserver chez' : 'Voir le site de'} ${c.name}`}>{c.bookable ? 'Réserver' : 'Voir le site'}</a>
          </div></li>)}</ul>}
    </main>
  </div>;
}

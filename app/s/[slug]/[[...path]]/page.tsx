// Site servi sous l'adresse de l'application : https://<application>/s/<slug>/… — en ligne dès la publication, sans
// domaine ni DNS. Même rendu que le sous-domaine ; liens internes préfixés, page non indexée.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { hostForSlug } from '@/platform/server';
import { cookies } from 'next/headers';
import { PublicRoute, publicMetadata } from '@/platform/render/publicRoute';
import { demoCodeCookie } from '@/platform/core/demo-link';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string; path?: string[] }>; searchParams: Promise<{ code?: string; q?: string }> };

async function request(props: Props) {
  const { slug, path = [] } = await props.params;
  const { code, q } = await props.searchParams;
  const host = await hostForSlug(slug);
  if (!host) notFound();
  // Code saisi ou reçu dans le lien (?code=), sinon celui gardé par le middleware pour cette démo.
  const kept = (await cookies()).get(demoCodeCookie(slug))?.value;
  return { host, path: path.join('/'), code: code ?? kept ?? null, q, ctx: { base: `/s/${slug}`, siteSlug: slug } };
}

export async function generateMetadata(props: Props): Promise<Metadata> { return publicMetadata(await request(props)); }
export default async function Page(props: Props) { return PublicRoute(await request(props)); }

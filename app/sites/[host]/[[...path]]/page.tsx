// Rendu public d'un site (atteint par réécriture depuis middleware.ts). Toujours dynamique : une publication est
// visible immédiatement, sur ce site seulement, sans redéploiement.
import type { Metadata } from 'next';
import { PublicRoute, publicMetadata } from '@/platform/render/publicRoute';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ host: string; path?: string[] }>; searchParams: Promise<{ code?: string; q?: string }> };

async function request(props: Props) {
  const { host, path = [] } = await props.params;
  const { code, q } = await props.searchParams;
  return { host: decodeURIComponent(host), path: path.join('/'), code: code ?? null, q };
}

export async function generateMetadata(props: Props): Promise<Metadata> { return publicMetadata(await request(props)); }
export default async function Page(props: Props) { return PublicRoute(await request(props)); }

// Aperçu d'une section AVANT insertion (bibliothèque de l'éditeur) : ?type=<type> (exemple du registre) ou
// ?lib=<id> (section enregistrée du site). Thème du brouillon ; opérateur du workspace du site uniquement.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { adminSession } from '@/platform/auth/session';
import { getStore, operatorForSite } from '@/platform/server';
import { siteOf, toPublicSite } from '@/platform/core/sites';
import { PlatformError } from '@/platform/core/store';
import { isSectionType, SECTION_DEFAULTS, validateSection } from '@/platform/core/registry';
import { SectionOnly } from '@/platform/render/SitePage';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function SectionPreview(props: { params: Promise<{ siteId: string }>; searchParams: Promise<{ type?: string; lib?: string }> }) {
  const [{ siteId }, q] = await Promise.all([props.params, props.searchParams]);
  const session = await adminSession();
  if (!session.operator) notFound();
  let site;
  try { site = await siteOf(getStore(), (await operatorForSite(session.operator, siteId))?.operator.workspaceId ?? '', siteId); } catch (e) { if (e instanceof PlatformError) notFound(); throw e; }
  const view = JSON.parse(JSON.stringify(toPublicSite(site, site.draft, site.published?.version ?? 0)));
  let section;
  if (q.lib) {
    const e = (site.library ?? []).find((x) => x.id === q.lib);
    if (!e) notFound();
    section = { id: 'apercu', type: e.type, settings: e.settings, ...(e.style ? { style: e.style } : {}) };
  } else {
    const type = String(q.type || '');
    if (!isSectionType(type)) notFound();
    const v = validateSection(type, SECTION_DEFAULTS[type]);
    if (!v.ok) notFound();
    section = { id: 'apercu', type, settings: v.settings };
  }
  return <SectionOnly site={view} section={section} />;
}

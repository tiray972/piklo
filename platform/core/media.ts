/**
 * Images et modèles GLB téléversés d'un site (logo, photos, vitrines) : rangés sous le site (`sites/<siteId>/media`, Firestore
 * `piklo_sites/<siteId>/media`), sans service de stockage supplémentaire. Le navigateur compresse les images avant l’envoi
 * (WebP, 1 600 px) ; le serveur n'accepte que les GLB autonomes et JPEG, PNG, WebP ou GIF vérifiés par leur signature (pas de SVG : il peut
 * contenir du script), 650 Ko au plus, 300 fichiers par site. Adresse publique stable : /m/<siteId>/<mediaId>.<ext>
 * (servie avec un cache d'un an : une image ne change jamais, on en téléverse une nouvelle).
 */
import { isEmbeddedModel } from './glb';
import { randomUUID } from 'node:crypto';
import { siteOf } from './sites';
import { PlatformError, siteCol, type PlatformStore, type StoreReader } from './store';

export const MAX_MEDIA_BYTES = 650 * 1024;
const MAX_MEDIA = 300;
const TYPES = { 'model/gltf-binary':'glb', 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif' } as const;
type MediaType = keyof typeof TYPES;

export interface SiteMedia {
  id: string; siteId: string; type: MediaType; size: number; name: string; width?: number; height?: number;
  /** Contenu en base64 (jamais renvoyé dans les listes). */
  data: string;
  createdAt: string; createdBy: string;
}
export type MediaView = Omit<SiteMedia, 'data'> & { url: string };

const COL = (siteId: string) => siteCol(siteId, 'media');
export const mediaUrl = (m: Pick<SiteMedia, 'siteId' | 'id' | 'type'>) => `/m/${m.siteId}/${m.id}.${TYPES[m.type]}`;
const view = ({ data: _d, ...m }: SiteMedia): MediaView => ({ ...m, url: mediaUrl(m) });

/** Type réel d'après les premiers octets (le type annoncé par le navigateur ne suffit pas). */
export function sniff(bytes: Buffer): MediaType | null {
  if (bytes.length > 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('ascii'))) return 'image/gif';
  if(isEmbeddedModel(bytes)) return 'model/gltf-binary';
  return null;
}

export async function saveMedia(store: PlatformStore, workspaceId: string, siteId: string, input: { data: string; name?: string; width?: number; height?: number }, by: string, now = new Date()) {
  const b64 = String(input.data || '').replace(/^data:[^;]+;base64,/, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(b64)) throw new PlatformError('INVALID', 'Fichier illisible');
  const bytes = Buffer.from(b64, 'base64');
  if (bytes.length === 0) throw new PlatformError('INVALID', 'Fichier vide');
  if (bytes.length > MAX_MEDIA_BYTES) throw new PlatformError('INVALID', `Image ou modèle de taille trop lourde (${Math.round(bytes.length / 1024)} Ko, 650 Ko au plus)`);
  const type = sniff(bytes);
  if (!type) throw new PlatformError('INVALID', 'Format accepté : JPEG, PNG, WebP, GIF ou GLB 2.0 autonome');
  const dim = (v: unknown) => (Number.isInteger(v) && Number(v) > 0 && Number(v) <= 10000 ? Number(v) : undefined);
  return store.transaction(async (tx) => {
    const site = await siteOf(tx, workspaceId, siteId);
    if (site.status === 'archived') throw new PlatformError('CONFLICT', 'Site archivé');
    if ((await tx.find(COL(siteId), 'siteId', siteId, MAX_MEDIA + 1)).length >= MAX_MEDIA) throw new PlatformError('INVALID', `${MAX_MEDIA} images au maximum par site : supprimez-en`);
    const m: SiteMedia = JSON.parse(JSON.stringify({
      id: `med_${randomUUID().replace(/-/g, '').slice(0, 16)}`, siteId, type, size: bytes.length,
      name: String(input.name || 'image').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80) || 'image',
      width: dim(input.width), height: dim(input.height), data: bytes.toString('base64'), createdAt: now.toISOString(), createdBy: by,
    }));
    tx.set(COL(siteId), m.id, m as unknown as Record<string, unknown>);
    return view(m);
  });
}

export async function listMedia(reader: StoreReader, workspaceId: string, siteId: string): Promise<MediaView[]> {
  await siteOf(reader, workspaceId, siteId);
  const rows = await reader.find<SiteMedia>(COL(siteId), 'siteId', siteId, MAX_MEDIA);
  return rows.filter((m) => m.siteId === siteId).map(view).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function removeMedia(store: PlatformStore, workspaceId: string, siteId: string, mediaId: string) {
  return store.transaction(async (tx) => {
    await siteOf(tx, workspaceId, siteId);
    const m = /^med_[a-z0-9]{16}$/.test(mediaId) ? await tx.get<SiteMedia>(COL(siteId), mediaId) : null;
    if (!m || m.siteId !== siteId) throw new PlatformError('NOT_FOUND', 'Image introuvable');
    tx.delete(COL(siteId), mediaId);
    return { removed: mediaId };
  });
}

/** Lecture publique d'une image par son adresse /m/<siteId>/<mediaId>.<ext>. */
export async function publicMedia(reader: StoreReader, siteId: string, file: string): Promise<{ type: MediaType; bytes: Buffer } | null> {
  const m = /^(med_[a-z0-9]{16})\.(webp|jpg|png|gif|glb)$/.exec(file);
  if (!m || !/^[A-Za-z0-9_-]{3,64}$/.test(siteId)) return null;
  const doc = await reader.get<SiteMedia>(COL(siteId), m[1]);
  if (!doc || doc.siteId !== siteId || TYPES[doc.type] !== m[2]) return null;
  return { type: doc.type, bytes: Buffer.from(doc.data, 'base64') };
}

/** Champs communs aux sections de commerce : textes bornés, liens, images, services. */
import { z } from 'zod';

export const text = (max: number) => z.string().trim().max(max);
export const href = z.string().trim().max(300).regex(/^(\/[^\s]*|https?:\/\/[^\s]+|mailto:[^\s]+|tel:[^\s]+)$/, 'Lien invalide');
export const image = z.string().trim().max(500).regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/, 'Image : chemin local ou https');
export const https = z.string().trim().max(300).regex(/^https:\/\/[^\s]+$/, 'Lien https://');
export const phone = z.string().trim().max(30).regex(/^\+?[\d\s.()-]{6,}$/, 'Numéro de téléphone');
export const service = z.string().trim().regex(/^([A-Za-z0-9_-]{4,80})?$/, 'Service SimplyMeet invalide');

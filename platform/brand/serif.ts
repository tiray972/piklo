/**
 * Police des titres de Piklo, déclarée une seule fois et sans liste de graisses. Avec « 600 et 700 », Google renvoie de temps
 * en temps une adresse sans extension que `next/font` ne sait pas lire, et le build échoue (constaté le 24/12/2026, environ
 * 4 % des demandes). La police variable est le même fichier et n'a pas ce défaut.
 */
import { Fraunces } from 'next/font/google';

export const serif = Fraunces({ subsets: ['latin'], display: 'swap' });

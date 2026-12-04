/** Messages entre l'éditeur visuel et son canevas (iframe de même origine), lot 9. Module léger : importé par l'éditeur sans tirer le rendu. */
import type { SiteContent } from '../core/types';

/** Glisser-déposer : section déplacée (id) ou ajoutée depuis le catalogue (type). */
export const MOVE_TYPE = 'text/x-piklo-move';
export const INSERT_TYPE = 'text/x-piklo-type';

/** `hello` : l'éditeur demande au canevas de (re)dire « ready » (l'iframe a pu se charger avant l'éditeur). */
export type CanvasIn = { pk: 'hello' } | { pk: 'state'; content: SiteContent; path: string; selected: string | null; scroll?: boolean; canEdit: boolean;
  /** Réduction appliquée à l'iframe : la barre d'outils du canevas garde une taille lisible. */ scale?: number };
export type CanvasOut =
  | { pk: 'ready' }
  | { pk: 'select'; id: string | null }
  | { pk: 'text'; id: string; field: string; value: string }
  | { pk: 'move'; id: string; to: number }
  | { pk: 'insert'; type: string; at: number }
  | { pk: 'action'; id: string; action: 'up' | 'down' | 'dup' | 'remove' }
  | { pk: 'nav'; path: string }
  | { pk: 'undo' } | { pk: 'redo' };

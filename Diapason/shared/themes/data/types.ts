/**
 * Un thème = deux extrêmes VRAIMENT opposés : [gauche (0 %), droite (100 %)].
 *
 * Règles d'écriture :
 * - Les deux côtés parlent du même sujet et seul le qualificatif s'inverse
 *   (« Film ennuyeux » / « Film passionnant », « Méchant » / « Gentil »).
 * - Les qualificatifs sont de vrais antonymes (lent ↔ rapide, pire ↔ meilleur,
 *   détesté ↔ adoré…), jamais deux idées voisines ou sans rapport.
 * - Quand un côté est « mauvais » et l'autre « bon », le mauvais va à gauche.
 */
export type ThemePair = readonly [left: string, right: string];

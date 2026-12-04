/**
 * Banque de thèmes.
 * Pour ajouter des thèmes : compléter un fichier de `./data/`.
 * Pour ajouter une catégorie : l'ajouter à `CategoryId`, `CATEGORIES` et au registre ci-dessous.
 */
import type { CategoryId, Theme } from '../types.ts';
import type { ThemePair } from './data/types.ts';
import personnalites from './data/personnalites.ts';
import cinema from './data/cinema.ts';
import jeuxVideo from './data/jeux-video.ts';
import lol from './data/lol.ts';
import valorant from './data/valorant.ts';
import rocketLeague from './data/rocket-league.ts';
import minecraft from './data/minecraft.ts';
import gaming from './data/gaming.ts';
import nourriture from './data/nourriture.ts';
import societe from './data/societe.ts';
import culture from './data/culture.ts';
import absurde from './data/absurde.ts';
import quotidien from './data/quotidien.ts';
import relations from './data/relations.ts';
import animaux from './data/animaux.ts';
import fantastique from './data/fantastique.ts';
import musique from './data/musique.ts';
import sport from './data/sport.ts';
import ecole from './data/ecole.ts';
import internet from './data/internet.ts';
import voyage from './data/voyage.ts';
import soiree from './data/soiree.ts';
import dilemmes from './data/dilemmes.ts';

export { CATEGORIES, CATEGORY_IDS, getCategory } from './categories.ts';

const REGISTRY: Record<CategoryId, readonly ThemePair[]> = {
  personnalites,
  cinema,
  'jeux-video': jeuxVideo,
  lol,
  valorant,
  'rocket-league': rocketLeague,
  minecraft,
  gaming,
  nourriture,
  societe,
  culture,
  absurde,
  quotidien,
  relations,
  animaux,
  fantastique,
  musique,
  sport,
  ecole,
  internet,
  voyage,
  soiree,
  dilemmes,
};

function slug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const THEMES: readonly Theme[] = (Object.entries(REGISTRY) as [CategoryId, readonly ThemePair[]][]).flatMap(
  ([category, pairs]) =>
    pairs.map(([left, right]) => ({ id: `${category}:${slug(left)}--${slug(right)}`, category, left, right })),
);

export function themesFor(categories: readonly CategoryId[]): Theme[] {
  const set = new Set(categories);
  return THEMES.filter((t) => set.has(t.category));
}

/**
 * Tire un thème au hasard parmi les catégories choisies en évitant les thèmes déjà joués.
 * Quand tous ont été joués, la pioche repart de zéro (en évitant au moins le thème courant).
 */
export function drawTheme(
  categories: readonly CategoryId[],
  usedIds: readonly string[],
  random: () => number,
  excludeId?: string,
): Theme {
  const all = themesFor(categories.length ? categories : (Object.keys(REGISTRY) as CategoryId[]));
  const used = new Set(usedIds);
  let pool = all.filter((t) => !used.has(t.id) && t.id !== excludeId);
  if (!pool.length) pool = all.filter((t) => t.id !== excludeId);
  if (!pool.length) pool = all;
  return pool[Math.floor(random() * pool.length)]!;
}

import { randomInt } from 'node:crypto';
import type { CategoryId, Theme } from '../../shared/types.ts';
import culture from './culture.ts';
import humour from './humour.ts';
import nature from './nature.ts';
import nourriture from './nourriture.ts';
import quotidien from './quotidien.ts';
import societe from './societe.ts';
import sport from './sport.ts';
import tech from './tech.ts';

// Pour ajouter une catégorie : créer un fichier avec defineCategory(),
// déclarer la catégorie dans shared/constants.ts, puis l'ajouter ici.
export const THEMES: Theme[] = [...quotidien, ...nourriture, ...culture, ...humour, ...societe, ...nature, ...tech, ...sport];

/** Tire un thème des catégories choisies, en évitant ceux déjà joués si possible */
export function pickTheme(categories: CategoryId[], used: Set<string>): Theme {
  const pool = THEMES.filter((t) => categories.includes(t.category));
  const source = pool.length ? pool : THEMES;
  const fresh = source.filter((t) => !used.has(t.id));
  const list = fresh.length ? fresh : source;
  return list[randomInt(0, list.length)];
}

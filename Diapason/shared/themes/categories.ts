import type { Category, CategoryId } from '../types.ts';

export const CATEGORIES: readonly Category[] = [
  { id: 'personnalites', label: 'Personnalités', emoji: '🌟' },
  { id: 'cinema', label: 'Cinéma & séries', emoji: '🎬' },
  { id: 'jeux-video', label: 'Jeux vidéo', emoji: '🎮' },
  { id: 'lol', label: 'League of Legends', emoji: '⚔️' },
  { id: 'valorant', label: 'Valorant', emoji: '🎯' },
  { id: 'rocket-league', label: 'Rocket League', emoji: '🚗' },
  { id: 'minecraft', label: 'Minecraft', emoji: '⛏️' },
  { id: 'gaming', label: 'Gaming & e-sport', emoji: '🕹️' },
  { id: 'nourriture', label: 'Nourriture', emoji: '🍕' },
  { id: 'societe', label: 'Société', emoji: '🏛️' },
  { id: 'culture', label: 'Culture générale', emoji: '📚' },
  { id: 'absurde', label: 'Absurde & humour', emoji: '🦆' },
  { id: 'quotidien', label: 'Vie quotidienne', emoji: '☕' },
  { id: 'relations', label: 'Amour & amitié', emoji: '💞' },
  { id: 'animaux', label: 'Animaux', emoji: '🐾' },
  { id: 'fantastique', label: 'Fantastique & super-pouvoirs', emoji: '🐉' },
  { id: 'musique', label: 'Musique', emoji: '🎵' },
  { id: 'sport', label: 'Sport', emoji: '⚽' },
  { id: 'ecole', label: 'École & études', emoji: '🎓' },
  { id: 'internet', label: 'Internet & réseaux', emoji: '📱' },
  { id: 'voyage', label: 'Voyages', emoji: '✈️' },
  { id: 'soiree', label: 'Soirée & apéro', emoji: '🎉' },
  { id: 'dilemmes', label: 'Et si… ?', emoji: '🤔' },
];

export const CATEGORY_IDS: readonly CategoryId[] = CATEGORIES.map((c) => c.id);

export function getCategory(id: CategoryId): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0]!;
}

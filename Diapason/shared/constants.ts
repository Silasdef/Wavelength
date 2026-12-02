import { CATEGORY_IDS } from './themes/categories.ts';
import type { Settings } from './types.ts';

export const GAME_NAME = 'Diapason';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const MAX_NAME_LENGTH = 20;
export const MAX_CLUE_LENGTH = 80;
export const MAX_REROLLS = 3;
export const ROUNDS_PER_PLAYER_OPTIONS = [1, 2, 3] as const;

/** Clé utilisée pour l'aiguille commune en mode équipe. */
export const TEAM_KEY = 'team';

/** Position initiale de l'aiguille (centre du cadran). */
export const NEEDLE_START = 50;

/** Les cibles évitent les bords extrêmes pour que la zone reste lisible. */
export const TARGET_MIN = 2;
export const TARGET_MAX = 98;

export const PLAYER_COLORS = [
  '#ff5d8f',
  '#38bdf8',
  '#facc15',
  '#4ade80',
  '#a78bfa',
  '#fb923c',
  '#2dd4bf',
  '#f472b6',
  '#818cf8',
  '#a3e635',
  '#f87171',
  '#e879f9',
] as const;

export const DEFAULT_SETTINGS: Settings = {
  roundsPerPlayer: 2,
  guessMode: 'individual',
  categories: [...CATEGORY_IDS],
};

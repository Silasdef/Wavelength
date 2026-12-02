import type { Category, RoomSettings } from './types.ts';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
export const NAME_MAX = 20;
export const PROPOSAL_MAX = 80;
export const CHAT_MAX = 200;
export const CODE_LENGTH = 5;

export const ROUND_CHOICES = [3, 5, 7, 10];
export const WRITING_TIME_CHOICES = [0, 45, 60, 90, 120];

export const CATEGORIES: Category[] = [
  { id: 'quotidien', label: 'Vie quotidienne', emoji: '☕' },
  { id: 'nourriture', label: 'Nourriture', emoji: '🍕' },
  { id: 'culture', label: 'Culture', emoji: '🎬' },
  { id: 'humour', label: 'Humour', emoji: '🤡' },
  { id: 'societe', label: 'Société', emoji: '🏛️' },
  { id: 'nature', label: 'Nature & voyages', emoji: '🌍' },
  { id: 'tech', label: 'Tech & internet', emoji: '💻' },
  { id: 'sport', label: 'Sport & loisirs', emoji: '⚽' },
];

export const DEFAULT_SETTINGS: RoomSettings = {
  rounds: 5,
  writingTime: 90,
  categories: CATEGORIES.map((c) => c.id),
};

/** Barème — partagé pour pouvoir l'expliquer dans l'interface */
export const SCORING = {
  exact: 100,
  offByOne: 50,
  offByTwo: 20,
  /** Bonus par carte supplémentaire dans une série de cartes consécutives bien placées */
  comboPerCard: 50,
  perfect: 150,
  /** Points individuels pour chaque carte d'une série */
  comboIndividual: 25,
};

export const PLAYER_COLORS = [
  '#ff5d73', '#ffb547', '#ffe066', '#5ee6a8', '#3ad1f0',
  '#5b8cff', '#a77bff', '#ff7ad9', '#9be15d', '#ff8f5c',
];

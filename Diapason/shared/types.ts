/**
 * Types partagés entre le client (React) et le serveur (Socket.IO).
 * Toute la logique de jeu manipule exclusivement ces structures sérialisables.
 */

export type CategoryId =
  | 'personnalites'
  | 'cinema'
  | 'jeux-video'
  | 'lol'
  | 'valorant'
  | 'rocket-league'
  | 'minecraft'
  | 'gaming'
  | 'nourriture'
  | 'societe'
  | 'culture'
  | 'absurde'
  | 'quotidien'
  | 'relations'
  | 'animaux'
  | 'fantastique'
  | 'musique'
  | 'sport'
  | 'ecole'
  | 'internet'
  | 'voyage'
  | 'soiree'
  | 'dilemmes';

export interface Category {
  id: CategoryId;
  label: string;
  emoji: string;
}

export interface Theme {
  id: string;
  category: CategoryId;
  left: string;
  right: string;
}

export type GameMode = 'local' | 'online';

/**
 * - `individual` : chaque devineur place sa propre aiguille et marque ses propres points.
 * - `team` : les devineurs discutent et placent une aiguille commune.
 */
export type GuessMode = 'individual' | 'team';

export type Phase = 'lobby' | 'prep' | 'clue' | 'guess' | 'reveal' | 'end';

export interface Player {
  id: string;
  name: string;
  color: string;
  score: number;
  connected: boolean;
}

export interface Settings {
  /** Nombre de fois où chaque joueur sera donneur d'indice. */
  roundsPerPlayer: number;
  guessMode: GuessMode;
  categories: CategoryId[];
}

export interface Guess {
  /** Position 0–100. `null` lorsque la valeur est masquée pour le spectateur. */
  value: number | null;
  locked: boolean;
}

export interface GuessResult {
  /** Identifiant du joueur, ou `TEAM_KEY` en mode équipe. */
  key: string;
  value: number;
  distance: number;
  points: number;
}

export interface RoundResult {
  guesses: GuessResult[];
  psychicPoints: number;
  /** Points gagnés pendant la manche, par joueur. */
  pointsByPlayer: Record<string, number>;
}

export interface Round {
  number: number;
  psychicId: string;
  theme: Theme;
  /** Position cible 0–100. `null` lorsqu'elle est masquée pour le spectateur. */
  target: number | null;
  clue: string | null;
  guesserIds: string[];
  guesses: Record<string, Guess>;
  result: RoundResult | null;
  rerolls: number;
}

export interface RoundSummary {
  number: number;
  psychicId: string;
  theme: Theme;
  clue: string;
  target: number;
  result: RoundResult;
}

export interface GameState {
  mode: GameMode;
  phase: Phase;
  hostId: string | null;
  players: Player[];
  settings: Settings;
  round: Round | null;
  /** Nombre de manches déjà lancées (la manche en cours incluse). */
  roundIndex: number;
  totalRounds: number;
  usedThemeIds: string[];
  history: RoundSummary[];
}

export type GameAction =
  | { type: 'updateSettings'; settings: Partial<Settings> }
  | { type: 'startGame' }
  | { type: 'beginClue' }
  | { type: 'rerollTheme' }
  | { type: 'submitClue'; clue: string }
  | { type: 'moveNeedle'; value: number }
  | { type: 'lockGuess'; value?: number }
  | { type: 'unlockGuess' }
  | { type: 'nextRound' }
  | { type: 'skipRound' }
  | { type: 'endGame' }
  | { type: 'kickPlayer'; playerId: string }
  | { type: 'backToLobby' };

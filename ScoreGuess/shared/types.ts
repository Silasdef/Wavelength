// Types partagés entre le serveur et le client.
// RÈGLE DE SÉCURITÉ : rien dans PublicRoomState ne doit permettre de déduire la note
// d'un joueur avant la phase "reveal". Les notes ne transitent que via PrivateState,
// envoyé uniquement aux sockets du joueur concerné.

export type Phase = 'lobby' | 'writing' | 'ranking' | 'reveal' | 'ended';

export type CategoryId = 'quotidien' | 'nourriture' | 'culture' | 'humour' | 'societe' | 'nature' | 'tech' | 'sport';

export interface Category {
  id: CategoryId;
  label: string;
  emoji: string;
}

export interface Theme {
  id: string;
  category: CategoryId;
  /** Énoncé affiché, ex. « Les pires choses qui puissent arriver en vacances » */
  title: string;
  /** Ce que représente une note de 0 */
  low: string;
  /** Ce que représente une note de 100 */
  high: string;
}

export interface RoomSettings {
  rounds: number;
  /** Temps d'écriture en secondes, 0 = illimité */
  writingTime: number;
  categories: CategoryId[];
}

export interface PublicPlayer {
  id: string;
  name: string;
  color: number;
  isHost: boolean;
  connected: boolean;
  /** Score individuel cumulé */
  score: number;
  /** Participe à la manche en cours (a reçu une note) */
  inRound: boolean;
  /** Phase writing : a validé sa proposition */
  submitted: boolean;
  /** Phase ranking : approuve le classement actuel */
  agreed: boolean;
  /** Phase reveal : prêt pour la manche suivante */
  ready: boolean;
}

export interface PublicCard {
  id: string;
  text: string;
  authorId: string;
}

export interface CardResult extends PublicCard {
  note: number;
  placedIndex: number;
  trueIndex: number;
  distance: number;
  points: number;
  inCombo: boolean;
}

export interface RoundResult {
  cards: CardResult[]; // dans l'ordre choisi par le groupe
  combos: { start: number; length: number; bonus: number }[];
  basePoints: number;
  comboBonus: number;
  perfectBonus: number;
  teamScore: number;
  maxScore: number;
  percent: number;
  perfect: boolean;
  /** Points individuels gagnés pendant la manche */
  playerPoints: Record<string, number>;
}

export interface PublicRound {
  number: number;
  theme: Theme;
  /** Timestamp (ms) de fin de la phase d'écriture, null si illimité */
  deadline: number | null;
  /** Disponible à partir de la phase ranking */
  cards: PublicCard[];
  /** Ordre actuel du groupe (ids de cartes), du plus petit au plus grand */
  order: string[];
  /** cardId -> playerId en train de la déplacer */
  dragging: Record<string, string>;
  result: RoundResult | null;
}

export interface RoundSummary {
  number: number;
  theme: Theme;
  percent: number;
  teamScore: number;
  maxScore: number;
  perfect: boolean;
  cards: CardResult[];
}

export interface PublicRoomState {
  code: string;
  phase: Phase;
  settings: RoomSettings;
  players: PublicPlayer[];
  round: PublicRound | null;
  history: RoundSummary[];
  teamScore: number;
  teamMax: number;
  serverTime: number;
}

export interface PrivateState {
  playerId: string;
  /** Note secrète de la manche en cours (uniquement pour ce joueur) */
  note: number | null;
  /** Proposition validée par ce joueur */
  submitted: string | null;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  color: number;
  text: string;
  at: number;
  system?: boolean;
}

export type Ack<T = {}> = ({ ok: true } & T) | { ok: false; error: string };

export interface JoinResult {
  code: string;
  playerId: string;
  token: string;
}

export interface ClientToServerEvents {
  'room:create': (p: { name: string; settings: Partial<RoomSettings> }, ack: (r: Ack<JoinResult>) => void) => void;
  'room:join': (p: { code: string; name: string; token?: string }, ack: (r: Ack<JoinResult>) => void) => void;
  'room:leave': () => void;
  'room:settings': (p: Partial<RoomSettings>) => void;
  'room:kick': (p: { playerId: string }) => void;
  'game:start': (ack: (r: Ack) => void) => void;
  'game:skip': () => void;
  'game:restart': () => void;
  'proposal:draft': (p: { text: string }) => void;
  'proposal:submit': (p: { text: string }, ack: (r: Ack) => void) => void;
  'ranking:move': (p: { cardId: string; toIndex: number }) => void;
  'ranking:drag': (p: { cardId: string | null }) => void;
  'ranking:agree': (p: { agree: boolean }) => void;
  'round:ready': () => void;
  'chat:send': (p: { text: string }) => void;
}

export interface ServerToClientEvents {
  'room:state': (s: PublicRoomState) => void;
  'player:private': (s: PrivateState) => void;
  'chat:history': (m: ChatMessage[]) => void;
  'chat:message': (m: ChatMessage) => void;
  'room:kicked': () => void;
}

/** Contrat des événements Socket.IO entre le client et le serveur. */
import type { GameAction, GameState } from './types.ts';

export type Ack<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export interface RoomSnapshot {
  code: string;
  youId: string;
  state: GameState;
}

export interface JoinPayload {
  playerId: string;
  name: string;
  code: string;
}

export const MAX_CHAT_LENGTH = 200;
export const CHAT_HISTORY_SIZE = 100;

export interface ChatMessage {
  id: string;
  /** `null` pour un message système (arrivée, départ…). */
  playerId: string | null;
  name: string;
  color: string;
  text: string;
  ts: number;
}

export interface ClientToServerEvents {
  'room:create': (payload: Omit<JoinPayload, 'code'>, ack: (res: Ack<{ code: string }>) => void) => void;
  'room:join': (payload: JoinPayload, ack: (res: Ack<{ code: string }>) => void) => void;
  'room:leave': () => void;
  'game:action': (action: GameAction, ack: (res: Ack) => void) => void;
  'chat:send': (text: string, ack: (res: Ack) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (snapshot: RoomSnapshot) => void;
  'room:kicked': (reason: string) => void;
  /** Historique complet, envoyé à l'arrivée dans le salon. */
  'chat:history': (messages: ChatMessage[]) => void;
  'chat:message': (message: ChatMessage) => void;
}

export const ROOM_CODE_LENGTH = 4;
/** Alphabet sans caractères ambigus (0/O, 1/I/L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
}

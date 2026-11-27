import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/protocol.ts';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameSocket | null = null;

/** Connexion unique au serveur (même origine ; Vite relaie /socket.io en développement). */
export function getSocket(): GameSocket {
  socket ??= io({ transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
  return socket;
}

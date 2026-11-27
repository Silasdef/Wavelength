/**
 * Gestion des salons multijoueurs : création, codes, connexions/déconnexions,
 * application des actions via le moteur partagé et diffusion d'une vue personnalisée à chaque joueur.
 */
import type { Server, Socket } from 'socket.io';
import { applyAction, createGame, onConnectionChange } from '../shared/engine.ts';
import { GameError } from '../shared/errors.ts';
import { addPlayer, getPlayer, removePlayer } from '../shared/players.ts';
import { ChatLog } from './chat.ts';
import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  normalizeRoomCode,
  type Ack,
  type ClientToServerEvents,
  type JoinPayload,
  type ServerToClientEvents,
} from '../shared/protocol.ts';
import type { GameAction, GameState } from '../shared/types.ts';
import { viewFor } from '../shared/view.ts';

type IO = Server<ClientToServerEvents, ServerToClientEvents>;
type ClientSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

/** Délai avant de retirer un joueur déconnecté du salon d'attente (permet un rechargement de page). */
const LOBBY_GRACE_MS = 20_000;
/** Délai avant de supprimer un salon vide. */
const EMPTY_ROOM_TTL_MS = 10 * 60_000;

interface Room {
  code: string;
  state: GameState;
  /** socket.id → playerId */
  members: Map<string, string>;
  timers: Map<string, NodeJS.Timeout>;
  emptySince: number | null;
  chat: ChatLog;
  /** Joueurs expulsés par l'hôte : ils ne peuvent plus revenir dans ce salon. */
  banned: Set<string>;
}

interface SocketData {
  code?: string;
  playerId?: string;
}

function ok<T>(data: T): Ack<T> {
  return { ok: true, data };
}

function fail(error: unknown): Ack<never> {
  if (error instanceof GameError) return { ok: false, error: error.message };
  console.error(error);
  return { ok: false, error: 'Erreur inattendue du serveur.' };
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && /^[\w-]{6,64}$/.test(id);
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private io: IO;

  constructor(io: IO) {
    this.io = io;
    setInterval(() => this.sweep(), 60_000).unref();
  }

  attach(socket: ClientSocket): void {
    const data = socket.data as SocketData;

    socket.on('room:create', (payload, ack) => {
      try {
        if (!isValidId(payload?.playerId)) throw new GameError('Identifiant de joueur invalide.');
        this.leave(socket);
        const room = this.createRoom();
        this.join(socket, room, payload.playerId, payload.name);
        ack(ok({ code: room.code }));
      } catch (e) {
        ack(fail(e));
      }
    });

    socket.on('room:join', (payload: JoinPayload, ack) => {
      try {
        if (!isValidId(payload?.playerId)) throw new GameError('Identifiant de joueur invalide.');
        const room = this.rooms.get(normalizeRoomCode(String(payload.code ?? '')));
        if (!room) throw new GameError('Aucun salon ne correspond à ce code.');
        if (data.code !== room.code) this.leave(socket);
        this.join(socket, room, payload.playerId, payload.name);
        ack(ok({ code: room.code }));
      } catch (e) {
        ack(fail(e));
      }
    });

    socket.on('room:leave', () => this.leave(socket, true));

    socket.on('game:action', (action: GameAction, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        const room = data.code ? this.rooms.get(data.code) : undefined;
        if (!room || !data.playerId) throw new GameError("Tu n'es dans aucun salon.");
        if (!action || typeof action !== 'object' || typeof action.type !== 'string')
          throw new GameError('Action invalide.');
        const kickedName = action.type === 'kickPlayer' ? getPlayer(room.state, action.playerId)?.name : undefined;
        room.state = applyAction(room.state, action, data.playerId);
        if (action.type === 'kickPlayer') this.evict(room, action.playerId, kickedName ?? 'Un joueur');
        this.broadcast(room);
        reply(ok(undefined));
      } catch (e) {
        reply(fail(e));
      }
    });

    socket.on('chat:send', (text, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        const room = data.code ? this.rooms.get(data.code) : undefined;
        const player = room && getPlayer(room.state, data.playerId);
        if (!room || !player) throw new GameError("Tu n'es dans aucun salon.");
        const message = room.chat.post(player, text);
        this.io.to(room.code).emit('chat:message', message);
        reply(ok(undefined));
      } catch (e) {
        reply(fail(e));
      }
    });

    socket.on('disconnect', () => this.leave(socket));
  }

  // ─── Cycle de vie des salons ────────────────────────────────────────────

  private createRoom(): Room {
    let code: string;
    do {
      code = Array.from(
        { length: ROOM_CODE_LENGTH },
        () => ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)],
      ).join('');
    } while (this.rooms.has(code));
    const room: Room = {
      code,
      state: createGame('online'),
      members: new Map(),
      timers: new Map(),
      emptySince: null,
      chat: new ChatLog(),
      banned: new Set(),
    };
    this.rooms.set(code, room);
    console.log(`[salon ${code}] créé (${this.rooms.size} actifs)`);
    return room;
  }

  private join(socket: ClientSocket, room: Room, playerId: string, name: string): void {
    const data = socket.data as SocketData;
    if (room.banned.has(playerId)) throw new GameError('L’hôte a décidé de t’exclure de ce salon : impossible d’y revenir.');
    const isNewcomer = !getPlayer(room.state, playerId);
    // Un nouveau venu peut rejoindre en cours de partie : il participe dès la manche suivante.
    const draft = structuredClone(room.state);
    addPlayer(draft, playerId, name);
    room.state = onConnectionChange(draft, playerId, true);

    // Un même joueur ne peut avoir qu'une connexion active : l'ancienne est remplacée.
    for (const [socketId, pid] of room.members) {
      if (pid === playerId && socketId !== socket.id) {
        room.members.delete(socketId);
        const old = this.io.sockets.sockets.get(socketId);
        old?.emit('room:kicked', 'Session ouverte dans un autre onglet.');
        old?.leave(room.code);
        if (old) (old.data as SocketData).code = undefined;
      }
    }

    room.members.set(socket.id, playerId);
    room.emptySince = null;
    clearTimeout(room.timers.get(playerId));
    room.timers.delete(playerId);
    data.code = room.code;
    data.playerId = playerId;
    socket.join(room.code);
    socket.emit('chat:history', room.chat.messages);
    if (isNewcomer) {
      const player = getPlayer(room.state, playerId)!;
      this.io.to(room.code).emit('chat:message', room.chat.system(`${player.name} a rejoint le salon`));
    }
    this.broadcast(room);
  }

  private leave(socket: ClientSocket, voluntary = false): void {
    const data = socket.data as SocketData;
    const room = data.code ? this.rooms.get(data.code) : undefined;
    data.code = undefined;
    if (!room) return;
    const playerId = room.members.get(socket.id);
    room.members.delete(socket.id);
    socket.leave(room.code);
    if (!playerId) return;

    const stillHere = [...room.members.values()].includes(playerId);
    if (stillHere) return;

    room.state = onConnectionChange(room.state, playerId, false);
    if (voluntary) {
      const player = getPlayer(room.state, playerId);
      if (player) this.io.to(room.code).emit('chat:message', room.chat.system(`${player.name} a quitté le salon`));
    }

    if (room.state.phase === 'lobby') {
      const remove = () => {
        room.timers.delete(playerId);
        if (getPlayer(room.state, playerId)?.connected) return;
        const draft = structuredClone(room.state);
        removePlayer(draft, playerId);
        room.state = draft;
        this.broadcast(room);
      };
      if (voluntary) remove();
      else room.timers.set(playerId, setTimeout(remove, LOBBY_GRACE_MS));
    }

    if (room.members.size === 0) room.emptySince = Date.now();
    this.broadcast(room);
  }

  /** Déconnecte du salon un joueur expulsé (déjà retiré de l'état par le moteur). */
  private evict(room: Room, playerId: string, name: string): void {
    room.banned.add(playerId);
    clearTimeout(room.timers.get(playerId));
    room.timers.delete(playerId);
    for (const [socketId, pid] of room.members) {
      if (pid !== playerId) continue;
      room.members.delete(socketId);
      const target = this.io.sockets.sockets.get(socketId);
      target?.emit('room:kicked', 'L’hôte a décidé de t’exclure du salon.');
      target?.leave(room.code);
      if (target) (target.data as SocketData).code = undefined;
    }
    this.io.to(room.code).emit('chat:message', room.chat.system(`L’hôte a exclu ${name} du salon`));
  }

  private broadcast(room: Room): void {
    for (const [socketId, playerId] of room.members) {
      this.io.to(socketId).emit('room:state', { code: room.code, youId: playerId, state: viewFor(room.state, playerId) });
    }
  }

  private sweep(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (room.emptySince !== null && now - room.emptySince > EMPTY_ROOM_TTL_MS) {
        for (const t of room.timers.values()) clearTimeout(t);
        this.rooms.delete(code);
        console.log(`[salon ${code}] supprimé (inactif)`);
      }
    }
  }
}

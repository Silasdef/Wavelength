import type { Server, Socket } from 'socket.io';
import type { Ack, ClientToServerEvents, ServerToClientEvents } from '../../shared/types.ts';
import { GameError, type Room } from '../game/Room.ts';
import { RoomManager } from './RoomManager.ts';

type IO = Server<ClientToServerEvents, ServerToClientEvents>;
type Sock = Socket<ClientToServerEvents, ServerToClientEvents, {}, { code?: string; playerId?: string }>;

const playerChannel = (code: string, playerId: string) => `${code}:p:${playerId}`;

export function attachGame(io: IO): RoomManager {
  // Diffusion groupée : plusieurs mutations dans le même tick = un seul envoi
  const pending = new Set<Room>();
  const flush = () => {
    for (const room of pending) {
      io.to(room.code).emit('room:state', room.publicState());
      // Les notes secrètes ne partent que vers le canal privé de chaque joueur
      for (const pid of room.playerIds) io.to(playerChannel(room.code, pid)).emit('player:private', room.privateState(pid));
    }
    pending.clear();
  };

  const manager = new RoomManager({
    onUpdate: (room) => {
      if (pending.size === 0) queueMicrotask(flush);
      pending.add(room);
    },
    onChat: (room, msg) => io.to(room.code).emit('chat:message', msg),
    onKick: (room, playerId) => {
      const channel = playerChannel(room.code, playerId);
      io.to(channel).emit('room:kicked');
      io.in(channel).socketsLeave([room.code, channel]);
      for (const s of io.sockets.sockets.values()) {
        if (s.data.code === room.code && s.data.playerId === playerId) s.data = {};
      }
    },
  });

  io.on('connection', (socket: Sock) => {
    const fail = (ack: ((r: Ack<any>) => void) | undefined, e: unknown) => {
      const error = e instanceof GameError ? e.message : 'Erreur inattendue.';
      if (!(e instanceof GameError)) console.error(e);
      if (typeof ack === 'function') ack({ ok: false, error });
    };

    /** Exécute une action dans le contexte du salon du socket */
    const withRoom = (fn: (room: Room, playerId: string) => void) => {
      const { code, playerId } = socket.data;
      const room = code ? manager.get(code) : undefined;
      if (!room || !playerId) return;
      try {
        fn(room, playerId);
      } catch (e) {
        if (!(e instanceof GameError)) console.error(e);
      }
    };

    const enter = (room: Room, name: unknown, token: unknown) => {
      leaveCurrent();
      const res = room.join(String(name ?? ''), socket.id, typeof token === 'string' ? token : undefined);
      socket.data = { code: room.code, playerId: res.playerId };
      socket.join([room.code, playerChannel(room.code, res.playerId)]);
      socket.emit('chat:history', room.chatHistory);
      socket.emit('room:state', room.publicState());
      socket.emit('player:private', room.privateState(res.playerId));
      return { code: room.code, ...res };
    };

    const leaveCurrent = () => {
      const { code, playerId } = socket.data;
      if (!code || !playerId) return;
      socket.leave(code);
      socket.leave(playerChannel(code, playerId));
      manager.get(code)?.disconnect(playerId, socket.id);
      socket.data = {};
    };

    socket.on('room:create', (p, ack) => {
      try {
        const room = manager.create();
        const res = enter(room, p?.name, undefined);
        room.updateSettings(res.playerId, p?.settings ?? {});
        ack({ ok: true, ...res });
      } catch (e) { fail(ack, e); }
    });

    socket.on('room:join', (p, ack) => {
      try {
        const room = manager.get(p?.code);
        if (!room) throw new GameError('Salon introuvable. Vérifie le code.');
        ack({ ok: true, ...enter(room, p?.name, p?.token) });
      } catch (e) { fail(ack, e); }
    });

    socket.on('room:leave', () => {
      const { code, playerId } = socket.data;
      if (code && playerId) {
        socket.leave(code);
        socket.leave(playerChannel(code, playerId));
        manager.get(code)?.leave(playerId);
      }
      socket.data = {};
    });

    socket.on('room:settings', (p) => withRoom((room, pid) => room.updateSettings(pid, p ?? {})));
    socket.on('room:kick', (p) => withRoom((room, pid) => room.kick(pid, String(p?.playerId))));
    socket.on('game:start', (ack) => {
      const { code, playerId } = socket.data;
      const room = code ? manager.get(code) : undefined;
      try {
        if (!room || !playerId) throw new GameError('Salon introuvable.');
        room.start(playerId);
        ack?.({ ok: true });
      } catch (e) { fail(ack, e); }
    });
    socket.on('game:skip', () => withRoom((room, pid) => room.skip(pid)));
    socket.on('game:restart', () => withRoom((room, pid) => room.restart(pid)));
    socket.on('proposal:draft', (p) => withRoom((room, pid) => room.saveDraft(pid, p?.text)));
    socket.on('proposal:submit', (p, ack) => {
      const { code, playerId } = socket.data;
      const room = code ? manager.get(code) : undefined;
      try {
        if (!room || !playerId) throw new GameError('Salon introuvable.');
        room.submit(playerId, p?.text);
        ack?.({ ok: true });
      } catch (e) { fail(ack, e); }
    });
    socket.on('ranking:move', (p) => withRoom((room, pid) => room.move(pid, String(p?.cardId), Number(p?.toIndex))));
    socket.on('ranking:drag', (p) => withRoom((room, pid) => room.setDragging(pid, p?.cardId ? String(p.cardId) : null)));
    socket.on('ranking:agree', (p) => withRoom((room, pid) => room.agree(pid, !!p?.agree)));
    socket.on('round:ready', () => withRoom((room, pid) => room.setReady(pid)));
    socket.on('chat:send', (p) => withRoom((room, pid) => room.sendChat(pid, p?.text)));

    socket.on('disconnect', () => leaveCurrent());
  });

  return manager;
}

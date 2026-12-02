import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, PrivateState, PublicRoomState, ServerToClientEvents } from '../../shared/types.ts';
import { attachGame } from './socket.ts';

type C = Socket<ServerToClientEvents, ClientToServerEvents>;

describe('Socket.IO — intégration multijoueur', () => {
  let url = '';
  let io: Server;
  const clients: C[] = [];

  before(async () => {
    const http = createServer();
    io = new Server(http);
    attachGame(io);
    await new Promise<void>((r) => http.listen(0, r));
    url = `http://localhost:${(http.address() as AddressInfo).port}`;
  });
  after(() => {
    clients.forEach((c) => c.disconnect());
    io.close();
  });

  const client = () => {
    const c: C = connect(url, { transports: ['websocket'], forceNew: true });
    clients.push(c);
    const seen = { states: [] as PublicRoomState[], privates: [] as PrivateState[], raw: [] as string[] };
    c.onAny((_ev, payload) => seen.raw.push(JSON.stringify(payload)));
    c.on('room:state', (s) => seen.states.push(s));
    c.on('player:private', (s) => seen.privates.push(s));
    return { c, seen };
  };
  const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));

  it('crée, rejoint, joue une manche et ne divulgue jamais les notes des autres', async () => {
    const host = client();
    const created = await host.c.emitWithAck('room:create', { name: 'Hôte', settings: { rounds: 3, writingTime: 0 } });
    assert.ok(created.ok);
    const code = created.code;

    const p2 = client();
    const p3 = client();
    const bad = await p2.c.emitWithAck('room:join', { code: 'ZZZZZ', name: 'X' });
    assert.equal(bad.ok, false);
    const j2 = await p2.c.emitWithAck('room:join', { code: code.toLowerCase(), name: 'Deux' });
    const j3 = await p3.c.emitWithAck('room:join', { code, name: 'Trois' });
    assert.ok(j2.ok && j3.ok);

    const start = await host.c.emitWithAck('game:start');
    assert.ok(start.ok);
    await wait();

    const players = [host, p2, p3];
    const notes = players.map((p) => p.seen.privates.at(-1)!.note!);
    assert.ok(notes.every((n) => typeof n === 'number'));

    // Chaque client ne doit avoir reçu que sa propre note avant la révélation
    players.forEach((p, i) => {
      for (const [j, n] of notes.entries()) {
        if (i === j) continue;
        const leaked = p.seen.privates.some((s) => s.note === n);
        assert.equal(leaked, false, `le joueur ${i} a reçu la note du joueur ${j}`);
      }
      assert.ok(p.seen.states.every((s) => !JSON.stringify(s).includes('"note"')));
    });

    const texts = ['Une souris', 'Un chat', 'Un éléphant'];
    for (const [i, p] of players.entries()) {
      const r = await p.c.emitWithAck('proposal:submit', { text: texts[i] });
      assert.ok(r.ok, JSON.stringify(r));
    }
    await wait();
    const ranking = host.seen.states.at(-1)!;
    assert.equal(ranking.phase, 'ranking');
    assert.equal(ranking.round!.cards.length, 3);

    // Classement correct calculé à partir des notes connues du test
    const byAuthor = new Map(ranking.round!.cards.map((c) => [c.authorId, c.id]));
    const ids = [created.playerId, j2.ok && j2.playerId, j3.ok && j3.playerId] as string[];
    const correct = ids.map((pid, i) => ({ id: byAuthor.get(pid)!, note: notes[i] })).sort((a, b) => a.note - b.note);
    for (const [i, c] of correct.entries()) host.c.emit('ranking:move', { cardId: c.id, toIndex: i });
    await wait();
    players.forEach((p) => p.c.emit('ranking:agree', { agree: true }));
    await wait();

    const reveal = p3.seen.states.at(-1)!;
    assert.equal(reveal.phase, 'reveal');
    assert.equal(reveal.round!.result!.perfect, true);
    assert.equal(reveal.round!.result!.percent, 100);
  });
});

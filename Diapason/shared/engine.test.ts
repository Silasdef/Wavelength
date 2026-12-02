import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TEAM_KEY } from './constants.ts';
import { applyAction, createGame, onConnectionChange, type EngineContext } from './engine.ts';
import { addPlayer } from './players.ts';
import { pointsForDistance, rankPlayers } from './scoring.ts';
import { THEMES } from './themes/index.ts';
import type { GameState } from './types.ts';
import { viewFor } from './view.ts';

const ctx: EngineContext = { random: () => 0 }; // premier joueur = donneur, cible = TARGET_MIN

function setup(mode: 'local' | 'online', names = ['A', 'B', 'C'], guessMode: 'individual' | 'team' = 'individual') {
  let s = createGame(mode);
  for (const n of names) addPlayer(s, n, n);
  s = applyAction(s, { type: 'updateSettings', settings: { roundsPerPlayer: 1, guessMode } }, 'A', ctx);
  return applyAction(s, { type: 'startGame' }, 'A', ctx);
}

describe('scoring', () => {
  it('attribue les points selon la distance', () => {
    assert.equal(pointsForDistance(0), 4);
    assert.equal(pointsForDistance(2.5), 4);
    assert.equal(pointsForDistance(2.6), 3);
    assert.equal(pointsForDistance(7.5), 3);
    assert.equal(pointsForDistance(12.5), 2);
    assert.equal(pointsForDistance(12.6), 0);
  });
  it('classe avec égalités', () => {
    const r = rankPlayers([
      { id: '1', name: 'a', color: '', score: 5, connected: true },
      { id: '2', name: 'b', color: '', score: 9, connected: true },
      { id: '3', name: 'c', color: '', score: 5, connected: true },
    ]);
    assert.deepEqual(r.map((p) => p.rank), [1, 2, 2]);
  });
});

describe('themes', () => {
  it('ont des identifiants uniques et une banque fournie', () => {
    assert.ok(THEMES.length >= 200);
    assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length);
  });
});

describe('engine', () => {
  it('enchaîne une manche complète en mode individuel', () => {
    let s = setup('online');
    assert.equal(s.phase, 'prep');
    assert.equal(s.totalRounds, 3);
    const round = s.round!;
    assert.equal(round.psychicId, 'A');
    assert.deepEqual(round.guesserIds, ['B', 'C']);

    assert.throws(() => applyAction(s, { type: 'beginClue' }, 'B', ctx));
    s = applyAction(s, { type: 'beginClue' }, 'A', ctx);
    s = applyAction(s, { type: 'submitClue', clue: '  Un indice  ' }, 'A', ctx);
    assert.equal(s.phase, 'guess');
    assert.equal(s.round!.clue, 'Un indice');

    const target = s.round!.target!;
    s = applyAction(s, { type: 'lockGuess', value: target + 1 }, 'B', ctx);
    assert.equal(s.phase, 'guess');
    s = applyAction(s, { type: 'lockGuess', value: target + 50 }, 'C', ctx);
    assert.equal(s.phase, 'reveal');
    const score = Object.fromEntries(s.players.map((p) => [p.id, p.score]));
    assert.deepEqual(score, { A: 2, B: 4, C: 0 });

    s = applyAction(s, { type: 'nextRound' }, 'A', ctx);
    assert.equal(s.round!.psychicId, 'B');
    assert.equal(s.round!.number, 2);
  });

  it('mode équipe : aiguille commune, points partagés', () => {
    let s = setup('local', ['A', 'B', 'C'], 'team');
    s = applyAction(s, { type: 'beginClue' }, 'A', ctx);
    s = applyAction(s, { type: 'submitClue', clue: 'x' }, 'A', ctx);
    s = applyAction(s, { type: 'moveNeedle', value: s.round!.target! + 5 }, 'B', ctx);
    assert.equal(s.round!.guesses[TEAM_KEY]!.value, s.round!.target! + 5);
    s = applyAction(s, { type: 'lockGuess' }, 'C', ctx);
    assert.equal(s.phase, 'reveal');
    assert.deepEqual(s.players.map((p) => p.score), [3, 3, 3]);
  });

  it('termine la partie après le nombre de manches prévu', () => {
    let s: GameState = setup('local', ['A', 'B']);
    for (let i = 0; i < 2; i++) {
      const psychic = s.round!.psychicId;
      const guesser = s.round!.guesserIds[0]!;
      s = applyAction(s, { type: 'beginClue' }, psychic, ctx);
      s = applyAction(s, { type: 'submitClue', clue: 'x' }, psychic, ctx);
      s = applyAction(s, { type: 'lockGuess', value: 50 }, guesser, ctx);
      s = applyAction(s, { type: 'nextRound' }, 'A', ctx);
    }
    assert.equal(s.phase, 'end');
    assert.equal(s.history.length, 2);
  });

  it('révèle si le dernier devineur attendu se déconnecte', () => {
    let s = setup('online');
    s = applyAction(s, { type: 'beginClue' }, 'A', ctx);
    s = applyAction(s, { type: 'submitClue', clue: 'x' }, 'A', ctx);
    s = applyAction(s, { type: 'lockGuess', value: 10 }, 'B', ctx);
    s = onConnectionChange(s, 'C', false);
    assert.equal(s.phase, 'reveal');
  });

  it('transfère l’hôte quand il se déconnecte', () => {
    let s = setup('online');
    s = onConnectionChange(s, 'A', false);
    assert.equal(s.hostId, 'B');
  });

  it('masque la cible et les réponses des autres', () => {
    let s = setup('online');
    s = applyAction(s, { type: 'beginClue' }, 'A', ctx);
    s = applyAction(s, { type: 'submitClue', clue: 'x' }, 'A', ctx);
    s = applyAction(s, { type: 'moveNeedle', value: 80 }, 'B', ctx);
    const forC = viewFor(s, 'C');
    assert.equal(forC.round!.target, null);
    assert.equal(forC.round!.guesses.B!.value, null);
    assert.equal(viewFor(s, 'B').round!.guesses.B!.value, 80);
    assert.notEqual(viewFor(s, 'A').round!.target, null);
  });
});

describe('expulsion', () => {
  it('retire un devineur et révèle si plus personne n’est attendu', () => {
    let s = setup('online');
    s = applyAction(s, { type: 'beginClue' }, 'A', ctx);
    s = applyAction(s, { type: 'submitClue', clue: 'x' }, 'A', ctx);
    s = applyAction(s, { type: 'lockGuess', value: 50 }, 'B', ctx);
    assert.throws(() => applyAction(s, { type: 'kickPlayer', playerId: 'C' }, 'B', ctx), /hôte/);
    s = applyAction(s, { type: 'kickPlayer', playerId: 'C' }, 'A', ctx);
    assert.deepEqual(s.players.map((p) => p.id), ['A', 'B']);
    assert.equal(s.phase, 'reveal');
  });

  it('annule la manche si le donneur d’indice est expulsé', () => {
    let s = setup('online', ['A', 'B', 'C', 'D']); // manche 1 : donneur A, hôte A
    // A se déconnecte puis revient : l'hôte est passé à B, qui peut expulser A.
    s = onConnectionChange(s, 'A', false);
    s = onConnectionChange(s, 'A', true);
    assert.equal(s.hostId, 'B');
    s = applyAction(s, { type: 'kickPlayer', playerId: 'A' }, 'B', ctx);
    assert.equal(s.phase, 'prep');
    assert.equal(s.round!.number, 1, 'la manche annulée ne compte pas');
    assert.equal(s.round!.psychicId, 'B');
    assert.deepEqual(s.round!.guesserIds, ['C', 'D']);
    assert.ok(!s.players.some((p) => p.id === 'A'));
  });

  it('interdit de s’expulser soi-même', () => {
    const s = setup('online');
    assert.throws(() => applyAction(s, { type: 'kickPlayer', playerId: 'A' }, 'A', ctx));
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateNotes } from './notes.ts';
import { Room } from './Room.ts';
import { scoreRanking } from './scoring.ts';
import { frenchNumber, validateProposal } from './validation.ts';

describe('generateNotes', () => {
  it('produit des notes distinctes, dans [0,100], bien espacées', () => {
    for (let n = 2; n <= 10; n++) {
      for (let k = 0; k < 200; k++) {
        const notes = generateNotes(n);
        assert.equal(notes.length, n);
        assert.equal(new Set(notes).size, n);
        const sorted = [...notes].sort((a, b) => a - b);
        assert.ok(sorted[0] >= 0 && sorted[n - 1] <= 100);
        for (let i = 1; i < n; i++) assert.ok(sorted[i] - sorted[i - 1] >= 2, `écart trop faible: ${sorted}`);
      }
    }
  });
});

describe('scoreRanking', () => {
  const cards = [
    { id: 'a', text: 'A', authorId: 'p1', note: 15 },
    { id: 'b', text: 'B', authorId: 'p2', note: 85 },
    { id: 'c', text: 'C', authorId: 'p3', note: 45 },
    { id: 'd', text: 'D', authorId: 'p4', note: 65 },
  ];

  it('classement parfait = score maximal', () => {
    const r = scoreRanking(cards, ['a', 'c', 'd', 'b']);
    assert.equal(r.perfect, true);
    assert.equal(r.teamScore, r.maxScore);
    assert.equal(r.percent, 100);
    assert.deepEqual(r.combos, [{ start: 0, length: 4, bonus: 150 }]);
  });

  it('erreurs de positionnement et combos partiels', () => {
    const r = scoreRanking(cards, ['a', 'c', 'b', 'd']); // b et d inversées
    assert.equal(r.perfect, false);
    assert.deepEqual(r.cards.map((c) => c.distance), [0, 0, 1, 1]);
    assert.equal(r.basePoints, 300);
    assert.equal(r.comboBonus, 50);
    assert.equal(r.playerPoints.p1, 125);
    assert.equal(r.playerPoints.p2, 50);
  });

  it('refuse un classement incomplet', () => {
    assert.throws(() => scoreRanking(cards, ['a', 'b', 'c']));
    assert.throws(() => scoreRanking(cards, ['a', 'a', 'c', 'd']));
  });
});

describe('validateProposal', () => {
  it('interdit la note en chiffres ou en lettres', () => {
    assert.ok(validateProposal('Mon 45 préféré', 45).error);
    assert.ok(validateProposal('quarante-cinq fois', 45).error);
    assert.ok(validateProposal('genre 30/100', 45).error);
    assert.equal(validateProposal('Rater son avion', 45).error, null);
    assert.equal(validateProposal('Les 7 nains', 45).error, null);
    assert.ok(validateProposal('   ', 45).error);
  });
  it('écrit les nombres en français', () => {
    assert.equal(frenchNumber(71), 'soixante et onze');
    assert.equal(frenchNumber(80), 'quatre vingts');
    assert.equal(frenchNumber(99), 'quatre vingt dix neuf');
    assert.equal(frenchNumber(21), 'vingt et un');
  });
});

describe('Room — partie complète', () => {
  const setup = () => {
    const room = new Room('TEST', { graceMs: 20 });
    const a = room.join('Alice', 's1').playerId;
    const b = room.join('Bob', 's2').playerId;
    const c = room.join('Chloé', 's3').playerId;
    return { room, a, b, c };
  };

  it('enchaîne écriture → classement → révélation → manche suivante', () => {
    const { room, a, b, c } = setup();
    room.updateSettings(a, { rounds: 3, writingTime: 0 });
    assert.throws(() => room.start(b), /hôte/);
    room.start(a);
    assert.equal(room.phase, 'writing');

    const pub = room.publicState();
    assert.equal(JSON.stringify(pub).includes('"note"'), false, 'aucune note dans l’état public');
    const notes = [a, b, c].map((p) => room.privateState(p).note!);
    assert.equal(new Set(notes).size, 3);

    room.submit(a, 'Perdre ses lunettes');
    assert.throws(() => room.submit(a, 'autre chose'), /déjà validée/);
    assert.equal(room.publicState().round!.cards.length, 0, 'propositions cachées pendant l’écriture');
    room.submit(b, 'Rater son avion');
    room.submit(c, 'Se faire voler');
    assert.equal(room.phase, 'ranking');

    const order = room.publicState().round!.order;
    room.move(a, order[0], 2);
    room.agree(a, true);
    room.agree(b, true);
    const current = room.publicState().round!.order;
    room.move(c, current[2], 0); // un déplacement annule les accords
    assert.equal(room.publicState().players.some((p) => p.agreed), false);
    for (const p of [a, b, c]) room.agree(p, true);
    assert.equal(room.phase, 'reveal');
    const result = room.publicState().round!.result!;
    assert.equal(result.cards.length, 3);
    assert.ok(result.cards.every((c) => typeof c.note === 'number'));

    for (const p of [a, b, c]) room.setReady(p);
    assert.equal(room.phase, 'writing');
    assert.equal(room.publicState().round!.number, 2);
  });

  it('un joueur déconnecté sans proposition est retiré de la manche après le délai de grâce', async () => {
    const { room, a, b, c } = setup();
    room.updateSettings(a, { writingTime: 0 });
    room.start(a);
    room.submit(a, 'Un truc');
    room.submit(b, 'Un autre truc');
    room.disconnect(c, 's3');
    assert.equal(room.phase, 'writing');
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(room.phase, 'ranking');
    assert.equal(room.publicState().round!.cards.length, 2);
    // Pendant le classement, seul l'accord des connectés est requis
    room.agree(a, true);
    room.agree(b, true);
    assert.equal(room.phase, 'reveal');
  });

  it('un joueur reconnecté retrouve sa note grâce à son jeton', () => {
    const room = new Room('TEST', { graceMs: 1000 });
    const a = room.join('Alice', 's1');
    room.join('Bob', 's2');
    room.join('Chloé', 's3');
    room.updateSettings(a.playerId, { writingTime: 0 });
    room.start(a.playerId);
    const note = room.privateState(a.playerId).note;
    room.disconnect(a.playerId, 's1');
    const again = room.join('peu importe', 's9', a.token);
    assert.equal(again.playerId, a.playerId);
    assert.equal(room.privateState(a.playerId).note, note);
    room.dispose();
  });

  it('fin de partie puis « Rejouer » renvoie au salon et notifie les clients', () => {
    let updates = 0;
    const room = new Room('TEST', { graceMs: 1000, onUpdate: () => updates++ });
    const ids = ['A', 'B', 'C'].map((n, i) => room.join(n, `s${i}`).playerId);
    room.updateSettings(ids[0], { rounds: 3, writingTime: 0 });
    room.start(ids[0]);
    for (let r = 0; r < 3; r++) {
      ids.forEach((p, i) => room.submit(p, `Proposition ${'xyz'[i]} ${'abc'[r]}`));
      ids.forEach((p) => room.agree(p, true));
      ids.forEach((p) => room.setReady(p));
    }
    assert.equal(room.phase, 'ended');
    assert.equal(room.publicState().history.length, 3);
    const before = updates;
    room.restart(ids[0]);
    assert.equal(room.phase, 'lobby');
    assert.ok(updates > before, 'le retour au salon doit être diffusé');
    room.dispose();
  });

  it('le départ de l’hôte transfère le rôle', () => {
    const { room, a, b } = setup();
    room.leave(a);
    assert.equal(room.hostId, b);
    room.dispose();
  });

  it('le temps imparti soumet le brouillon ou retire le joueur', async () => {
    const { room, a, b, c } = setup();
    room.start(a);
    room.saveDraft(a, 'Mon brouillon');
    room.saveDraft(b, 'Brouillon de Bob');
    // On simule l'expiration du chrono via le passage forcé de l'hôte
    room.skip(a);
    assert.equal(room.phase, 'ranking');
    const cards = room.publicState().round!.cards;
    assert.deepEqual(cards.map((x) => x.authorId).sort(), [a, b].sort());
    assert.equal(room.publicState().players.find((p) => p.id === c)!.inRound, false);
    room.dispose();
  });
});

import { SCORING } from '../../shared/constants.ts';
import type { CardResult, RoundResult } from '../../shared/types.ts';

export interface ScoredCardInput {
  id: string;
  text: string;
  authorId: string;
  note: number;
}

export function pointsForDistance(distance: number): number {
  if (distance === 0) return SCORING.exact;
  if (distance === 1) return SCORING.offByOne;
  if (distance === 2) return SCORING.offByTwo;
  return 0;
}

/**
 * Évalue le classement proposé par le groupe.
 * - Chaque carte rapporte des points selon son écart à sa position réelle.
 * - Une série de N cartes consécutives à la bonne place (N ≥ 2) rapporte
 *   un bonus de (N - 1) × comboPerCard.
 * - Un classement parfait rapporte un bonus supplémentaire.
 * - Individuellement, chaque auteur gagne les points de sa carte (= à quel point
 *   sa proposition était claire) + un petit bonus si elle fait partie d'une série.
 */
export function scoreRanking(cards: ScoredCardInput[], order: string[]): RoundResult {
  const byId = new Map(cards.map((c) => [c.id, c]));
  if (order.length !== cards.length || order.some((id) => !byId.has(id)) || new Set(order).size !== order.length) {
    throw new Error('Classement invalide');
  }

  const trueOrder = [...cards].sort((a, b) => a.note - b.note).map((c) => c.id);
  const trueIndex = new Map(trueOrder.map((id, i) => [id, i]));

  const results: CardResult[] = order.map((id, placedIndex) => {
    const card = byId.get(id)!;
    const t = trueIndex.get(id)!;
    const distance = Math.abs(placedIndex - t);
    return {
      id: card.id,
      text: card.text,
      authorId: card.authorId,
      note: card.note,
      placedIndex,
      trueIndex: t,
      distance,
      points: pointsForDistance(distance),
      inCombo: false,
    };
  });

  const combos: RoundResult['combos'] = [];
  let i = 0;
  while (i < results.length) {
    if (results[i].distance !== 0) { i++; continue; }
    let j = i;
    while (j + 1 < results.length && results[j + 1].distance === 0) j++;
    const length = j - i + 1;
    if (length >= 2) {
      combos.push({ start: i, length, bonus: (length - 1) * SCORING.comboPerCard });
      for (let k = i; k <= j; k++) results[k].inCombo = true;
    }
    i = j + 1;
  }

  const n = results.length;
  const basePoints = results.reduce((s, c) => s + c.points, 0);
  const comboBonus = combos.reduce((s, c) => s + c.bonus, 0);
  const perfect = results.every((c) => c.distance === 0);
  const perfectBonus = perfect ? SCORING.perfect : 0;
  const teamScore = basePoints + comboBonus + perfectBonus;
  const maxScore = n * SCORING.exact + Math.max(0, n - 1) * SCORING.comboPerCard + SCORING.perfect;

  const playerPoints: Record<string, number> = {};
  for (const c of results) {
    playerPoints[c.authorId] = (playerPoints[c.authorId] ?? 0) + c.points + (c.inCombo ? SCORING.comboIndividual : 0);
  }

  return {
    cards: results,
    combos,
    basePoints,
    comboBonus,
    perfectBonus,
    teamScore,
    maxScore,
    percent: maxScore ? Math.round((teamScore / maxScore) * 100) : 0,
    perfect,
    playerPoints,
  };
}

/**
 * Système de score basé sur la précision.
 *
 * La zone cible est composée de bandes concentriques autour de la position secrète :
 *   [ 2 | 3 | 4 | 3 | 2 ]
 * `halfWidth` est la distance maximale (en %) entre l'aiguille et la cible pour obtenir les points.
 */
import { TEAM_KEY } from './constants.ts';
import type { GuessMode, GuessResult, Player, Round, RoundResult } from './types.ts';

export interface ScoreBand {
  points: number;
  halfWidth: number;
  label: string;
}

export const SCORE_BANDS: readonly ScoreBand[] = [
  { points: 4, halfWidth: 2.5, label: 'En plein dans le mille !' },
  { points: 3, halfWidth: 7.5, label: 'Très proche !' },
  { points: 2, halfWidth: 12.5, label: 'Pas loin' },
];

export const MAX_POINTS = SCORE_BANDS[0]!.points;

export function roundTo(value: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.min(100, Math.max(0, value));
}

export function distanceBetween(a: number, b: number): number {
  return roundTo(Math.abs(a - b), 1);
}

export function pointsForDistance(distance: number): number {
  for (const band of SCORE_BANDS) {
    if (distance <= band.halfWidth) return band.points;
  }
  return 0;
}

export function labelForPoints(points: number): string {
  return SCORE_BANDS.find((b) => b.points === points)?.label ?? 'Raté…';
}

/** Calcule le résultat d'une manche dont toutes les réponses sont connues. */
export function scoreRound(round: Round, guessMode: GuessMode): RoundResult {
  if (round.target === null) throw new Error('Cible inconnue : impossible de calculer le score.');
  const target = round.target;

  const guesses: GuessResult[] = [];
  for (const [key, guess] of Object.entries(round.guesses)) {
    if (!guess.locked || guess.value === null) continue;
    const distance = distanceBetween(guess.value, target);
    guesses.push({ key, value: guess.value, distance, points: pointsForDistance(distance) });
  }
  guesses.sort((a, b) => a.distance - b.distance);

  const pointsByPlayer: Record<string, number> = {};
  let psychicPoints = 0;

  if (guessMode === 'team') {
    const team = guesses.find((g) => g.key === TEAM_KEY);
    const pts = team?.points ?? 0;
    for (const id of round.guesserIds) pointsByPlayer[id] = pts;
    psychicPoints = pts;
  } else {
    for (const g of guesses) pointsByPlayer[g.key] = g.points;
    // Le donneur d'indice marque la moyenne (arrondie) des points de ses devineurs.
    psychicPoints = guesses.length
      ? Math.round(guesses.reduce((sum, g) => sum + g.points, 0) / guesses.length)
      : 0;
  }
  pointsByPlayer[round.psychicId] = psychicPoints;

  return { guesses, psychicPoints, pointsByPlayer };
}

export interface RankedPlayer extends Player {
  rank: number;
}

/** Classement avec gestion des égalités (1, 2, 2, 4…). */
export function rankPlayers(players: Player[]): RankedPlayer[] {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  let previousScore: number | null = null;
  let previousRank = 0;
  return sorted.map((p, i) => {
    const rank = p.score === previousScore ? previousRank : i + 1;
    previousScore = p.score;
    previousRank = rank;
    return { ...p, rank };
  });
}

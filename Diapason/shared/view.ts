/**
 * Vue d'un joueur sur l'état de la partie (mode en ligne).
 * Le serveur ne divulgue jamais la cible aux devineurs avant la révélation,
 * ni les réponses individuelles des autres joueurs avant qu'elles soient révélées.
 */
import { TEAM_KEY } from './constants.ts';
import type { GameState } from './types.ts';

const SECRET_PHASES = new Set<GameState['phase']>(['prep', 'clue', 'guess']);

export function viewFor(state: GameState, viewerId: string): GameState {
  const round = state.round;
  if (!round || !SECRET_PHASES.has(state.phase)) return state;

  const isPsychic = round.psychicId === viewerId;
  const guesses = Object.fromEntries(
    Object.entries(round.guesses).map(([key, guess]) => {
      const visible = key === TEAM_KEY || key === viewerId || isPsychic;
      return [key, visible ? guess : { ...guess, value: null }];
    }),
  );

  return {
    ...state,
    round: { ...round, target: isPsychic ? round.target : null, guesses },
  };
}

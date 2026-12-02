/**
 * Détermine ce que l'écran doit afficher selon la phase, le mode et le joueur qui regarde.
 *
 * En local, l'appareil est partagé : des écrans de passation (« cover ») s'intercalent
 * pour que seul le bon joueur voie les informations secrètes.
 */
import { pendingGuessers, roleOf } from '../../shared/engine.ts';
import { getPlayer } from '../../shared/players.ts';
import type { GameState, Player } from '../../shared/types.ts';

export type Stage =
  | { kind: 'intro' }
  | { kind: 'cover'; ackKey: string; player?: Player; eyebrow: string; title: string; text: string; action: string }
  | { kind: 'clue' }
  | { kind: 'clue-wait' }
  | { kind: 'guess'; actorId: string }
  | { kind: 'watch' }
  | { kind: 'reveal' };

export function computeStage(state: GameState, viewerId: string | null, ack: string | null): Stage {
  const round = state.round;
  if (!round) return { kind: 'intro' };
  const n = round.number;
  const psychic = getPlayer(state, round.psychicId);
  const team = state.settings.guessMode === 'team';

  if (state.phase === 'prep') return { kind: 'intro' };
  if (state.phase === 'reveal' || state.phase === 'end') return { kind: 'reveal' };

  // ── En ligne : chaque joueur a son propre écran ──
  if (state.mode === 'online') {
    const role = roleOf(state, viewerId);
    if (state.phase === 'clue') return role === 'psychic' ? { kind: 'clue' } : { kind: 'clue-wait' };
    return role === 'guesser' && viewerId ? { kind: 'guess', actorId: viewerId } : { kind: 'watch' };
  }

  // ── En local : écrans de passation ──
  if (state.phase === 'clue') {
    const key = `clue:${n}`;
    if (ack === key) return { kind: 'clue' };
    return {
      kind: 'cover',
      ackKey: key,
      player: psychic,
      eyebrow: 'Écran secret',
      title: `Réservé à ${psychic?.name ?? 'au donneur d’indice'}`,
      text: 'Les autres joueurs détournent le regard : la cible va s’afficher.',
      action: `Je suis ${psychic?.name ?? 'le donneur d’indice'}`,
    };
  }

  // phase === 'guess'
  if (team) {
    const key = `guess:${n}:team`;
    const actorId = round.guesserIds[0] ?? round.psychicId;
    if (ack === key) return { kind: 'guess', actorId };
    return {
      kind: 'cover',
      ackKey: key,
      eyebrow: 'Indice prêt',
      title: 'Aux devineurs de jouer !',
      text: `${psychic?.name ?? 'Le donneur d’indice'}, la cible est maintenant cachée : passe l’appareil aux devineurs.`,
      action: 'Afficher l’indice',
    };
  }

  const current = pendingGuessers(state)[0];
  if (!current) return { kind: 'watch' };
  const key = `guess:${n}:${current}`;
  if (ack === key) return { kind: 'guess', actorId: current };
  const player = getPlayer(state, current);
  const done = round.guesserIds.length - pendingGuessers(state).length;
  return {
    kind: 'cover',
    ackKey: key,
    player,
    eyebrow: `Réponse ${done + 1} sur ${round.guesserIds.length}`,
    title: `Au tour de ${player?.name ?? '?'}`,
    text: done === 0
      ? 'La cible est cachée. Passe l’appareil : chacun place son aiguille sans voir celles des autres.'
      : 'Passe l’appareil. Les autres ne regardent pas l’écran pendant qu’on place son aiguille.',
    action: `Je suis ${player?.name ?? 'prêt'}`,
  };
}

export function stageKey(state: GameState, stage: Stage): string {
  const n = state.round?.number ?? 0;
  switch (stage.kind) {
    case 'cover':
      return `${n}:cover:${stage.ackKey}`;
    case 'guess':
      return `${n}:guess:${stage.actorId}`;
    default:
      return `${n}:${stage.kind}`;
  }
}

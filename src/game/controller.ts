import type { GameAction, GameState } from '../../shared/types.ts';

export type ConnectionStatus = 'connecting' | 'online' | 'offline';

/**
 * Abstraction commune aux modes local et en ligne :
 * l'écran de jeu ne sait pas d'où vient l'état ni où partent les actions.
 */
export interface GameController {
  mode: 'local' | 'online';
  state: GameState;
  /** Joueur qui regarde l'écran (en ligne). `null` en local : l'appareil est partagé. */
  viewerId: string | null;
  /** En local, `actorId` désigne le joueur qui agit. En ligne, il est ignoré (identité du socket). */
  dispatch: (action: GameAction, actorId?: string) => void;
  roomCode?: string;
  connection?: ConnectionStatus;
  quit: () => void;
}

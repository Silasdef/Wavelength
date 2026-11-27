import { useCallback, useEffect, useRef, useState } from 'react';
import { applyAction, createGame } from '../../shared/engine.ts';
import { GameError } from '../../shared/errors.ts';
import { addPlayer } from '../../shared/players.ts';
import type { GameAction, GameState, Settings } from '../../shared/types.ts';
import { randomId } from '../lib/id.ts';
import { KEYS, local } from '../lib/storage.ts';
import { toast } from '../components/Toast.tsx';

export function loadSavedLocalGame(): GameState | null {
  const saved = local.get<GameState>(KEYS.localGame);
  return saved && saved.mode === 'local' && saved.phase !== 'lobby' ? saved : null;
}

export function clearSavedLocalGame(): void {
  local.set(KEYS.localGame, null);
}

/** Crée une partie locale prête à jouer. */
export function createLocalGame(names: string[], settings: Settings): GameState {
  let state = createGame('local', settings);
  for (const name of names) addPlayer(state, randomId(), name);
  state = applyAction(state, { type: 'startGame' }, state.hostId ?? '');
  return state;
}

/** Partie locale : le moteur tourne dans le navigateur et l'état est sauvegardé à chaque action. */
export function useLocalGame(initial: GameState) {
  const [state, setState] = useState(initial);
  const [gameId, setGameId] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    local.set(KEYS.localGame, state);
  }, [state]);

  const dispatch = useCallback((action: GameAction, actorId?: string) => {
    try {
      const current = stateRef.current;
      const next = applyAction(current, action, actorId ?? current.hostId ?? '');
      stateRef.current = next;
      setState(next);
    } catch (e) {
      toast(e instanceof GameError ? e.message : 'Une erreur est survenue.', 'error');
      if (!(e instanceof GameError)) console.error(e);
    }
  }, []);

  const reset = useCallback((next: GameState) => {
    stateRef.current = next;
    setState(next);
    setGameId((id) => id + 1);
  }, []);

  return { state, dispatch, reset, gameId };
}

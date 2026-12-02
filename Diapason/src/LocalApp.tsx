import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import type { GameState } from '../shared/types.ts';
import type { GameController } from './game/controller.ts';
import { clearSavedLocalGame, createLocalGame, useLocalGame } from './game/useLocalGame.ts';
import { EndScreen } from './screens/EndScreen.tsx';
import { GameScreen } from './screens/game/GameScreen.tsx';

export function LocalApp({ initial, onExit }: { initial: GameState; onExit: () => void }) {
  const { state, dispatch, reset, gameId } = useLocalGame(initial);
  const ended = state.phase === 'end';
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [ended, gameId]);
  const ctl: GameController = { mode: 'local', state, viewerId: null, dispatch, quit: onExit };

  return (
    <AnimatePresence mode="wait">
      {state.phase === 'end' ? (
        <motion.div key="end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <EndScreen
            ctl={ctl}
            onReplay={() => reset(createLocalGame(state.players.map((p) => p.name), state.settings))}
            onHome={() => {
              clearSavedLocalGame();
              onExit();
            }}
          />
        </motion.div>
      ) : (
        <motion.div key={`game-${gameId}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <GameScreen ctl={ctl} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

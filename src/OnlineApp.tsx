import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { roleOf } from '../shared/engine.ts';
import { Chat } from './components/Chat/Chat.tsx';
import type { GameController } from './game/controller.ts';
import { useChat } from './game/useChat.ts';
import { useOnlineGame } from './game/useOnlineGame.ts';
import { EndScreen } from './screens/EndScreen.tsx';
import { GameScreen } from './screens/game/GameScreen.tsx';
import { LobbyScreen } from './screens/LobbyScreen.tsx';
import { OnlineEntryScreen } from './screens/OnlineEntryScreen.tsx';

export function OnlineApp({ initialCode, onExit }: { initialCode?: string; onExit: () => void }) {
  const online = useOnlineGame();
  const chat = useChat();
  const { snapshot } = online;
  const phase = snapshot?.state.phase;
  useEffect(() => {
    if (phase === 'lobby' || phase === 'end') window.scrollTo({ top: 0 });
  }, [phase]);

  if (!snapshot) {
    if (online.resuming)
      return (
        <div className="screen center-screen">
          <p className="waiting-dots">Reconnexion au salon</p>
        </div>
      );
    return <OnlineEntryScreen status={online.status} initialCode={initialCode} onBack={onExit} onEnter={online.enter} />;
  }

  const quit = () => {
    online.leave();
    chat.clear();
    onExit();
  };
  const ctl: GameController = {
    mode: 'online',
    state: snapshot.state,
    viewerId: snapshot.youId,
    dispatch: (action) => online.dispatch(action),
    roomCode: snapshot.code,
    connection: online.status,
    quit,
  };
  const view = phase === 'lobby' ? 'lobby' : phase === 'end' ? 'end' : 'game';
  const isPsychicPlaying =
    roleOf(snapshot.state, snapshot.youId) === 'psychic' && (phase === 'clue' || phase === 'guess');

  return (
    <>
      <Chat
        messages={chat.messages}
        myId={snapshot.youId}
        onSend={chat.send}
        phase={phase}
        notice={isPsychicPlaying ? 'Tu donnes l’indice : ne dévoile rien dans le chat 🤐' : null}
      />
      <AnimatePresence mode="wait">
        <motion.div
          key={view}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          {view === 'lobby' && <LobbyScreen ctl={ctl} />}
          {view === 'game' && <GameScreen ctl={ctl} />}
          {view === 'end' && (
            <EndScreen ctl={ctl} onReplay={() => ctl.dispatch({ type: 'backToLobby' })} onHome={quit} />
          )}
        </motion.div>
      </AnimatePresence>
    </>
  );
}

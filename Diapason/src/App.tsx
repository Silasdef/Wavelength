import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import type { GameState } from '../shared/types.ts';
import { Background } from './components/Background.tsx';
import { Toaster } from './components/Toast.tsx';
import { createLocalGame, loadSavedLocalGame } from './game/useLocalGame.ts';
import { hasOnlineSession } from './game/useOnlineGame.ts';
import { LocalApp } from './LocalApp.tsx';
import { OnlineApp } from './OnlineApp.tsx';
import { HomeScreen } from './screens/HomeScreen.tsx';
import { LocalSetupScreen } from './screens/LocalSetupScreen.tsx';
import { ModeScreen } from './screens/ModeScreen.tsx';

type Route =
  | { name: 'home' }
  | { name: 'mode' }
  | { name: 'local-setup' }
  | { name: 'local'; game: GameState }
  | { name: 'online'; code?: string };

function initialRoute(): Route {
  const code = new URLSearchParams(window.location.search).get('salon');
  if (code) {
    window.history.replaceState(null, '', window.location.pathname);
    return { name: 'online', code };
  }
  if (hasOnlineSession()) return { name: 'online' };
  return { name: 'home' };
}

export function App() {
  const [route, setRoute] = useState<Route>(initialRoute);
  const saved = route.name === 'home' ? loadSavedLocalGame() : null;
  const go = (r: Route) => setRoute(r);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route.name]);

  let screen: ReactNode;
  switch (route.name) {
    case 'home':
      screen = (
        <HomeScreen
          onPlay={() => go({ name: 'mode' })}
          onResume={saved ? () => go({ name: 'local', game: saved }) : undefined}
        />
      );
      break;
    case 'mode':
      screen = (
        <ModeScreen
          onBack={() => go({ name: 'home' })}
          onLocal={() => go({ name: 'local-setup' })}
          onOnline={() => go({ name: 'online' })}
        />
      );
      break;
    case 'local-setup':
      screen = (
        <LocalSetupScreen
          onBack={() => go({ name: 'mode' })}
          onStart={(names, settings) => go({ name: 'local', game: createLocalGame(names, settings) })}
        />
      );
      break;
    case 'local':
      screen = <LocalApp initial={route.game} onExit={() => go({ name: 'home' })} />;
      break;
    case 'online':
      screen = <OnlineApp initialCode={route.code} onExit={() => go({ name: 'home' })} />;
      break;
  }

  return (
    <>
      <Background />
      <AnimatePresence mode="wait">
        <motion.div
          key={route.name}
          className="route"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        >
          {screen}
        </motion.div>
      </AnimatePresence>
      <Toaster />
    </>
  );
}

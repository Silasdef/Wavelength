import { useEffect, useState, useSyncExternalStore } from 'react';
import { Chat, ConnectionBanner, Toasts } from './components/common.tsx';
import { actions, appPath, BASE, useStore } from './net/store.ts';
import { CreateRoom } from './screens/CreateRoom.tsx';
import { End } from './screens/End.tsx';
import { Home } from './screens/Home.tsx';
import { Lobby } from './screens/Lobby.tsx';
import { Ranking } from './screens/Ranking.tsx';
import { Reveal } from './screens/Reveal.tsx';
import { Assign, Spectate, Write } from './screens/Writing.tsx';

function usePath() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('popstate', cb);
      const push = history.pushState;
      history.pushState = function (...args) { push.apply(this, args); cb(); };
      return () => { window.removeEventListener('popstate', cb); history.pushState = push; };
    },
    () => appPath(),
  );
}

function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => matchMedia(query).matches,
  );
}

export function App() {
  const path = usePath();
  const room = useStore((s) => s.room);
  const me = useStore((s) => s.me);
  const session = useStore((s) => s.session);
  const status = useStore((s) => s.status);
  const [creating, setCreating] = useState(false);

  const linkedCode = path.match(/^\/r\/([A-Za-z0-9]+)/)?.[1]?.toUpperCase();
  const inGame = room && me && room.players.some((p) => p.id === me.playerId);

  useEffect(() => {
    if (inGame && path !== `/r/${room.code}`) history.replaceState(null, '', `${BASE}/r/${room.code}`);
  }, [inGame, path, room?.code]);
  useEffect(() => { if (inGame) setCreating(false); }, [inGame]);

  let content: React.ReactNode;
  if (inGame) {
    content = <Game />;
  } else if (session && status !== 'offline' && (!linkedCode || linkedCode === session.code)) {
    content = <div className="screen center loading"><span className="spinner" /> Connexion au salon {session.code}…</div>;
  } else if (creating) {
    content = <CreateRoom onBack={() => setCreating(false)} />;
  } else {
    content = <Home onCreate={() => setCreating(true)} initialCode={linkedCode} />;
  }

  return (
    <div className="app">
      <div className="bg-glow" aria-hidden />
      <ConnectionBanner />
      {content}
      <Toasts />
    </div>
  );
}

function Game() {
  const room = useStore((s) => s.room)!;
  const me = useStore((s) => s.me)!;
  const unread = useStore((s) => s.unread);
  const wide = useMedia('(min-width: 1100px)');
  const [chatOpen, setChatOpen] = useState(false);
  const [assignedRound, setAssignedRound] = useState(0);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const round = room.round;
  const meP = room.players.find((p) => p.id === me.playerId);

  let screen: React.ReactNode;
  let key: string = room.phase;
  switch (room.phase) {
    case 'lobby':
      screen = <Lobby room={room} meId={me.playerId} />;
      break;
    case 'writing':
      if (!meP?.inRound || me.note === null) {
        screen = <Spectate room={room} />;
        key = `spectate-${round!.number}`;
      } else if (!me.submitted && assignedRound !== round!.number) {
        screen = <Assign room={room} me={me} onContinue={() => setAssignedRound(round!.number)} />;
        key = `assign-${round!.number}`;
      } else {
        screen = <Write room={room} me={me} />;
        key = `write-${round!.number}`;
      }
      break;
    case 'ranking':
      screen = <Ranking room={room} me={me} />;
      key = `rank-${round!.number}`;
      break;
    case 'reveal':
      screen = <Reveal room={room} me={me} />;
      key = `reveal-${round!.number}`;
      break;
    case 'ended':
      screen = <End room={room} meId={me.playerId} />;
      break;
  }

  const teamPct = room.teamMax ? Math.round((room.teamScore / room.teamMax) * 100) : null;

  return (
    <div className={`game ${wide ? 'with-side' : ''}`}>
      <header className="topbar">
        <span className="logo">Score<span>Guess</span></span>
        <div className="topbar-info">
          <span className="pill" title="Code du salon">#{room.code}</span>
          {round && room.phase !== 'lobby' && room.phase !== 'ended' && <span className="pill">Manche {round.number}/{room.settings.rounds}</span>}
          {teamPct !== null && room.phase !== 'lobby' && <span className="pill pill-accent" title="Score de l'équipe">Équipe {teamPct}%</span>}
          {meP && room.phase !== 'lobby' && <span className="pill" title="Ton score">{meP.score} pts</span>}
        </div>
        {confirmLeave ? (
          <span className="row">
            <button className="btn btn-danger btn-sm" onClick={actions.leave}>Quitter</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setConfirmLeave(false)}>Annuler</button>
          </span>
        ) : (
          <button className="btn btn-ghost btn-sm" onClick={() => setConfirmLeave(true)}>Quitter</button>
        )}
      </header>

      <main className="game-main">
        <div key={key} className="screen-transition">{screen}</div>
      </main>

      {wide ? (
        <aside className="side"><h4>Discussion</h4><Chat /></aside>
      ) : (
        <>
          <button className="chat-fab" onClick={() => setChatOpen(true)} aria-label="Ouvrir la discussion">
            💬{unread > 0 && <span className="badge">{unread}</span>}
          </button>
          {chatOpen && (
            <div className="sheet-backdrop" onClick={() => setChatOpen(false)}>
              <div className="sheet" onClick={(e) => e.stopPropagation()}>
                <div className="sheet-head"><h4>Discussion</h4><button className="btn btn-ghost btn-sm" onClick={() => setChatOpen(false)}>Fermer</button></div>
                <Chat />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { isLocalhost, resolveShareOrigin } from '../lib/shareOrigin.ts';
import { MAX_PLAYERS, MIN_PLAYERS } from '../../shared/constants.ts';
import { connectedPlayers } from '../../shared/players.ts';
import { Avatar } from '../components/Avatar.tsx';
import { Button } from '../components/Button.tsx';
import { SettingsForm } from '../components/SettingsForm.tsx';
import { toast } from '../components/Toast.tsx';
import type { GameController } from '../game/controller.ts';
import { confirmKick } from './game/GameScreen.tsx';
import { ConnectionBadge } from './OnlineEntryScreen.tsx';
import { ScreenHeader } from './ScreenHeader.tsx';

async function copy(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message, 'success');
  } catch {
    toast(text);
  }
}

export function LobbyScreen({ ctl }: { ctl: GameController }) {
  const { state, viewerId, roomCode = '' } = ctl;
  const isHost = state.hostId === viewerId;
  const ready = connectedPlayers(state).length;
  const host = state.players.find((p) => p.id === state.hostId);
  const [origin, setOrigin] = useState(window.location.origin);
  useEffect(() => {
    void resolveShareOrigin().then(setOrigin);
  }, []);
  const inviteUrl = `${origin}${window.location.pathname}?salon=${roomCode}`;
  const unreachable = isLocalhost(new URL(origin).hostname);

  return (
    <div className="screen narrow">
      <ScreenHeader
        title="Salon d’attente"
        onBack={ctl.quit}
        right={ctl.connection && <ConnectionBadge status={ctl.connection} />}
      />

      <motion.section className="card room-code-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <p className="eyebrow">Code du salon</p>
        <button className="room-code" onClick={() => copy(roomCode, 'Code copié !')} title="Copier le code">
          {roomCode.split('').map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </button>
        <div className="room-code-actions">
          <Button variant="secondary" size="sm" onClick={() => copy(roomCode, 'Code copié !')}>
            Copier le code
          </Button>
          <Button variant="secondary" size="sm" onClick={() => copy(inviteUrl, 'Lien d’invitation copié !')}>
            Copier le lien d’invitation
          </Button>
        </div>
        <p className="hint invite-url">
          {unreachable ? (
            'Lien valable uniquement sur cet ordinateur : aucune adresse réseau local détectée.'
          ) : (
            <>
              Sur un autre appareil : <code>{inviteUrl}</code>
            </>
          )}
        </p>
      </motion.section>

      <div className="setup-grid">
        <section className="card setup-card">
          <h3>
            Joueurs <span className="muted">({state.players.length}/{MAX_PLAYERS})</span>
          </h3>
          <ul className="lobby-players">
            <AnimatePresence initial={false}>
              {state.players.map((p) => (
                <motion.li
                  key={p.id}
                  layout
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: p.connected ? 1 : 0.45, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                >
                  <Avatar player={p} />
                  <span className="lobby-name">
                    {p.name}
                    {p.id === viewerId && <em> (toi)</em>}
                  </span>
                  {p.id === state.hostId && <span className="pill">👑 Hôte</span>}
                  {!p.connected && <span className="pill">Reconnexion…</span>}
                  {isHost && p.id !== viewerId && (
                    <button className="kick-btn is-visible" onClick={() => confirmKick(ctl, p)} title={`Expulser ${p.name}`}>
                      Expulser
                    </button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {ready < MIN_PLAYERS && <p className="hint waiting-dots">En attente d’autres joueurs</p>}
        </section>

        <section className="card setup-card">
          <h3>Réglages {!isHost && <span className="muted">· choisis par {host?.name ?? 'l’hôte'}</span>}</h3>
          <SettingsForm
            settings={state.settings}
            playerCount={ready}
            readOnly={!isHost}
            onChange={isHost ? (patch) => ctl.dispatch({ type: 'updateSettings', settings: patch }) : undefined}
          />
        </section>
      </div>

      <div className="sticky-actions">
        {isHost ? (
          <Button size="lg" disabled={ready < MIN_PLAYERS} onClick={() => ctl.dispatch({ type: 'startGame' })}>
            {ready < MIN_PLAYERS ? `Il faut au moins ${MIN_PLAYERS} joueurs` : `Lancer la partie · ${ready} joueurs`}
          </Button>
        ) : (
          <p className="waiting-dots">{host?.name ?? 'L’hôte'} va lancer la partie</p>
        )}
      </div>
    </div>
  );
}

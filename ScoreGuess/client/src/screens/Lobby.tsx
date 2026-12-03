import { useEffect, useState } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS } from '../../../shared/constants.ts';
import type { PublicRoomState } from '../../../shared/types.ts';
import { PlayerChip } from '../components/common.tsx';
import { actions, BASE, toast } from '../net/store.ts';
import { SettingsEditor } from './Settings.tsx';

export function Lobby({ room, meId }: { room: PublicRoomState; meId: string }) {
  const me = room.players.find((p) => p.id === meId);
  const isHost = !!me?.isHost;
  const connected = room.players.filter((p) => p.connected).length;
  const canStart = connected >= MIN_PLAYERS;
  const isLocal = !import.meta.env.VITE_SERVER_URL && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const [lanIp, setLanIp] = useState<string | null>(null);
  useEffect(() => {
    if (!isLocal) return;
    fetch(`${BASE}/api/network`).then((r) => r.json()).then((d: { ips: string[] }) => setLanIp(d.ips[0] ?? null)).catch(() => {});
  }, [isLocal]);
  // Sur localhost, le lien d'invitation utilise l'IP de la machine pour être ouvrable par les autres
  const origin = isLocal && lanIp ? `${location.protocol}//${lanIp}${location.port ? `:${location.port}` : ''}` : location.origin;
  const link = `${origin}${BASE}/r/${room.code}`;
  const [starting, setStarting] = useState(false);

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copié !`, 'success');
    } catch {
      toast(text);
    }
  };
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'ScoreGuess', text: 'Rejoins ma partie de ScoreGuess !', url: link }); } catch { /* annulé */ }
    } else copy(link, 'Lien');
  };

  return (
    <div className="screen lobby">
      <div className="panel code-panel">
        <span className="muted small">Code du salon</span>
        <button className="room-code" onClick={() => copy(room.code, 'Code')} title="Copier le code">
          {room.code.split('').map((c, i) => <span key={i} style={{ '--i': i } as React.CSSProperties}>{c}</span>)}
        </button>
        <div className="row center">
          <button className="btn btn-secondary btn-sm" onClick={() => copy(link, 'Lien')}>🔗 Copier le lien</button>
          <button className="btn btn-secondary btn-sm" onClick={share}>📤 Partager</button>
        </div>
        {isLocal && (
          <p className="local-warning">
            {lanIp
              ? <>🔗 Lien d'invitation : <code>{link}</code><br />Fonctionne pour les joueurs connectés au même réseau que toi.</>
              : <>⚠️ Adresse réseau introuvable : ce lien ne fonctionne que sur ton ordinateur.</>}
          </p>
        )}
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>Joueurs</h3>
          <span className="muted">{room.players.length}/{MAX_PLAYERS}</span>
        </div>
        <div className="player-grid">
          {room.players.map((p) => (
            <PlayerChip key={p.id} player={p}>
              {isHost && p.id !== meId && (
                <button className="kick" title={`Exclure ${p.name}`} onClick={() => actions.kick(p.id)}>✕</button>
              )}
            </PlayerChip>
          ))}
          {Array.from({ length: Math.max(0, MIN_PLAYERS - room.players.length) }, (_, i) => (
            <div key={i} className="player-chip ghost">En attente d'un joueur…</div>
          ))}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>Paramètres</h3>
          {!isHost && <span className="muted small">Choisis par l'hôte</span>}
        </div>
        <SettingsEditor value={room.settings} onChange={actions.settings} readOnly={!isHost} />
      </div>

      <div className="lobby-cta">
        {isHost ? (
          <button
            className="btn btn-primary btn-lg"
            disabled={!canStart || starting}
            onClick={async () => { setStarting(true); await actions.start(); setStarting(false); }}
          >
            {canStart ? 'Lancer la partie 🚀' : `Encore ${MIN_PLAYERS - connected} joueur${MIN_PLAYERS - connected > 1 ? 's' : ''} minimum`}
          </button>
        ) : (
          <p className="waiting-host"><span className="pulse" /> En attente du lancement par l'hôte…</p>
        )}
      </div>
    </div>
  );
}

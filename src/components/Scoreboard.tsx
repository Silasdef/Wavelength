import { AnimatePresence, motion } from 'motion/react';
import { TEAM_KEY } from '../../shared/constants.ts';
import { rankPlayers } from '../../shared/scoring.ts';
import type { GameState, Player } from '../../shared/types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { Avatar } from './Avatar.tsx';

interface ScoreboardProps {
  state: GameState;
  viewerId: string | null;
  /** Fourni uniquement à l'hôte en ligne : permet d'expulser un joueur. */
  onKick?: (player: Player) => void;
}

function statusFor(state: GameState, player: Player): { label: string; tone: string } | null {
  const round = state.round;
  if (!player.connected && state.mode === 'online') return { label: 'Hors ligne', tone: 'off' };
  if (!round || state.phase === 'end') return null;
  if (round.psychicId === player.id) return { label: '🎙️ Indice', tone: 'psychic' };
  if (!round.guesserIds.includes(player.id)) return { label: 'Prochaine manche', tone: 'muted' };
  if (state.phase === 'guess') {
    const key = state.settings.guessMode === 'team' ? TEAM_KEY : player.id;
    return round.guesses[key]?.locked ? { label: '✓ Validé', tone: 'ok' } : { label: 'Réfléchit…', tone: 'muted' };
  }
  return null;
}

export function Scoreboard({ state, viewerId, onKick }: ScoreboardProps) {
  const ranked = rankPlayers(state.players);
  const gains = state.phase === 'reveal' ? state.round?.result?.pointsByPlayer : undefined;

  return (
    <aside className="scoreboard card">
      <header className="scoreboard-header">
        <h3>Scores</h3>
        {state.totalRounds > 0 && (
          <span className="pill">
            Manche {Math.min(state.roundIndex, state.totalRounds)}/{state.totalRounds}
          </span>
        )}
      </header>
      <ul className="scoreboard-list">
        {ranked.map((p) => {
          const status = statusFor(state, p);
          const gain = gains?.[p.id];
          return (
            <motion.li
              layout
              transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              key={p.id}
              className={`scoreboard-row${p.id === viewerId ? ' is-me' : ''}${!p.connected && state.mode === 'online' ? ' is-off' : ''}`}
            >
              <span className="scoreboard-rank">{p.rank}</span>
              <Avatar player={p} size={34} />
              <span className="scoreboard-name">
                <span className="scoreboard-name-text">
                  {p.name}
                  {p.id === viewerId && <em> (toi)</em>}
                  {state.mode === 'online' && state.hostId === p.id && (
                    <span className="crown" title="Hôte">
                      {' '}
                      👑
                    </span>
                  )}
                </span>
                {status && <span className={`status status-${status.tone}`}>{status.label}</span>}
              </span>
              <AnimatePresence>
                {gain !== undefined && (
                  <motion.span
                    className={`gain${gain === 0 ? ' is-zero' : ''}`}
                    initial={{ opacity: 0, scale: 0.4, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ delay: 1.6, type: 'spring', stiffness: 400, damping: 18 }}
                  >
                    +{gain}
                  </motion.span>
                )}
              </AnimatePresence>
              <span className="scoreboard-score">
                <AnimatedNumber value={p.score} />
              </span>
              {onKick && p.id !== viewerId && (
                <button
                  className="kick-btn"
                  onClick={() => onKick(p)}
                  aria-label={`Expulser ${p.name}`}
                  title={`Expulser ${p.name}`}
                >
                  ✕
                </button>
              )}
            </motion.li>
          );
        })}
      </ul>
    </aside>
  );
}
